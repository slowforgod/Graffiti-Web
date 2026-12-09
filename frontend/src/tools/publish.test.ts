import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DrawingDraft, TextDraft } from './draft';
import { publishBody, replaceDoodle } from './publish';

describe('publishBody', () => {
  it('sends the drawing strokes that were not erased, without a bbox', () => {
    const draft: DrawingDraft = {
      id: 'd',
      kind: 'DRAWING',
      strokes: [{ c: 3, w: 8, p: [1, 2, 3, 4] }, null, { c: 0, w: 2, p: [9, 9] }],
    };
    expect(publishBody(draft)).toEqual({
      kind: 'DRAWING',
      payload: { v: 1, strokes: [{ c: 3, w: 8, p: [1, 2, 3, 4] }, { c: 0, w: 2, p: [9, 9] }] },
    });
  });

  it('sends a text with its measured size and its font', () => {
    const draft: TextDraft = { id: 't', kind: 'TEXT', a: 'left', ax: 0, raw: '', text: '안녕', c: 2, size: 24, f: 'jalnan', x: 10, y: 20, w: 48, h: 24 };
    expect(publishBody(draft)).toEqual({
      kind: 'TEXT',
      payload: { v: 1, text: '안녕', c: 2, size: 24, x: 10, y: 20, f: 'jalnan' },
      bbox: { w: 48, h: 24 },
    });
  });

  it('has nothing to send for an empty draft', () => {
    expect(publishBody({ id: 'd', kind: 'DRAWING', strokes: [null] })).toBeNull();
    expect(publishBody({ id: 't', kind: 'TEXT', a: 'center', ax: 40, raw: 'ab', text: 'ab', c: 0, size: 10, f: 'pretendard', x: 30, y: 0, w: 20, h: 10 })).toEqual({
      kind: 'TEXT',
      payload: { v: 1, text: 'ab', c: 0, size: 10, x: 30, y: 0, f: 'pretendard', a: 'center' },
      bbox: { w: 20, h: 10 },
    });
    expect(publishBody({ id: 't', kind: 'TEXT', a: 'left', ax: 0, raw: '', text: '', c: 0, size: 24, f: 'pretendard', x: 0, y: 0, w: 1, h: 24 })).toBeNull();
    expect(publishBody({ id: 't', kind: 'TEXT', a: 'left', ax: 0, raw: '', text: ' \n ', c: 0, size: 24, f: 'pretendard', x: 0, y: 0, w: 6, h: 48 })).toBeNull();
  });
});

describe('replaceDoodle', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('puts the edit at the drawing it replaces (D-57)', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ doodle: { id: '9' }, cooldownEndsAt: null }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetch);

    const body = { kind: 'DRAWING' as const, payload: { v: 1 as const, strokes: [{ c: 0, w: 2, p: [1, 1] }] } };
    await expect(replaceDoodle('3', '42', body)).resolves.toMatchObject({ doodle: { id: '9' } });

    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/pages/3/doodles/42');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual(body);
  });
});
