import { lazy, StrictMode, Suspense } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { CHRISTMAS_PATH, isChristmasPath, shouldRedirectRoot } from './christmas/rootRedirect';
import './app.css';

// The wish tree is its own bundle, loaded only under /christmas (W-02, spec §5.1).
const ChristmasRoot = lazy(() => import('./christmas/ChristmasRoot'));

const root = document.getElementById('root');
if (!root) {
  throw new Error('Root element not found');
}

function render(node: ReactNode) {
  createRoot(root!).render(<StrictMode>{node}</StrictMode>);
}

const path = window.location.pathname;
if (isChristmasPath(path)) {
  render(
    <Suspense fallback={null}>
      <ChristmasRoot path={path} />
    </Suspense>,
  );
} else if (path === '/') {
  // "/" is the tree during the season and the graffiti board otherwise or when the server cannot say (W-02).
  void shouldRedirectRoot().then((redirect) => {
    if (redirect) {
      window.location.replace(CHRISTMAS_PATH + window.location.search + window.location.hash);
    } else {
      render(<App />);
    }
  });
} else {
  render(<App />);
}
