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
import {FormButtonPair, FormChoice, FormGlyphSet, FormNumberRow, FormRow, FormSection, FormSelect, FormText, FormToggle, SectionHeading, numberPlaceholder} from './FormControls';
import type {TileOption} from './FormTiles';
// The lettering panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// The Fill and Outline choices for outline fonts: the value, its label and its icon.
const STITCH_CHOICES: TileOption[] = [
 {value: 'fill', label: 'Fill', glyph: 'i-fill'},
 {value: 'run', label: 'Outline', short: 'Outline', glyph: 'i-run', hint: 'The letters\' edges, in running stitch.'},
];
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
 // Why bold and italic are off, said in the buttons' titles rather than under them.
 const styleTitle = (name: string) => [name, l.styleOffWhy === 'select' ? t('Select lettering on the canvas, or add some, to set bold and italic.') : l.styleOffWhy ? t('Bold and italic need an outline or satin font. This font is single-line: choose another under Font.') : ''].filter(Boolean).join('. ');
 return (
  <section id="secText" data-sec="" data-scope="object" hidden={layout.secText}><SectionHeading name="Lettering" unit="mm" />
<FormSection>
  <FormText id="letteringText" label={t('Text')} ariaLabel={t('Text content')} rows={2} maxLength={120} textRef={textRef} value={text.value}
    onChange={v => text.onChange({target: {value: v}} as ChangeEvent<HTMLTextAreaElement>)} onFocus={text.onFocus} onKeyDown={text.onKeyDown} onBlur={text.onBlur} disabled={l.textOff} />
  <FormSelect id="followPath" hidden={rows.followRow} label={t('Follow path')} ariaLabel={t('Follow path')} value={panel.followPathValue}
    onChange={v => stitchPanelActions.chooseFollowPath(v)}>
    {panel.followPathOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
  </FormSelect>
  <FormNumberRow id="alongOffset" hidden={rows.alongRow} label={t('Offset along path')} ariaLabel={t('Offset along path')} field={along} step="0.5" />
  <FormRow label={t('Font')} htmlFor="fontButton" control={<>
    <button id="fontButton" type="button" className="form-field form-choice-button form-select font-button" aria-haspopup="dialog"
      aria-expanded="false" aria-controls="fontPanel" title={[t('Font'), l.fontInfoHidden ? '' : l.fontInfoText].filter(Boolean).join('. ')}><svg id="fontButtonPreview" className="font-preview" aria-hidden="true"></svg>
      <span id="fontButtonName" className="sr-only">Welcome Mono</span></button>
    <select id="font" className="sr-only" tabIndex={-1} aria-label="Embroidery font" value={l.fontValue} onChange={e =>
      letteringActions.choose('font', e.target.value)}>{l.fontOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
  </>} />
  <FormNumberRow id="letteringHeight" label={t('Size')} ariaLabel={t('Size')} field={height} min={l.heightMin} max={l.heightMax} step="0.5"
    title={l.heightTitle || undefined} disabled={l.textOff} />
</FormSection>
<FormSection>
  <FormButtonPair label={t('Style')} first={{id: 'textBold', label: t('Bold'), pressed: l.bold, disabled: l.styleOff, onClick: () => letteringActions.press('bold'), title: styleTitle(t('Bold (adds weight to fills and satin columns)'))}}
    second={{id: 'textItalic', label: t('Italic'), pressed: l.italic, disabled: l.styleOff, onClick: () => letteringActions.press('italic'), title: styleTitle(t('Italic (slant)'))}} />
  <FormGlyphSet label={t('Align')} name={t('Align')} options={[
    {id: 'alignLeft', name: t('Align left'), glyph: 'i-al-left', pressed: l.align === 'left', disabled: l.styleOff, onClick: () => letteringActions.press('align', 'left')},
    {id: 'alignCenter', name: t('Align center'), glyph: 'i-al-hcenter', pressed: l.align === 'center', disabled: l.styleOff, onClick: () => letteringActions.press('align', 'center')},
    {id: 'alignRight', name: t('Align right'), glyph: 'i-al-right', pressed: l.align === 'right', disabled: l.styleOff, onClick: () => letteringActions.press('align', 'right')},
  ]} />
  <FormNumberRow id="boldMm" label={t('Bold thickness')} ariaLabel={t('Bold thickness')} field={boldMm} step="0.1" min="0" max="3" disabled={l.styleOff}
    title="Extra weight added to fills and satin columns, in mm. The B button turns bold on or off at a default amount." />
  <FormNumberRow id="italicDeg" label={t('Italic slant')} ariaLabel={t('Italic slant')} suffix="°" field={italicDeg} step="1" min="0" max="35" disabled={l.styleOff}
    title="Slant of the letters, in degrees. The I button turns italic on or off at a default amount." />
</FormSection>
<FormSection>
  <FormNumberRow id="tracking" label={t('Between letters')} ariaLabel={t('Between letters')} field={tracking} step="0.1" min="-10" max="30" disabled={l.styleOff} />
  <FormNumberRow id="wordSpacing" label={t('Between words')} ariaLabel={t('Between words')} field={wordSpacing} step="0.5" min="-10" max="50" disabled={l.styleOff} />
  <FormNumberRow id="lineHeight" label={t('Line height')} ariaLabel={t('Line height')} field={lineHeight} step="0.05" min="0.5" max="3" disabled={l.styleOff} />
  <FormToggle id="textVertical" label={t('Vertical')} checked={l.vertical} disabled={l.styleOff} title="Stack the letters one under another, top to bottom"
    onChange={checked => letteringActions.choose('vertical', checked)} />
</FormSection>
<FormSection>
  <FormToggle id="textNameDrop" label={t('Name drop')} checked={l.nameDrop} title="Each letter of this text takes one name from the names list"
    onChange={checked => letteringActions.choose('nameDrop', checked)} />
</FormSection>
<FormChoice id="textStitch" rowId="textStitchRow" hidden={rows.textStitchRow} label="Sew as" disabled={l.textOff} value={l.stitch}
  onChange={v => letteringActions.choose('stitch', v)} options={STITCH_CHOICES} />
</section>
 );
}
