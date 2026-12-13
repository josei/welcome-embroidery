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

// The tablet top bar: a 601-1024 px window that is at least 501 px tall, in either orientation. Its bar is the tablet set
// (Menu, undo and redo, the view switch, name, status, Save and Export), not the desktop menus. Same window as the tablet
// block in styles.css.
const TABLET_BAR_QUERY = '(min-width: 601px) and (max-width: 1024px) and (min-height: 501px)';
function subscribeTabletBar(onChange: () => void) {
  const query = window.matchMedia(TABLET_BAR_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the window is a tablet whose top bar takes the tablet set, in portrait or landscape. */
export function useTabletBar(): boolean {
  return useSyncExternalStore(subscribeTabletBar, () => window.matchMedia(TABLET_BAR_QUERY).matches);
}

// A landscape phone, where the tool rail is a two-column grid inside the window. Same window as the landscape block in styles.css.
const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (max-height: 500px) and (max-width: 1000px)';
function subscribeLandscapePhone(listen: () => void) {
  const media = window.matchMedia(LANDSCAPE_PHONE_QUERY);
  media.addEventListener('change', listen);
  return () => media.removeEventListener('change', listen);
}

// Up to 1024 px a tablet keeps its view switch in the top bar. Above that the top bar's desktop menus take the room, so the
// switch sits over the canvas in the canvas-top slot, as it does on the desktop.
const BAR_SWITCH_QUERY = '(max-width: 1024px)';
function subscribeBarSwitch(listen: () => void) {
  const media = window.matchMedia(BAR_SWITCH_QUERY);
  media.addEventListener('change', listen);
  return () => media.removeEventListener('change', listen);
}

/** Whether a tablet-width window (1024 px and narrower) carries its view switch in the top bar. */
export function useViewSwitchInBar(): boolean {
  return useSyncExternalStore(subscribeBarSwitch, () => window.matchMedia(BAR_SWITCH_QUERY).matches);
}

/** Whether Export is drawn as its glyph alone, a square control like the bar's icon buttons (1024 px and narrower). Its name stays in aria-label. */
export function useGlyphExport(): boolean {
  return useSyncExternalStore(subscribeBarSwitch, () => window.matchMedia(BAR_SWITCH_QUERY).matches);
}

/** Whether the window is a landscape phone right now. */
export function useLandscapePhone(): boolean {
  return useSyncExternalStore(subscribeLandscapePhone, () => window.matchMedia(LANDSCAPE_PHONE_QUERY).matches);
}
