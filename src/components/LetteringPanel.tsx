import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useLayoutEffect, useRef, useSyncExternalStore} from 'react';
import type {ChangeEvent, FocusEvent, KeyboardEvent} from 'react';
import {letteringActions, letteringFieldsState} from '../letteringFieldsState.js';
import {useDraftInput} from './useDraftInput';
import {useDecimalNumber} from './useDecimalInput';
import {selectAllInField} from './selectAllKey';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {t} from '../i18n.js';
import {FormChoice, FormRow} from './FormControls';
// The lettering panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// The Fill and Outline choices for outline fonts: the value, its label and its icon.
const STITCH_CHOICES: Array<[string, string, string]> = [['fill', 'Fill', 'i-fill'], ['run', 'Outline (running)', 'i-run']];
export function LetteringPanel() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const l = useSyncExternalStore(letteringFieldsState.subscribe, letteringFieldsState.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 const along = useDecimalNumber(l.alongOffset, text => letteringActions.commit('alongOffset', text));
 const draftText = useDraftInput(l.text, v => letteringActions.commit('text', v), 'typed', false);
 const text = {...draftText, onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => {
  selectAllInField(e);
  draftText.onKeyDown(e);
 }, onBlur: (e: FocusEvent<HTMLTextAreaElement>) => {
  draftText.onBlur(e);
  e.currentTarget.scrollTop = 0;
 }, onChange: (e: ChangeEvent<HTMLTextAreaElement>) => {
  draftText.onChange(e);
  letteringActions.preview(e.target.value);
 }};
// A long text scrolls to its end while it has focus, which is what keeps the caret visible. Unfocused, it shows the start.
const textRef = useRef<HTMLTextAreaElement>(null);
useLayoutEffect(() => {
 const el = textRef.current;
 if (el && el !== document.activeElement) el.scrollTop = 0;
}, [text.value]);
 const height = useDecimalNumber(l.height, v => letteringActions.commit('height', v), {min: Number(l.heightMin), max: Number(l.heightMax)});
 const tracking = useDecimalNumber(l.tracking, v => letteringActions.commit('tracking', v), {min: -10, max: 30}, {unit: ''});
 const wordSpacing = useDecimalNumber(l.wordSpacing, v => letteringActions.commit('wordSpacing', v), {min: -10, max: 50}, {unit: ''});
 const lineHeight = useDecimalNumber(l.lineHeight, v => letteringActions.commit('lineHeight', v), {min: 0.5, max: 3}, {unit: ''});
 const boldMm = useDecimalNumber(l.boldMm, v => letteringActions.commit('boldMm', v), {min: 0, max: 3});
 const italicDeg = useDecimalNumber(l.italicDeg, v => letteringActions.commit('italicDeg', v), {min: 0, max: 35}, {unit: '°'});
 return (
  <section id="secText" data-sec="" hidden={layout.secText}><h4 className="section-heading">Lettering</h4><label id="followRow" hidden={rows.followRow}>Follow path<select id="followPath"
    title="Make the text follow a path; it stays attached when the path is edited" value={panel.followPathValue} onChange={e =>
    stitchPanelActions.chooseFollowPath(e.target.value)}>{panel.followPathOptions.map(o =>
    <option key={o.value} value={o.value}>{o.label}</option>)}</select></label><label id="alongRow" hidden={rows.alongRow}>{"Offset along path (mm)"}<input id="alongOffset" type="text" inputMode="decimal" step="0.5" {...along.inputProps} />{along.note && <span className="clamp-note" role="status">{along.note}</span>}</label>
<div className="font-field"><span className="font-label">Font</span><button id="fontButton" type="button" className="font-button" aria-haspopup="dialog"
  aria-expanded="false" aria-controls="fontPanel"><svg id="fontButtonPreview" className="font-preview" aria-hidden="true"></svg><span
    id="fontButtonName">Welcome Mono</span><svg className="icon chevron" aria-hidden="true"><use href="#i-chevron"/></svg></button>
<select id="font" className="sr-only" tabIndex={-1} aria-label="Embroidery font" value={l.fontValue} onChange={e =>
  letteringActions.choose('font', e.target.value)}>{l.fontOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
<label className="block">Text<textarea id="letteringText" ref={textRef} rows={2} maxLength={120} aria-label="Text content" {...text} disabled={l.textOff} /></label>
<label>Font size (mm)<input id="letteringHeight" type="text" inputMode="decimal" min={l.heightMin} max={l.heightMax} {...height.inputProps} title={l.heightTitle || height.inputProps.title} step="0.5" disabled={l.textOff} />{height.note && <span className="clamp-note" role="status">{height.note}</span>}</label>
<FormRow label={t('Style')} control={<div className="icon-seg style-seg" role="group" aria-label={t('Style')}>
  <button type="button" id="textBold" className="chrome-state" aria-pressed={l.bold} disabled={l.styleOff} onClick={() => letteringActions.press('bold')} title={t('Bold (adds weight to fills and satin columns)')} aria-label={t('Bold')}><b>B</b></button>
  <button type="button" id="textItalic" className="chrome-state" aria-pressed={l.italic} disabled={l.styleOff} onClick={() => letteringActions.press('italic')} title={t('Italic (slant)')} aria-label={t('Italic')}><i>I</i></button>
  <button type="button" id="alignLeft" className="chrome-state" data-align-text="left" aria-pressed={l.align === 'left'} disabled={l.styleOff} onClick={() => letteringActions.press('align', 'left')} title={t('Align left')} aria-label={t('Align left')}><svg className="icon" aria-hidden="true"><use href="#i-al-left"/></svg></button>
  <button type="button" id="alignCenter" className="chrome-state" data-align-text="center" aria-pressed={l.align === 'center'} disabled={l.styleOff} onClick={() => letteringActions.press('align', 'center')} title={t('Align center')} aria-label={t('Align center')}><svg className="icon" aria-hidden="true"><use href="#i-al-hcenter"/></svg></button>
  <button type="button" id="alignRight" className="chrome-state" data-align-text="right" aria-pressed={l.align === 'right'} disabled={l.styleOff} onClick={() => letteringActions.press('align', 'right')} title={t('Align right')} aria-label={t('Align right')}><svg className="icon" aria-hidden="true"><use href="#i-al-right"/></svg></button>
 </div>} />
{l.styleOffWhy && <p className="font-info style-hint" role="note">{l.styleOffWhy === 'select' ? t('Select lettering on the canvas, or add some, to set bold and italic.') : t('Bold and italic need an outline or satin font. This font is single-line: choose another under Font.')}</p>}
<div className="tool-grid text-options"><label>{"Letter spacing (mm)"}<input id="tracking" type="text" inputMode="decimal" min="-10" max="30" step="0.1" {...tracking.inputProps} disabled={l.styleOff} />{tracking.note && <span className="clamp-note" role="status">{tracking.note}</span>}</label><span></span><label>{"Word spacing (mm)"}<input id="wordSpacing" type="text" inputMode="decimal" min="-10" max="50" step="0.5" {...wordSpacing.inputProps} disabled={l.styleOff} />{wordSpacing.note && <span className="clamp-note" role="status">{wordSpacing.note}</span>}</label><span></span>
  <label>{"Line height (×)"}<input id="lineHeight" type="text" inputMode="decimal" min="0.5" max="3" step="0.05" {...lineHeight.inputProps} disabled={l.styleOff} />{lineHeight.note && <span className="clamp-note" role="status">{lineHeight.note}</span>}</label><label className="switch-row" style={{gridColumn: '1 / -1'}} title="Stack the letters one under another, top to bottom"><span>Vertical (one letter under another)</span><span className="switch-control"><input id="textVertical" type="checkbox" role="switch" className="switch-input" checked={l.vertical} disabled={l.styleOff} onChange={e => letteringActions.choose('vertical', e.target.checked)} /><span className="switch-state" aria-hidden="true">{l.vertical ? 'On' : 'Off'}</span></span></label>
<label className="switch-row" style={{gridColumn: '1 / -1'}} title="Each letter of this text takes one name from the names list"><span>Name drop: this text takes each name</span><span className="switch-control"><input id="textNameDrop" type="checkbox" role="switch" className="switch-input" checked={l.nameDrop} onChange={e => letteringActions.choose('nameDrop', e.target.checked)} /><span className="switch-state" aria-hidden="true">{l.nameDrop ? 'On' : 'Off'}</span></span></label><span></span>
<label title="Extra weight added to fills and satin columns, in mm. The B button turns bold on or off at a default amount.">{"Bold thickness (mm)"}<input id="boldMm" type="text" inputMode="decimal" min="0" max="3" step="0.1" {...boldMm.inputProps} disabled={l.styleOff} />{boldMm.note && <span className="clamp-note" role="status">{boldMm.note}</span>}</label><span></span>
<label title="Slant of the letters, in degrees. The I button turns italic on or off at a default amount.">{"Italic slant (°)"}<input id="italicDeg" type="text" inputMode="decimal" min="0" max="35" step="1" {...italicDeg.inputProps} disabled={l.styleOff} />{italicDeg.note && <span className="clamp-note" role="status">{italicDeg.note}</span>}</label><span></span></div>
<FormChoice id="textStitch" rowId="textStitchRow" hidden={rows.textStitchRow} label={t('Sew as')} disabled={l.textOff} value={l.stitch}
  onChange={v => letteringActions.choose('stitch', v)} options={STITCH_CHOICES.map(([value, label, glyph]) => ({value, label: t(label), glyph}))} />
<p id="fontInfo" className="font-info" hidden={l.fontInfoHidden}>{l.fontInfoText}</p>
</section>
 );
}
