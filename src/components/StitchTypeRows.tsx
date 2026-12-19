import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {selectionLabelsState} from '../selectionLabelsState.js';
import {useSyncExternalStore} from 'react';
import {SATIN_WIDTH_DEFAULT, typeRowsActions, typeRowsState} from '../typeRowsState.js';
import {loopRowsActions, loopRowsState} from '../loopRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {SATIN_WIDTH_RANGE} from '../fieldRanges.js';
import {FormAction, FormChoice, FormNumberRow, FormSelect, SectionHeading} from './FormControls';
import type {TileOption} from './FormTiles';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {t} from '../i18n.js';
import {MIXED_THREAD, mixedTypeNote} from '../mixedSelection.js';
// Part of the stitch panel, rendered by React. Ids match the markup app.js wires them to, because app.js addresses them by id.
// The stitch type is a choice that opens its tiles; the other settings are form rows.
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
 const typeOptions: TileOption[] = [
  {value: 'fill', label: 'Fill', short: 'Fill', glyph: 'i-fill', disabled: choices.fillOff},
  {value: 'run', label: 'Running stitch', short: 'Running', glyph: 'i-run'},
  {value: 'satin', label: 'Satin column', short: 'Satin', glyph: 'i-satin', disabled: choices.satinOff},
  {value: 'motif', label: 'Motif loops', short: 'Loops', glyph: 'i-cross'},
  {value: 'sequin', label: 'Sequins', short: 'Sequins', glyph: 'i-ripple'},
  {value: 'bead', label: 'Beads', short: 'Beads', glyph: 'i-satin'},
  {value: 'bling', label: 'Bling', short: 'Bling', glyph: 'i-ripple'},
 ];
 // The reason the type is limited, said in the type's title rather than under the field.
 const typeHint = [choices.satinOff && t('Satin column needs a path. Convert to path first.'), choices.typeMixed && mixedTypeNote()].filter(Boolean).join('. ');
 const reset = satinWidthDiffers && (
  <FormAction id="satinWidthReset" name={t('Reset to default ({n} mm)', {n: SATIN_WIDTH_DEFAULT})} glyph="i-reset"
   onClick={() => typeRowsActions.commit('satinWidth', String(SATIN_WIDTH_DEFAULT))} />
 );
 return (
  <>
   <SectionHeading id="stitchTitle" name={labels.stitchTitle} unit="mm" />
   <FormChoice id="type" rowId={undefined} hidden={layout.typeHidden} label="Stitch type" options={typeOptions} value={choices.type}
    disabled={choices.typeDisabled} onChange={v => stitchChoiceActions.choose('type', v)} hint={typeHint} />
   <FormSelect id="thread" hidden={layout.threadHidden} label="Thread" ariaLabel="Thread" value={panel.threadValue}
    onChange={v => stitchPanelActions.chooseThread(v)}>
    {panel.threadOptions.map(o => <option key={o.value} value={o.value} disabled={o.value === MIXED_THREAD}>{o.label}</option>)}
   </FormSelect>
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
