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

// The tablet top bar: a 601-1100 px window that is at least 501 px tall, in either orientation. Its bar is the tablet set
// (Menu, undo and redo, the view switch, name, Save and Export), not the desktop menus. Same window as the tablet block in
// styles.css.
const TABLET_BAR_QUERY = '(min-width: 601px) and (max-width: 1100px) and (min-height: 501px)';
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

// A tablet carries its view switch in the top bar, so the canvas has none there. Phones and landscape phones keep their own layouts.
/** Whether the window is a tablet whose view switch sits in the top bar (see useTabletBar). */
export function useViewSwitchInBar(): boolean {
  return useTabletBar();
}

// Phones and landscape phones draw Export as its glyph, a square like the bar's icon buttons. A tablet shows the word.
const NARROW_QUERY = '(max-width: 1024px)';
function subscribeNarrow(listen: () => void) {
  const media = window.matchMedia(NARROW_QUERY);
  media.addEventListener('change', listen);
  return () => media.removeEventListener('change', listen);
}

/** Whether the window is 1024 px wide or narrower (phones and tablets up to 1024 px). */
export function useNarrowBar(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches);
}

/** Whether Export is drawn as its glyph alone (phones and landscape phones). Its name stays in aria-label. */
export function useGlyphExport(): boolean {
  const tablet = useTabletBar();
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW_QUERY).matches);
  return narrow && !tablet;
}

// The tablet bar's wide landscape window: the logo, and New, Open and Import, sit in the bar. Narrower tablet windows keep them in the Menu.
const WIDE_LANDSCAPE_QUERY = '(orientation: landscape) and (min-width: 960px) and (max-width: 1100px) and (min-height: 501px)';
function subscribeWideLandscape(listen: () => void) {
  const media = window.matchMedia(WIDE_LANDSCAPE_QUERY);
  media.addEventListener('change', listen);
  return () => media.removeEventListener('change', listen);
}

/** Whether a tablet is landscape and 960-1100 px wide, the one window where the logo and New, Open and Import sit in the top bar. */
export function useWideLandscapeTablet(): boolean {
  return useSyncExternalStore(subscribeWideLandscape, () => window.matchMedia(WIDE_LANDSCAPE_QUERY).matches);
}

/** Whether the window is a landscape phone right now. */
export function useLandscapePhone(): boolean {
  return useSyncExternalStore(subscribeLandscapePhone, () => window.matchMedia(LANDSCAPE_PHONE_QUERY).matches);
}
