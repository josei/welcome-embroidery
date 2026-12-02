import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {IconSelect} from './IconSelect';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {useDecimalNumber} from './useDecimalInput';
import {t} from '../i18n.js';
import {threadName} from '../threadPalette.js';
import {FormChoice, FormNumberRow, FormSelect} from './FormControls';
import {Fold} from './Fold';
import {useHoopInProperties} from './HoopFields';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
const FILL_METHODS = [
 {value: 'rows', label: 'Rows (tatami)', icon: 'i-rows', thumb: 'fill', hint: 'Tatami: parallel rows of short stitches, each row offset from the last, so the fill lies flat and even.'},
 {value: 'contour', label: 'Rings', icon: 'i-contour', thumb: 'contour'},
 {value: 'spiral', label: 'Spiral', icon: 'i-spiral', thumb: 'spiral'},
 {value: 'meander', label: 'Meander', icon: 'i-meander', thumb: 'meander'},
 {value: 'guided', label: 'Guided (follows a line)', icon: 'i-guided', thumb: 'guided'},
 {value: 'cross', label: 'Cross stitch', icon: 'i-cross', thumb: 'cross'},
 {value: 'ripple', label: 'Ripple', icon: 'i-wave', thumb: 'ripple'},
 {value: 'motif', label: 'Loop fill', icon: 'i-loops', thumb: 'motif'},
 {value: 'sequin', label: 'Sequin fill', icon: 'i-star', thumb: 'sequin'},
 {value: 'bling', label: 'Bling fill', icon: 'i-diamond', thumb: 'bling'},
];
const DEFAULT_THREADS = ['#527461', '#d9897e', '#d3ad61', '#89a377'];
const THREAD_OPTIONS = [{value: '', label: t('None')}, ...DEFAULT_THREADS.map(hex => ({value: hex, label: threadName(hex)}))];
const paletteOptions = (value: string) => value && !THREAD_OPTIONS.some(o => o.value.toLowerCase() === value.toLowerCase()) ?
 [...THREAD_OPTIONS, {value, label: threadName(value)}] : THREAD_OPTIONS;
const FILL_TILES = FILL_METHODS.map(o => ({value: o.value, label: o.label, glyph: o.icon}));

export function StitchBlendRows() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const choices = useSyncExternalStore(stitchChoicesState.subscribe, stitchChoicesState.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 const angle = useDecimalNumber(panel.blendAngle, text => stitchPanelActions.commitBlendAngle(text), {min: -360, max: 360}, {allowEmpty: true, unit: '°'});
 const start = useDecimalNumber(panel.blendStart, text => stitchPanelActions.commitBlendRange('blendStart', text), {min: 0, max: 100}, {unit: '%'});
 const end = useDecimalNumber(panel.blendEnd, text => stitchPanelActions.commitBlendRange('blendEnd', text), {min: 0, max: 100}, {unit: '%'});
 const stacked = useHoopInProperties();
 if (stacked) {
  return (
<>
    <Fold id="blendRow" className="blend-fold" hidden={rows.blendRow} summary={t('Color gradient')}>
     <FormSelect id="blendThread" label={t('Blend thread')} ariaLabel={t('Blend thread')} value={panel.blendThread} onChange={v => stitchPanelActions.chooseBlendThread(v)}>
      {THREAD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
     </FormSelect>
     <div id="blendPaletteRow">{panel.blendPalette.map((value, k) => (
      <FormSelect key={k} id={'blendPalette' + k} label={t(`Color ${k + 1}`)} ariaLabel={t(`Color ${k + 1}`)} value={value}
       onChange={v => stitchPanelActions.chooseBlendPalette(k, v)}>
       {paletteOptions(value).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </FormSelect>
     ))}</div>
     <div id="blendRange" hidden={rows.blendRange}>
      <FormNumberRow id="blendAngle" rowId="blendAngleRow" label={t('Direction')} ariaLabel={t('Direction')} field={angle} placeholder={t('across rows')}
       title={t('Angle of the blend, −360 to 360°; empty blends across the rows')} />
      <FormNumberRow id="blendStart" label={t('From')} ariaLabel={t('From')} field={start} />
      <FormNumberRow id="blendEnd" label={t('To')} ariaLabel={t('To')} field={end} />
     </div>
    </Fold>
    <FormChoice id="fillMethod" rowId="methodRow" hidden={rows.methodRow} label="Fill pattern" options={FILL_TILES} value={choices.fillMethod}
     onChange={v => stitchChoiceActions.choose('fillMethod', v)} />
   </>
  );
 }
 return (
  <><div id="blendRow" hidden={rows.blendRow}><label>Blend into thread<select id="blendThread" value={panel.blendThread} onChange={e =>
    stitchPanelActions.chooseBlendThread(e.target.value)}>{THREAD_OPTIONS.map(o =>
    <option key={o.value} value={o.value}>{o.label}</option>)}</select></label><div className="tool-grid" id="blendPaletteRow">{panel.blendPalette.map((value,
    k) =>
    <label key={k}>{`Color ${k + 1}`}<select id={'blendPalette' + k} value={value} onChange={e =>
    stitchPanelActions.chooseBlendPalette(k, e.target.value)}>{paletteOptions(value).map(o =>
    <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>)}</div><div className="tool-grid" id="blendRange"
      hidden={rows.blendRange}><label id="blendAngleRow">{"Direction (°)"}<input id="blendAngle" {...angle.inputProps} type="text" inputMode="decimal" step="5" placeholder={t('across rows')}
      title={t('Angle of the blend, −360 to 360°; empty blends across the rows')} />{angle.note && <span className="clamp-note" role="status">{angle.note}</span>}</label><label>{"From (%)"}<input id="blendStart" {...start.inputProps} type="text" inputMode="decimal" min="0" max="100" step="5" />{start.note && <span className="clamp-note" role="status">{start.note}</span>}</label><label>{"To (%)"}<input id="blendEnd" {...end.inputProps} type="text" inputMode="decimal" min="0" max="100" step="5" />{end.note && <span className="clamp-note" role="status">{end.note}</span>}</label></div></div><label id="methodRow" className="block" hidden={rows.methodRow}>Fill
      pattern<IconSelect id="fillMethod" groupLabel="Fill pattern" labelled value={choices.fillMethod} options={FILL_METHODS} onChoose={v =>
    stitchChoiceActions.choose('fillMethod', v)} /></label></>
 );
}
