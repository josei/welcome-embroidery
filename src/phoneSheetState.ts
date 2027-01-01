import {useSyncExternalStore} from 'react';
import {createStore} from './store.js';
import {pinState} from './pinState.js';
import {viewMode} from './viewMode.js';

/**
 * Which sheet is open at phone size: Layers, Properties, or neither. Only one sheet is open at a time, so opening one closes the
 * other. The sheets are hidden by CSS everywhere else, so this value has no effect there.
 */
export type PhoneSheet = 'none' | 'layers' | 'properties';
export const phoneSheetState = createStore<PhoneSheet>('none');

// The phone layouts in which Layers and Properties are sheets: a portrait phone (bottom sheets), or a landscape phone (side sheets).
// styles.css uses the same two conditions.
const PHONE_SHEET_QUERY = '(max-width: 600px) and (orientation: portrait), (max-height: 500px) and (pointer: coarse)';

/** Whether Layers and Properties are sheets right now (a phone in either orientation). */
export function isPhoneSheetLayout(): boolean {
  return window.matchMedia(PHONE_SHEET_QUERY).matches;
}

function subscribePhoneSheet(onChange: () => void) {
  const query = window.matchMedia(PHONE_SHEET_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether Layers and Properties are sheets right now, as a hook: the phone layouts, not the tablet. */
export function usePhoneSheetLayout(): boolean {
  return useSyncExternalStore(subscribePhoneSheet, isPhoneSheetLayout);
}

/** The phone width at which the Header picks its phone layout (the same breakpoint as the CSS). */
export function isPhoneWidth(): boolean {
  return window.matchMedia(PHONE_WIDTH_QUERY).matches;
}

const PHONE_WIDTH_QUERY = '(max-width: 600px)';
function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_WIDTH_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The phone Menu shows at phone widths and on a landscape phone (height 500 px or less, up to 1000 px wide, such as
 * 844x390 or 932x430). The width matches the landscape phone query in tabletLayoutState. Layers and Properties keep the
 * 600 px breakpoint above. */
const PHONE_MENU_QUERY = '(max-width: 600px), (max-height: 500px) and (max-width: 1000px)';
function subscribePhoneMenu(onChange: () => void) {
  const query = window.matchMedia(PHONE_MENU_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
export function usePhoneMenu(): boolean {
  return useSyncExternalStore(subscribePhoneMenu, () => window.matchMedia(PHONE_MENU_QUERY).matches);
}

/** Whether the window is at phone width right now. Components use it to choose a layout, not just to hide one. */
export function usePhoneWidth(): boolean {
  return useSyncExternalStore(subscribePhone, isPhoneWidth);
}

// The control that opened the open sheet. Focus goes back to it when the sheet closes, however it closes.
let opener: HTMLElement | null = null;
// Each sheet pushes one history entry, so the system back action closes it. A close made here goes back over that entry; the
// popstate it causes is ignored, once per entry.
let ignoredPops = 0;

/** Opens a sheet (from the Menu: at half height). Opening the other sheet swaps it. */
export function openPhoneSheet(sheet: Exclude<PhoneSheet, 'none'>) {
  if (phoneSheetState.get() === sheet) return;
  if (phoneSheetState.get() === 'none') {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    window.history.pushState({phoneSheet: true}, '');
  }
  phoneSheetState.set(sheet);
}

/** Opens a sheet, or closes it when it is already the open one. */
export function togglePhoneSheet(sheet: Exclude<PhoneSheet, 'none'>) {
  if (phoneSheetState.get() === sheet) closePhoneSheet();
  else openPhoneSheet(sheet);
}

// Focus goes back to the opener. A sheet opened from the Menu is opened by a Menu row, which is gone once the Menu closes, so focus
// falls back to the Menu button (the phone Menu, in portrait).
function restoreFocus(back: HTMLElement | null) {
  if (back?.isConnected) back.focus();
  else document.getElementById('phoneMenu')?.focus();
}

// Closing Properties also drops an armed start, end or ripple point, so the next canvas tap selects an object instead of placing it.
function leaveSheet() {
  if (phoneSheetState.get() === 'properties') pinState.set(null);
  phoneSheetState.set('none');
}

/** Closes any open sheet, puts focus back on the control that opened it, and removes the sheet's history entry. */
export function closePhoneSheet() {
  if (phoneSheetState.get() === 'none') return;
  const back = opener;
  opener = null;
  leaveSheet();
  if (window.history.state?.phoneSheet) {
    ignoredPops++;
    window.history.back();
  }
  restoreFocus(back);
}

// The system back action: it closes the open sheet first, and only then goes back in the app.
window.addEventListener('popstate', () => {
  if (ignoredPops > 0) {
    ignoredPops--;
    return;
  }
  if (phoneSheetState.get() === 'none') return;
  const back = opener;
  opener = null;
  leaveSheet();
  restoreFocus(back);
});

const PHONE_PORTRAIT_QUERY = '(max-width: 600px) and (orientation: portrait)';
function subscribePhonePortrait(onChange: () => void) {
  const query = window.matchMedia(PHONE_PORTRAIT_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
function isPhonePortrait(): boolean {
  return window.matchMedia(PHONE_PORTRAIT_QUERY).matches;
}

/** Whether the window is a phone held upright (600 px wide and narrower, taller than wide). Only this screen has the fixed phone
 * layout (styles.css, the phone portrait block); landscape phones keep the canvas with their tool strip inside it. */
export function usePhonePortrait(): boolean {
  return useSyncExternalStore(subscribePhonePortrait, isPhonePortrait);
}

/**
 * Picking an object in the Stitches view on a phone (a tap on its stitches, or a row in Layers) opens Properties for it, so its
 * settings are changed where the stitches are drawn. The design view keeps its own flow: a pick there only selects, and
 * Properties opens from the context bar.
 */
export function openPropertiesAfterStitchesPick() {
  if (viewMode.get() !== 'stitches' || !isPhoneSheetLayout()) return;
  openPhoneSheet('properties');
}
