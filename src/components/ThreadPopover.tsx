import {useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {addThreadStock, threadStock} from '../storedPrefs.js';
import {THREAD_PALETTE, threadName} from '../threadPalette.js';
import {closeThreadPopover, threadPopoverState} from '../threadPopoverState.js';
import {CloseButton} from './CloseButton';
import {FormRow} from './FormControls';
// The thread colour picker, rendered by React once for every thread select. It is a sheet with the same frame as the font
// picker: at phone and tablet widths it takes the Properties sheet's box, and on desktop it is a popover beside its button
// with smaller swatches. Ids and classes match the picker it replaced, because the styles and the tests use them.
const TOUCH_MAX_WIDTH = 1024;

export function ThreadPopover() {
 const {owner, anchor} = useSyncExternalStore(threadPopoverState.subscribe, threadPopoverState.get);
 const ref = useRef<HTMLDivElement>(null);
 const [place, setPlace] = useState<{left: number; top: number; width?: number; height?: number}>({left: 0, top: 0});
 const [hover, setHover] = useState<string | null>(null);
 const [hexText, setHexText] = useState('');
 const cur = (owner?.value || '').toLowerCase();
 const valid = /^#[0-9a-f]{6}$/.test(cur);
 useEffect(() => {
  setHexText(valid ? cur : '');
  setHover(null);
 }, [owner?.id, cur, valid]);
 // At phone and tablet widths the sheet takes the Properties sheet's box; on desktop it sits beside its button, after it has
 // been drawn so its size is known.
 useLayoutEffect(() => {
  const pop = ref.current;
  if (!owner || !pop) return;
  if (window.innerWidth <= TOUCH_MAX_WIDTH) {
   const box = document.getElementById('inspector')?.getBoundingClientRect();
   if (box) setPlace({left: box.left, top: box.top, width: box.width, height: box.height});
   return;
  }
  if (!anchor) return;
  const h = pop.offsetHeight, vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  setPlace({
   left: Math.max(6, Math.min(vw - pop.offsetWidth - 6, anchor.right - pop.offsetWidth)),
   top: Math.max(6, anchor.bottom + 6 + h > vh ? anchor.top - h - 6 : anchor.bottom + 6),
  });
 }, [owner, anchor]);
 // Close on a press outside the picker (a thread button press is left to that button) and on Escape.
 useEffect(() => {
  if (!owner) return;
  const onPointer = (e: PointerEvent) => {
   const target = e.target as Element;
   if (ref.current && !ref.current.contains(target) && !target.closest?.('.thread-btn, .plan-thread-btn')) closeThreadPopover();
  };
  const onKey = (e: KeyboardEvent) => {
   if (e.key === 'Escape') {
    e.stopImmediatePropagation();
    closeThreadPopover(true);
   }
  };
  document.addEventListener('pointerdown', onPointer, true);
  window.addEventListener('keydown', onKey, true);
  return () => {
   document.removeEventListener('pointerdown', onPointer, true);
   window.removeEventListener('keydown', onKey, true);
  };
 }, [owner]);
 const pick = (hex: string) => {
  if (!owner) return;
  const apply = owner.onPick;
  closeThreadPopover(true);
  apply(hex);
 };
 // A typed colour joins the user's threads (the stock the thread plan matches against), then applies. The Custom colour
 // fold lists those saved colours, so the next pick finds them again.
 const addCustom = (hex: string) => {
  addThreadStock(hex);
  pick(hex);
 };
 const useTyped = () => {
  const v = hexText.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) addCustom(v);
 };
 // The user's own colours that the palette does not hold.
 const saved: string[] = owner ? threadStock().colours.filter(hex => !THREAD_PALETTE.some(([, x]) => x === hex)) : [];
 const shown = hover ?? (owner?.value ? threadName(owner.value) : t('No thread'));
 const swatch = (hex: string, name: string, key: string) => (
  <button key={key} type="button" className="thread-swatch" data-hex={hex} style={{background: hex}} title={name} aria-label={name}
   aria-pressed={hex === cur} onClick={() => pick(hex)} onPointerEnter={() => setHover(name)} onFocus={() => setHover(name)}
   onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)} />
 );
 return (
  <div id="threadPop" ref={ref} role="dialog" aria-label={t('Choose a thread color')} hidden={!owner} className="picker-sheet thread-sheet"
   style={{left: place.left, top: place.top, width: place.width, height: place.height}}>
   {owner && (
    <>
     <div className="sheet-head thread-head">
      <span className="picker-caption">{t('Thread')}</span>
      <CloseButton onClick={() => closeThreadPopover(true)} />
     </div>
     <div className="thread-current">
      <span className={owner.value ? 'sw' : 'sw none'} style={owner.value ? {background: owner.value} : undefined} aria-hidden="true" />
      <span className="thread-current-name">{owner.value ? threadName(owner.value) : t('No thread')}</span>
     </div>
     <div className="thread-picker-body">
      <div className="thread-grid">
       {owner.allowNone !== false && (
        <button type="button" className="thread-swatch none-btn" aria-pressed={!cur} aria-label={t('No thread')} title={t('No thread')}
         onClick={() => pick('')} onPointerEnter={() => setHover(t('No thread'))} onPointerLeave={() => setHover(null)}
         onFocus={() => setHover(t('No thread'))} onBlur={() => setHover(null)} />
       )}
       {THREAD_PALETTE.map(([name, hex]) => swatch(hex, t(name), hex))}
      </div>
      <p className="thread-name" aria-live="polite">{shown}</p>
      <details className="thread-custom" open={saved.length > 0}>
       <summary>{t('Custom colour')}</summary>
       {saved.length > 0 && <div className="thread-grid thread-saved">{saved.map(hex => swatch(hex, hex, `saved-${hex}`))}</div>}
       <FormRow label={t('Hex color')} htmlFor="threadHex" control={
        <input id="threadHex" type="text" className="form-field" value={hexText} placeholder="#rrggbb" maxLength={7}
         onChange={e => setHexText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); useTyped(); } }} />
       } action={
        <button type="button" className="form-action form-action-button" aria-label={t('Add this colour')} title={t('Add this colour')} onClick={useTyped}>
         <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-apply" /></svg>
        </button>
       } />
      </details>
     </div>
    </>
   )}
  </div>
 );
}
