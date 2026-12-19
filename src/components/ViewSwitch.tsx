import {useRef, useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {viewActions, viewMode} from '../viewMode.js';

const VIEWS = [
 {id: 'design', label: '2D'},
 {id: 'stitches', label: 'Stitches'},
 {id: 'preview', label: '3D'},
 {id: 'studio', label: 'Studio'},
] as const;

// The labels go through t(), so Stitches and Studio read in Spanish. The 2D, Stitches and 3D switch on the canvas (the ids stay design, stitches and preview). The current view lives in viewMode.
// Choosing a view runs app.js's view change, which also stops playback and redraws the canvas.
export function ViewSwitch({inBar = false}: {inBar?: boolean}) {
 const current = useSyncExternalStore(viewMode.subscribe, viewMode.get);
 const buttons = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});
 // The group is one Tab stop: the current view takes focus, and the arrow keys move between the views (as they do in a radio group).
 function arrow(key: string, from: string) {
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const index = VIEWS.findIndex(view => view.id === from);
  const next = VIEWS[(index + step + VIEWS.length) % VIEWS.length].id;
  viewActions.choose(next);
  buttons.current[next]?.focus();
 }
 return (
  // In the top bar the switch is a group of the bar's own controls, so it takes the bar's one control height.
  <div className={inBar ? 'chrome-group' : 'segmented'} role="group" aria-label="View">
   {VIEWS.map(view => (
    <button
     key={view.id}
     ref={el => { buttons.current[view.id] = el; }}
     data-view={view.id}
     className={inBar ? 'chrome-state chrome-control' : (current === view.id ? 'active' : undefined)}
     aria-pressed={current === view.id}
     tabIndex={current === view.id ? 0 : -1}
     onKeyDown={e => arrow(e.key, view.id)}
     onClick={() => viewActions.choose(view.id)}
    >
     {t(view.label)}
    </button>
   ))}
  </div>
 );
}
