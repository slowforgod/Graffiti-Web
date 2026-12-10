// Cloudflare Turnstile (D-68): the widget a new guest passes. The script is loaded once, only when needed, and
// rendered explicitly into a box the start dialog owns. CSP allows https://challenges.cloudflare.com for it.

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
      script.onerror = () => {
        loading = null;
        reject(new Error('turnstile'));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

export interface TurnstileHandlers {
  onToken: (token: string | null) => void;
  onError: () => void;
}

// Renders the widget into the box and returns how to take it away. A token expires after 300 s; the widget then
// clears it (null) and asks again by itself.
export function renderTurnstile(box: HTMLElement, siteKey: string, handlers: TurnstileHandlers): () => void {
  let widgetId: string | null = null;
  let gone = false;
  loadScript().then(
    (api) => {
      if (gone) {
        return;
      }
      widgetId = api.render(box, {
        sitekey: siteKey,
        language: 'ko',
        callback: (token: string) => handlers.onToken(token),
        'expired-callback': () => handlers.onToken(null),
        'error-callback': () => {
          handlers.onToken(null);
          handlers.onError();
        },
      });
    },
    () => !gone && handlers.onError(),
  );
  return () => {
    gone = true;
    if (widgetId !== null) {
      window.turnstile?.remove(widgetId);
    }
  };
}
