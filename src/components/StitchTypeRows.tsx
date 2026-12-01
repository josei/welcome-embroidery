import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {selectionLabelsState} from '../selectionLabelsState.js';
import {useSyncExternalStore} from 'react';
import {SATIN_WIDTH_DEFAULT, typeRowsActions, typeRowsState} from '../typeRowsState.js';
import {loopRowsActions, loopRowsState} from '../loopRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {SATIN_WIDTH_RANGE} from '../fieldRanges.js';
import {IconSelect} from './IconSelect';
import {FormSelect} from './FormControls';
import {useHoopInProperties} from './HoopFields';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {t} from '../i18n.js';
import {MIXED_THREAD, mixedTypeNote} from '../mixedSelection.js';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function StitchTypeRows() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const choices = useSyncExternalStore(stitchChoicesState.subscribe, stitchChoicesState.get);
 const labels = useSyncExternalStore(selectionLabelsState.subscribe, selectionLabelsState.get);
 const type = useSyncExternalStore(typeRowsState.subscribe, typeRowsState.get);
 const loop = useSyncExternalStore(loopRowsState.subscribe, loopRowsState.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 const satinWidth = useDecimalNumber(type.satinWidth, text => typeRowsActions.commit('satinWidth', text), SATIN_WIDTH_RANGE);
 const satinWidthDiffers = Number(type.satinWidth) !== SATIN_WIDTH_DEFAULT;
 const motifSpacing = useDecimalNumber(type.motifSpacing, text => typeRowsActions.commit('motifSpacing', text), {min: 1, max: 20});
 const motifSize = useDecimalNumber(type.motifSize, text => typeRowsActions.commit('motifSize', text), {min: 0.4, max: 6});
 const stacked = useHoopInProperties();
 return (
  <><h4 id="stitchTitle" className="section-heading">{labels.stitchTitle}</h4><label className="block" hidden={layout.typeHidden}>Stitch type<IconSelect id="type"
    groupLabel="Stitch type" labelled value={choices.type} disabled={choices.typeDisabled} options={[
    {value: 'fill', label: 'Fill', icon: 'i-fill', thumb: 'fill', disabled: choices.fillOff},
    {value: 'run', label: 'Running stitch', icon: 'i-run', thumb: 'run'},
    {value: 'satin', label: 'Satin column', icon: 'i-satin', thumb: 'satin', disabled: choices.satinOff},
    {value: 'motif', label: 'Motif loops', icon: 'i-cross', thumb: 'motif'}, {value: 'sequin', label: 'Sequins', icon: 'i-ripple', thumb: 'sequin'},
    {value: 'bead', label: 'Beads', icon: 'i-satin', thumb: 'bead'}, {value: 'bling', label: 'Bling', icon: 'i-ripple', thumb: 'bling'}]} onChoose={v =>
    stitchChoiceActions.choose('type', v)} />{choices.satinOff && <p id="satinOffHint" className="sel-hint">{t('Satin column needs a path. Convert to path first.')}</p>}{choices.typeMixed && <p id="typeMixedHint" className="sel-hint">{mixedTypeNote()}</p>}</label>{stacked ? (
     <FormSelect id="thread" hidden={layout.threadHidden} label="Thread" ariaLabel="Thread" value={panel.threadValue}
      onChange={v => stitchPanelActions.chooseThread(v)}>
      {panel.threadOptions.map(o => <option key={o.value} value={o.value} disabled={o.value === MIXED_THREAD}>{o.label}</option>)}
     </FormSelect>
    ) : (
     <label hidden={layout.threadHidden}>Thread<select id="thread" value={panel.threadValue} onChange={e =>
      stitchPanelActions.chooseThread(e.target.value)}>{panel.threadOptions.map(o =>
      <option key={o.value} value={o.value} disabled={o.value === MIXED_THREAD}>{o.label}</option>)}</select></label>
    )}<div id="satinRow" className="field-reset" hidden={rows.satinRow}><label>{"Satin width (mm)"}<input id="satinWidth" {...satinWidth.inputProps} type="text" inputMode="decimal" min="0.5" max="12" step="0.5" />{satinWidth.note && <span className="clamp-note" role="status">{satinWidth.note}</span>}</label><button id="satinWidthReset" type="button" className="reset-default" hidden={!satinWidthDiffers}
    title={t('Reset to default ({n} mm)', {n: SATIN_WIDTH_DEFAULT})} aria-label={t('Reset to default ({n} mm)', {n: SATIN_WIDTH_DEFAULT})} onClick={() => typeRowsActions.commit('satinWidth', String(SATIN_WIDTH_DEFAULT))}><svg className="icon" aria-hidden="true"><use href="#i-reset" /></svg></button></div><label id="motifSpacingRow"
      hidden={rows.motifSpacingRow}>{"Spacing (mm)"}<input id="motifSpacing" {...motifSpacing.inputProps} type="text" inputMode="decimal" min="1" max="20" step="0.5" />{motifSpacing.note && <span className="clamp-note" role="status">{motifSpacing.note}</span>}</label>
    <label id="motifSizeRow" hidden={rows.motifSizeRow}>{"Size (mm)"}<input id="motifSize" {...motifSize.inputProps} type="text" inputMode="decimal" min="0.4" max="6" step="0.2" />{motifSize.note && <span className="clamp-note" role="status">{motifSize.note}</span>}</label><label id="motifShapeRow"
      hidden={rows.motifShapeRow}>Loop shape<select id="motifShape" value={loop.motifShape} onChange={e =>
    loopRowsActions.choose('motifShape', e.target.value)}><option value="circle">Circle</option><option value="leaf">{"Leaf (along the path)"}</option></select></label><label id="motifWarpRow" hidden={rows.motifWarpRow}>Loop size warp<select id="motifWarp"
      title="Shrinks the motif loops from one edge of the shape to the other, or from the start of a motif path to its end (approximate depth cue)"
        value={loop.motifWarp} onChange={e =>
    loopRowsActions.choose('motifWarp',
    e.target.value)}><option value="none">None</option><option value="x" disabled={loop.motifAlong}>Left to right</option><option value="y"
      disabled={loop.motifAlong}>Top to bottom</option><option value="along" disabled={!loop.motifAlong}>Along the path</option></select></label></>
 );
}
