import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { fetchMyLikes, setLike } from './likesApi';

interface Options {
  pageId: string;
  // Signed in, consented and not banned: only then may one like (API.md §3a).
  canLike: boolean;
  // The doodle's like count from the server's answer, shown before the doodle:likes that follows.
  onCount: (id: string, likes: number) => void;
  onPageEnded: () => void;
  onError: (message: string) => void;
}

const NONE: ReadonlySet<string> = new Set();

const LIKE_FAILED = '좋아요를 누르지 못했어요. 잠시 후 다시 시도해 주세요.';

// Which doodles of this page I like, and 👍 to like or take the like back (D-49). One like per person per doodle.
export function useLikes({ pageId, canLike, onCount, onPageEnded, onError }: Options) {
  const [liked, setLiked] = useState<ReadonlySet<string>>(new Set());
  // A doodle whose like is on its way: a second tap waits for the answer.
  const pending = useRef(new Set<string>());

  useEffect(() => {
    if (!canLike) {
      return;
    }
    let active = true;
    fetchMyLikes(pageId).then(
      (ids) => active && setLiked(new Set(ids)),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [pageId, canLike]);

  const toggle = useCallback(
    async (id: string) => {
      if (!canLike || pending.current.has(id)) {
        return;
      }
      pending.current.add(id);
      try {
        const result = await setLike(id, !liked.has(id));
        setLiked((prev) => {
          const next = new Set(prev);
          if (result.liked) {
            next.add(id);
          } else {
            next.delete(id);
          }
          return next;
        });
        onCount(id, result.likes);
      } catch (e) {
        if (e instanceof ApiError && e.code === 'PAGE_ENDED') {
          onPageEnded();
          return;
        }
        onError(e instanceof ApiError && e.message ? e.message : LIKE_FAILED);
      } finally {
        pending.current.delete(id);
      }
    },
    [canLike, liked, onCount, onPageEnded, onError],
  );

  // Someone who may not like (any more) likes nothing on screen.
  return { liked: canLike ? liked : NONE, toggle };
}
