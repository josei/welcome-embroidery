import {useSyncExternalStore} from 'react';
import {TABLET_PORTRAIT_QUERY} from './inspectorOpenState.js';

function subscribeTablet(onChange: () => void) {
  const query = window.matchMedia(TABLET_PORTRAIT_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the window is a portrait tablet right now (601-1024 px wide, taller than wide). The layout changes with it. */
export function useTabletPortrait(): boolean {
  return useSyncExternalStore(subscribeTablet, () => window.matchMedia(TABLET_PORTRAIT_QUERY).matches);
}

// A landscape phone, where the tool rail is a two-column grid inside the window. Same window as the landscape block in styles.css.
const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (max-height: 500px) and (max-width: 1000px)';
function subscribeLandscapePhone(listen: () => void) {
  const media = window.matchMedia(LANDSCAPE_PHONE_QUERY);
  media.addEventListener('change', listen);
  return () => media.removeEventListener('change', listen);
}

/** Whether the window is a landscape phone right now. */
export function useLandscapePhone(): boolean {
  return useSyncExternalStore(subscribeLandscapePhone, () => window.matchMedia(LANDSCAPE_PHONE_QUERY).matches);
}
