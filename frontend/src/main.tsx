import '@fontsource-variable/inter';
import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isWorkspacePath } from './workspace-ui';
import './styles.css';

window.addEventListener('pageswap', event => {
  const nextUrl = event.activation?.entry?.url;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    !isWorkspacePath(window.location.pathname) || !nextUrl || !isWorkspacePath(new URL(nextUrl).pathname)) {
    event.viewTransition?.skipTransition();
  }
});

const root = createRoot(document.getElementById('root')!);
const render = () => root.render(<StrictMode><App /></StrictMode>);

// Render the workspace loading frame before a document transition takes its snapshot.
if (isWorkspacePath(window.location.pathname)) flushSync(render);
else render();
