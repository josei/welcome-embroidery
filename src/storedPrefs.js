// @ts-check
// Preferences the editor keeps in this browser: the saved hoop size, the user's thread stock, and which sewing-tip
// categories and individual tips are hidden. Each reads its stored value defensively, so a bad value falls back to the default.
import {parseThreadStock} from './threads.js';

/**
 * @param {any} d the document being opened or created
 * @returns {any}
 */
export const withSavedHoop=d=>
  {
  try{const h=JSON.parse(localStorage.getItem('welcome.hoop')||'null');
  if(h&&Number.isFinite(h.w)&&Number.isFinite(h.h)&&h.w>=10&&h.w<=400&&h.h>=10&&h.h<=400){d.hoop=h.w;if(h.h===h.w)delete d.hoopH;else d.hoopH=h.h;}}catch{
  }return d;};

/** The key the startup update check switch is saved under: '0' when off, anything else (or nothing) when on. */
export const UPDATE_CHECK_KEY='welcome.checkUpdates';

/**
 * Whether the startup check for a newer desktop editor is on. The default is on.
 * @returns {boolean}
 */
export function updateCheckOn(){try{return localStorage.getItem(UPDATE_CHECK_KEY)!=='0';}catch{return true;}}

/**
 * Saves the switch in this browser and, in the desktop shell, in the shell's data folder, where the server reads it before
 * its startup check. The shell call is a local bridge message, not a network request.
 * @param {boolean} on
 */
export function setUpdateCheckOn(on){
  try{localStorage.setItem(UPDATE_CHECK_KEY,on?'1':'0');}catch{}
  const internals=/** @type {any} */ (window).__TAURI_INTERNALS__;
  if(internals&&typeof internals.invoke==='function')internals.invoke('set_update_check',{enabled:on}).catch(()=>{});
}

/** The key the thread stock is saved under. */
export const STOCK_KEY='welcome.threadStock';

/**
 * @returns {import('./threads.js').ThreadStock}
 */
export function threadStock(){try{return parseThreadStock(localStorage.getItem(STOCK_KEY)||'');}catch{return parseThreadStock('');}}

/** The key the hidden sewing-tip categories are saved under. */
export const TIPS_KEY='welcome.hiddenTips';

/**
 * @returns {string[]}
 */
export function hiddenTips(){
  try{const v=JSON.parse(localStorage.getItem(TIPS_KEY)||'[]');return Array.isArray(v)?v.filter((/** @type {any} */ x)=>typeof x==='string'):[];}catch{
  return [];}}

/**
 * @returns {string}
 */
export function ignoredTipsKey(){return 'welcome.ignoredTips';}

/**
 * @returns {Set<string>}
 */
export function ignoredTips(){
 try{
  const v=JSON.parse(localStorage.getItem(ignoredTipsKey())||'[]');
  return new Set(Array.isArray(v)?v.filter((/** @type {any} */ x)=>typeof x==='string'):[]);
 }catch{return new Set();}
}

/**
 * Adds a colour to the saved thread stock, unless it is already there. The thread plan matches each colour block
 * against this stock, so the new colour is used from the next redraw.
 * @param {string} hex a colour as #rrggbb
 */
export function addThreadStock(hex){
  try{
    const text=(localStorage.getItem(STOCK_KEY)||'').trim();
    if(parseThreadStock(text).colours.includes(hex))return;
    localStorage.setItem(STOCK_KEY,text?`${text}\n${hex}`:hex);
  }catch{}
}
