// Whether "/" should go to the tree (W-02). Loaded eagerly by main.tsx, so it stays tiny; the tree itself is lazy.
import { fetchSeason } from './wishApi';

export const CHRISTMAS_PATH = '/christmas';
export const CHRISTMAS_ADMIN_PATH = '/christmas/admin';
// After this long without an answer, "/" shows the graffiti board as before (spec §5.1).
const SEASON_TIMEOUT_MS = 2000;

export function isChristmasPath(path: string): boolean {
  return path === CHRISTMAS_PATH || path.startsWith(`${CHRISTMAS_PATH}/`);
}

// True only when the server says so and the season has opened; any failure or a slow answer keeps the board.
export async function shouldRedirectRoot(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEASON_TIMEOUT_MS);
  try {
    const season = await fetchSeason(controller.signal);
    return season.rootRedirect === true && season.phase !== 'BEFORE';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
