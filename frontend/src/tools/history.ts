import type { Rect } from '../canvas/viewport';
import type { DraftStroke, DrawingDraft } from './draft';
import { liveStrokes, strokeBounds, union } from './draft';

// One undoable change to a drawing draft: the strokes it took off the draft (`removed`) and the strokes it put
// on (`added`). A pen stroke only adds; an eraser drag takes strokes off and adds the pieces left of them
// (D-56). Strokes are kept by identity, so they are found again wherever they sit in the draft.
interface Step {
  removed: DraftStroke[];
  added: DraftStroke[];
}

interface Limits {
  maxBbox: number;
}

// What an undo or redo did to the draft, for relaying (API.md §6 has `points` and `erase`, no "restore").
export interface Change {
  erased: number[];
  added: number[];
}

// The history at one moment, to go back to it as if nothing had happened since (a double tap, D-56).
export interface Mark {
  past: number;
  future: Step[];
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
    this.past.push({ removed: [], added: [draft.strokes[index]!] });
    this.future = [];
  }

  // What the eraser took off and the pieces it left. One eraser drag is one step: pass `join` for every rub
  // after the first. A piece cut earlier in the same drag and now rubbed away was never there for this step.
  erased(removed: DraftStroke[], added: DraftStroke[], join: boolean): void {
    const last = this.past.at(-1);
    if (join && last) {
      for (const s of removed) {
        const fresh = last.added.indexOf(s);
        if (fresh >= 0) {
          last.added.splice(fresh, 1);
        } else {
          last.removed.push(s);
        }
      }
      last.added.push(...added);
    } else {
      this.past.push({ removed: [...removed], added: [...added] });
    }
    this.future = [];
  }

  // The draft was dragged by (dx, dy): strokes kept off it (erased or undone) go along, so they come back in
  // the right place.
  moved(draft: DrawingDraft, dx: number, dy: number): void {
    const live = new Set(draft.strokes);
    const kept = new Set(
      [...this.past, ...this.future].flatMap((s) => [...s.removed, ...s.added]).filter((s) => !live.has(s)),
    );
    for (const s of kept) {
      for (let i = 0; i + 1 < s.p.length; i += 2) {
        s.p[i]! += dx;
        s.p[i + 1]! += dy;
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
    const step = this.past.at(-1);
    if (!step) {
      return null;
    }
    const change = swap(draft, step.added, step.removed, limits);
    if (change !== 'too-big') {
      this.future.push(this.past.pop()!);
    }
    return change;
  }

  redo(draft: DrawingDraft, limits: Limits): Change | 'too-big' | null {
    const step = this.future.at(-1);
    if (!step) {
      return null;
    }
    const change = swap(draft, step.removed, step.added, limits);
    if (change !== 'too-big') {
      this.past.push(this.future.pop()!);
    }
    return change;
  }

  mark(): Mark {
    return { past: this.past.length, future: [...this.future] };
  }

  // Undoes every step since `mark` and forgets them, and lets the steps that could be redone then be redone
  // again. The draft goes back to how it was at the mark.
  rollback(draft: DrawingDraft, mark: Mark): Change {
    const erased: number[] = [];
    const added: number[] = [];
    while (this.past.length > mark.past) {
      const step = this.past.pop()!;
      const change = swap(draft, step.added, step.removed, null) as Change;
      erased.push(...change.erased);
      added.push(...change.added);
    }
    if (this.past.length === mark.past) {
      this.future = mark.future;
    }
    // A stroke brought back by a later step and taken off by an earlier one is not on the draft any more.
    return { erased, added: added.filter((i) => draft.strokes[i] !== null) };
  }
}

// Takes `off` off the draft and appends `on`, unless with `limits` the result would be larger than allowed.
function swap(draft: DrawingDraft, off: DraftStroke[], on: DraftStroke[], limits: Limits | null): Change | 'too-big' {
  if (limits && on.length > 0) {
    const leaving = new Set(off);
    const bounds = [...liveStrokes(draft).filter((s) => !leaving.has(s)), ...on].reduce<Rect | null>(
      (acc, s) => union(acc, strokeBounds(s)),
      null,
    );
    if (bounds && (bounds.w > limits.maxBbox || bounds.h > limits.maxBbox)) {
      return 'too-big';
    }
  }
  const erased = off.map((s) => draft.strokes.indexOf(s)).filter((i) => i >= 0);
  erased.forEach((i) => (draft.strokes[i] = null));
  const added = on.map((s) => draft.strokes.push(s) - 1);
  return { erased, added };
}
