import {useSyncExternalStore} from 'react';

// The width the phone and tablet styles stop at, or a coarse pointer: those screens are touched, so the controls there are drawn for a finger.
const TOUCH_LAYOUT_QUERY = '(max-width: 1024px), (pointer: coarse)';

function subscribeTouchLayout(callback: () => void) {
 const query = window.matchMedia(TOUCH_LAYOUT_QUERY);
 query.addEventListener('change', callback);
 return () => query.removeEventListener('change', callback);
}

/** True on a phone or tablet, where the form draws its choices as tiles rather than a native select. */
export function useTouchLayout(): boolean {
 return useSyncExternalStore(subscribeTouchLayout, () => window.matchMedia(TOUCH_LAYOUT_QUERY).matches);
}
