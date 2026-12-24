// @ts-check
// Sewing tips: plain-language advice from the same design checks the MCP agents get. One cache keyed on the document
// object, the settings list that hides categories, and the per-object ignore list kept in this browser.
import {documentNow} from './documentState.js';
import {selState} from './selectionState.js';
import {TIP_CATEGORIES, designWarnings, visibleTips} from './engine.js';
import {hiddenTips, ignoredTips, ignoredTipsKey, TIPS_KEY} from './storedPrefs.js';
import {tipKey} from './appHelpers.js';
import {setSewTips, sewTipActions} from './sewTipsState.js';
import {t} from './i18n.js';
import {editor} from './editorContext.js';

/** @type {{doc: any, list: any[]} | null} */
let tipsCache = null;
/** @type {Map<string, any>} */
let shownTips = new Map();

/** The selected document's tips, minus the categories and individual tips the user switched off. */
export function sewingTips() {
  const ignored = ignoredTips();
  return sewingTipsAll().filter(w => !ignored.has(tipKey(w)));
}

/** The selected document's tips minus the hidden categories, ignored ones included, so an ignored tip can still be looked up by key. */
export function sewingTipsAll() {
  const doc = documentNow().doc;
  if (!tipsCache || tipsCache.doc !== doc) {
    /** @type {any[]} */
    let list = [];
    try { list = designWarnings(/** @type {any} */ (doc)); } catch {}
    tipsCache = {doc, list};
  }
  return visibleTips(tipsCache.list, hiddenTips());
}

function buildTipsList() {
  const box = /** @type {HTMLElement | null} */ (document.getElementById('tipsList'));
  if (!box) return;
  const hidden = new Set(hiddenTips());
  box.replaceChildren();
  // Each row is the Properties form's switch row: the label on the left, the shared switch at the row's end.
  for (const category of TIP_CATEGORIES) {
    const row = document.createElement('div'), label = document.createElement('label'), toggle = document.createElement('input');
    row.className = 'form-row form-row-switch';
    label.className = 'form-label';
    label.htmlFor = toggle.id = `tip-${category.id}`;
    label.textContent = t(category.label);
    toggle.type = 'checkbox';
    toggle.setAttribute('role', 'switch');
    toggle.className = 'form-switch';
    toggle.checked = !hidden.has(category.id);
    toggle.onchange = () => {
      const off = new Set(hiddenTips());
      if (toggle.checked) off.delete(category.id); else off.add(category.id);
      try { localStorage.setItem(TIPS_KEY, JSON.stringify([...off])); } catch {}
      editor.render();
    };
    row.append(label, toggle);
    box.append(row);
  }
}

/**
 * Shows the selected objects' tips (at most four). The card's buttons come back here by key.
 * @param {any[]} tips
 */
export function renderSewTips(tips) {
  // The Avisos sheet answers for any object's tip, so every tip is kept by key; the card shows the selected objects' tips.
  shownTips = new Map(tips.map(w => [tipKey(w), w]));
  const mine = tips.filter(w => selState().multi.has(w.id)).slice(0, 4);
  setSewTips(mine.map(w => ({key: tipKey(w), message: w.message, canFix: Boolean(w.fix)})));
}

/** Mounts the settings list and wires the tip card's Fix and Ignore buttons. */
export function mountSewingTips() {
  buildTipsList();
  sewTipActions.fix = key => {
    const warning = shownTips.get(key);
    if (warning?.fix) editor.edit(warning.fix);
  };
  sewTipActions.ignore = key => {
    const set = ignoredTips();
    set.add(key);
    try { localStorage.setItem(ignoredTipsKey(), JSON.stringify([...set].slice(-200))); } catch {}
    editor.render();
  };
}
