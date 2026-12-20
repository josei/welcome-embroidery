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
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
const FILL_METHODS = [
 {value: 'rows', label: 'Rows', short: 'Rows', icon: 'i-rows', thumb: 'fill', hint: 'Tatami: parallel rows of short stitches, each row offset from the last, so the fill lies flat and even.'},
 {value: 'contour', label: 'Rings', short: 'Rings', icon: 'i-contour', thumb: 'contour'},
 {value: 'spiral', label: 'Spiral', short: 'Spiral', icon: 'i-spiral', thumb: 'spiral'},
 {value: 'meander', label: 'Meander', short: 'Meander', icon: 'i-meander', thumb: 'meander'},
 {value: 'guided', label: 'Guided', short: 'Guided', icon: 'i-guided', thumb: 'guided', hint: 'The rows follow a line you draw.'},
 {value: 'cross', label: 'Cross stitch', short: 'Cross', icon: 'i-cross', thumb: 'cross'},
 {value: 'ripple', label: 'Ripple', short: 'Ripple', icon: 'i-ripple-fill', thumb: 'ripple'},
 {value: 'motif', label: 'Loop fill', short: 'Loops', icon: 'i-loop-fill', thumb: 'motif'},
 {value: 'sequin', label: 'Sequin fill', short: 'Sequins', icon: 'i-star', thumb: 'sequin'},
 {value: 'bling', label: 'Bling fill', short: 'Bling', icon: 'i-diamond', thumb: 'bling'},
];
const DEFAULT_THREADS = ['#527461', '#d9897e', '#d3ad61', '#89a377'];
const THREAD_OPTIONS = [{value: '', label: t('None')}, ...DEFAULT_THREADS.map(hex => ({value: hex, label: threadName(hex)}))];
const paletteOptions = (value: string) => value && !THREAD_OPTIONS.some(o => o.value.toLowerCase() === value.toLowerCase()) ?
 [...THREAD_OPTIONS, {value, label: threadName(value)}] : THREAD_OPTIONS;
const FILL_TILES = FILL_METHODS.map(o => ({value: o.value, label: o.label, short: o.short, glyph: o.icon, hint: o.hint}));

/** The fill pattern choice: the stitch panel's own row, before the accordion and run rows. */
export function StitchBlendRows() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const choices = useSyncExternalStore(stitchChoicesState.subscribe, stitchChoicesState.get);
 return (
   <FormChoice id="fillMethod" rowId="methodRow" hidden={rows.methodRow} label="Fill pattern" options={FILL_TILES} value={choices.fillMethod}
    onChange={v => stitchChoiceActions.choose('fillMethod', v)} />
 );
}

/**
 * The colour gradient fold. It sits last in the stitch section, so no row follows it: its thread, its colours and its range
 * are one block. The colour rows show only once a blend thread is chosen.
 */
export function StitchBlendColours() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 const angle = useDecimalNumber(panel.blendAngle, text => stitchPanelActions.commitBlendAngle(text), {min: -360, max: 360}, {allowEmpty: true, unit: '°'});
 const start = useDecimalNumber(panel.blendStart, text => stitchPanelActions.commitBlendRange('blendStart', text), {min: 0, max: 100}, {unit: '%'});
 const end = useDecimalNumber(panel.blendEnd, text => stitchPanelActions.commitBlendRange('blendEnd', text), {min: 0, max: 100}, {unit: '%'});
 return (
   <Fold id="blendRow" className="blend-fold" hidden={rows.blendRow} summary={t('Color gradient')}>
    <FormSelect id="blendThread" label={t('Blend thread')} ariaLabel={t('Blend thread')} value={panel.blendThread} onChange={v => stitchPanelActions.chooseBlendThread(v)}>
     {THREAD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </FormSelect>
    <div id="blendPaletteRow" data-depends-on={panel.blendPalette.some(Boolean)?undefined:'blendThread'} hidden={!panel.blendThread&&!panel.blendPalette.some(Boolean)}>{panel.blendPalette.map((value, k) => (
     <FormSelect key={k} id={'blendPalette' + k} label={t(`Color ${k + 1}`)} ariaLabel={t(`Color ${k + 1}`)} value={value}
      onChange={v => stitchPanelActions.chooseBlendPalette(k, v)}>
      {paletteOptions(value).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
     </FormSelect>
    ))}</div>
    <div id="blendRange" hidden={rows.blendRange}>
     <FormNumberRow id="blendAngle" rowId="blendAngleRow" label={t('Direction')} ariaLabel={t('Direction')} field={angle} placeholder="—"
      title={t('Angle of the blend, −360 to 360°; empty blends across the rows')} />
     <FormNumberRow id="blendStart" label={t('From')} ariaLabel={t('From')} field={start} />
     <FormNumberRow id="blendEnd" label={t('To')} ariaLabel={t('To')} field={end} />
    </div>
   </Fold>
 );
}
