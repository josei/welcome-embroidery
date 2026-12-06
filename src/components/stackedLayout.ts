import {useSyncExternalStore} from 'react';

// The stacked layout, where Layers and Properties panels stack: the same condition styles.css uses for them.
const STACKED_LAYOUT_QUERY = '(max-width: 900px), (max-height: 500px) and (pointer: coarse)';
function subscribeStacked(onChange: () => void) {
 const query = window.matchMedia(STACKED_LAYOUT_QUERY);
 query.addEventListener('change', onChange);
 return () => query.removeEventListener('change', onChange);
}

/** Whether the window is in the stacked layout (phones and the tablet), rather than the desktop layout. */
export function useStackedLayout(): boolean {
 return useSyncExternalStore(subscribeStacked, () => window.matchMedia(STACKED_LAYOUT_QUERY).matches);
}
