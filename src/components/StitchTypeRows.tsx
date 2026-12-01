import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {selectionLabelsState} from '../selectionLabelsState.js';
import {useSyncExternalStore} from 'react';
import {SATIN_WIDTH_DEFAULT, typeRowsActions, typeRowsState} from '../typeRowsState.js';
import {loopRowsActions, loopRowsState} from '../loopRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {SATIN_WIDTH_RANGE} from '../fieldRanges.js';
import {IconSelect} from './IconSelect';
import {FormAction, FormChoice, FormNumberRow, FormSelect, type TileOption} from './FormControls';
import {useHoopInProperties} from './HoopFields';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {t} from '../i18n.js';
import {MIXED_THREAD, mixedTypeNote} from '../mixedSelection.js';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// On phones and tablets (stacked) the same settings are form rows: the stitch type is a choice that opens its tiles.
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
 const typeOptions: TileOption[] = [
  {value: 'fill', label: 'Fill', glyph: 'i-fill', disabled: choices.fillOff},
  {value: 'run', label: 'Running stitch', glyph: 'i-run'},
  {value: 'satin', label: 'Satin column', glyph: 'i-satin', disabled: choices.satinOff},
  {value: 'motif', label: 'Motif loops', glyph: 'i-cross'},
  {value: 'sequin', label: 'Sequins', glyph: 'i-ripple'},
  {value: 'bead', label: 'Beads', glyph: 'i-satin'},
  {value: 'bling', label: 'Bling', glyph: 'i-ripple'},
 ];
 const satinHint = choices.satinOff && <p id="satinOffHint" className="sel-hint">{t('Satin column needs a path. Convert to path first.')}</p>;
 const mixedHint = choices.typeMixed && <p id="typeMixedHint" className="sel-hint">{mixedTypeNote()}</p>;
 const threadRow = stacked ? (
  <FormSelect id="thread" hidden={layout.threadHidden} label="Thread" ariaLabel="Thread" value={panel.threadValue}
   onChange={v => stitchPanelActions.chooseThread(v)}>
   {panel.threadOptions.map(o => <option key={o.value} value={o.value} disabled={o.value === MIXED_THREAD}>{o.label}</option>)}
  </FormSelect>
 ) : (
  <label hidden={layout.threadHidden}>Thread<select id="thread" value={panel.threadValue} onChange={e =>
   stitchPanelActions.chooseThread(e.target.value)}>{panel.threadOptions.map(o =>
   <option key={o.value} value={o.value} disabled={o.value === MIXED_THREAD}>{o.label}</option>)}</select></label>
 );
 if (stacked) {
  const reset = satinWidthDiffers && (
   <FormAction id="satinWidthReset" name={t('Reset to default ({n} mm)', {n: SATIN_WIDTH_DEFAULT})} glyph="i-reset"
    onClick={() => typeRowsActions.commit('satinWidth', String(SATIN_WIDTH_DEFAULT))} />
  );
  return (
   <>
    <h4 id="stitchTitle" className="section-heading">{labels.stitchTitle}<span className="section-unit">{t('Lengths in mm, angles in °, percentages in %')}</span></h4>
    <FormChoice id="type" rowId={undefined} hidden={layout.typeHidden} label="Stitch type" options={typeOptions} value={choices.type}
     disabled={choices.typeDisabled} onChange={v => stitchChoiceActions.choose('type', v)} note={<>{satinHint}{mixedHint}</>} />
    {threadRow}
    <FormNumberRow id="satinWidth" rowId="satinRow" hidden={rows.satinRow} label={t('Satin width')} ariaLabel={t('Satin width')} field={satinWidth}
     action={reset} title={t('Satin width, 0.5 to 12 mm')} />
    <FormNumberRow id="motifSpacing" rowId="motifSpacingRow" hidden={rows.motifSpacingRow} label={t('Spacing')} ariaLabel={t('Spacing')}
     field={motifSpacing} title={t('Spacing between motif loops, 1 to 20 mm')} />
    <FormNumberRow id="motifSize" rowId="motifSizeRow" hidden={rows.motifSizeRow} label={t('Size')} ariaLabel={t('Size')}
     field={motifSize} title={t('Size of each motif loop, 0.4 to 6 mm')} />
    <FormSelect id="motifShape" rowId="motifShapeRow" hidden={rows.motifShapeRow} label={t('Loop shape')} ariaLabel={t('Loop shape')}
     value={loop.motifShape} onChange={v => loopRowsActions.choose('motifShape', v)}>
     <option value="circle">{t('Circle')}</option><option value="leaf">{t('Leaf (along the path)')}</option>
    </FormSelect>
    <FormSelect id="motifWarp" rowId="motifWarpRow" hidden={rows.motifWarpRow} label={t('Loop size warp')} ariaLabel={t('Loop size warp')}
     title={t('Shrinks the motif loops from one edge of the shape to the other, or from the start of a motif path to its end (approximate depth cue)')}
     value={loop.motifWarp} onChange={v => loopRowsActions.choose('motifWarp', v)}>
     <option value="none">{t('None')}</option><option value="x" disabled={loop.motifAlong}>{t('Left to right')}</option>
     <option value="y" disabled={loop.motifAlong}>{t('Top to bottom')}</option><option value="along" disabled={!loop.motifAlong}>{t('Along the path')}</option>
    </FormSelect>
   </>
  );
 }
 return (
  <><h4 id="stitchTitle" className="section-heading">{labels.stitchTitle}</h4><label className="block" hidden={layout.typeHidden}>Stitch type<IconSelect id="type"
    groupLabel="Stitch type" labelled value={choices.type} disabled={choices.typeDisabled} options={[
    {value: 'fill', label: 'Fill', icon: 'i-fill', thumb: 'fill', disabled: choices.fillOff},
    {value: 'run', label: 'Running stitch', icon: 'i-run', thumb: 'run'},
    {value: 'satin', label: 'Satin column', icon: 'i-satin', thumb: 'satin', disabled: choices.satinOff},
    {value: 'motif', label: 'Motif loops', icon: 'i-cross', thumb: 'motif'}, {value: 'sequin', label: 'Sequins', icon: 'i-ripple', thumb: 'sequin'},
    {value: 'bead', label: 'Beads', icon: 'i-satin', thumb: 'bead'}, {value: 'bling', label: 'Bling', icon: 'i-ripple', thumb: 'bling'}]} onChoose={v =>
    stitchChoiceActions.choose('type', v)} />{satinHint}{mixedHint}</label>{threadRow}<div id="satinRow" className="field-reset" hidden={rows.satinRow}><label>{"Satin width (mm)"}<input id="satinWidth" {...satinWidth.inputProps} type="text" inputMode="decimal" min="0.5" max="12" step="0.5" />{satinWidth.note && <span className="clamp-note" role="status">{satinWidth.note}</span>}</label><button id="satinWidthReset" type="button" className="reset-default" hidden={!satinWidthDiffers}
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
