import type { DraftStroke, DrawingDraft } from './draft';
import { draftBounds, strokeBounds, union } from './draft';

// One undoable change to a drawing draft: strokes drawn (`add`) or rubbed out (`erase`). `indices` are where
// the strokes sit in the draft while they are on it; `strokes` are the strokes themselves, kept for bringing
// them back.
interface Step {
  kind: 'add' | 'erase';
  indices: number[];
  strokes: DraftStroke[];
}

interface Limits {
  maxBbox: number;
}

// What an undo or redo did to the draft, for relaying (API.md §6 has `points` and `erase`, no "restore").
export interface Change {
  erased: number[];
  added: number[];
}

// Undo and redo of a drawing draft (D-51). A stroke brought back is appended as a new stroke, so viewers
// get it as plain `points`; a stroke taken away is erased like the eraser does.
export class DrawHistory {
  private past: Step[] = [];
  private future: Step[] = [];

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  // A new stroke at `index`. Anything undone before it can no longer be redone.
  drew(draft: DrawingDraft, index: number): void {
    this.past.push({ kind: 'add', indices: [index], strokes: [draft.strokes[index]!] });
    this.future = [];
  }

  // Strokes the eraser took. One eraser drag is one step: pass `join` for every erase after the first.
  erased(strokes: DraftStroke[], indices: number[], join: boolean): void {
    const last = this.past.at(-1);
    if (join && last?.kind === 'erase') {
      last.indices.push(...indices);
      last.strokes.push(...strokes);
    } else {
      this.past.push({ kind: 'erase', indices: [...indices], strokes: [...strokes] });
    }
    this.future = [];
  }

  // The draft was dragged by (dx, dy): strokes kept off it (erased or undone) go along, so they come back in
  // the right place.
  moved(draft: DrawingDraft, dx: number, dy: number): void {
    const live = new Set(draft.strokes);
    const kept = new Set([...this.past, ...this.future].flatMap((s) => s.strokes).filter((s) => !live.has(s)));
    for (const s of kept) {
      for (let i = 0; i + 1 < s.p.length; i += 2) {
        s.p[i]! += dx;
        s.p[i + 1]! += dy;
      }
    }
  }

  // The same strokes now sit in a new draft (a moved drawing goes out again, D-11): look up where.
  reindex(draft: DrawingDraft): void {
    for (const step of [...this.past, ...this.future]) {
      const at = step.strokes.map((s) => draft.strokes.indexOf(s));
      if (at.every((i) => i >= 0)) {
        step.indices = at;
      }
    }
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }

  // Takes back the last step. 'too-big' when bringing strokes back would break the size limit; then nothing
  // changes and the step stays.
  undo(draft: DrawingDraft, limits: Limits): Change | 'too-big' | null {
    return this.move(this.past, this.future, draft, limits, 'add');
  }

  redo(draft: DrawingDraft, limits: Limits): Change | 'too-big' | null {
    return this.move(this.future, this.past, draft, limits, 'erase');
  }

  // Undoing an `add` and redoing an `erase` take strokes off; the other two bring them back.
  private move(from: Step[], to: Step[], draft: DrawingDraft, limits: Limits, removes: Step['kind']) {
    const step = from.at(-1);
    if (!step) {
      return null;
    }
    if (step.kind === removes) {
      step.indices.forEach((i) => (draft.strokes[i] = null));
      from.pop();
      to.push(step);
      return { erased: [...step.indices], added: [] };
    }
    const bounds = step.strokes.reduce((acc, s) => union(acc, strokeBounds(s)), draftBounds(draft));
    if (bounds && (bounds.w > limits.maxBbox || bounds.h > limits.maxBbox)) {
      return 'too-big';
    }
    step.indices = step.strokes.map((s) => draft.strokes.push(s) - 1);
    from.pop();
    to.push(step);
    return { erased: [], added: [...step.indices] };
  }
}
