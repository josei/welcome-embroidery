import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {pivotActions, pivotState} from '../pivotState.js';
import {transformActions, transformState} from '../transformState.js';
import {useDecimalNumber} from './useDecimalInput';
import {SHAPE_SIZE_RANGE} from '../fieldRanges.js';
import {radiusActions, radiusState} from '../radiusState.js';
import {FormAction, FormRow, SectionHeading} from './FormControls';
// The transform panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function TransformPanel() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const radiusFields = useSyncExternalStore(radiusState.subscribe, radiusState.get);
 const radius = useDecimalNumber(radiusFields.radius, text => radiusActions.commit('radius', text), {min: 0, max: 500});
 const radiusTL = useDecimalNumber(radiusFields.radiusTL, text => radiusActions.commit('radiusTL', text), {min: 0, max: 500});
 const radiusTR = useDecimalNumber(radiusFields.radiusTR, text => radiusActions.commit('radiusTR', text), {min: 0, max: 500});
 const radiusBR = useDecimalNumber(radiusFields.radiusBR, text => radiusActions.commit('radiusBR', text), {min: 0, max: 500});
 const radiusBL = useDecimalNumber(radiusFields.radiusBL, text => radiusActions.commit('radiusBL', text), {min: 0, max: 500});
 const {pivot, picking} = useSyncExternalStore(pivotState.subscribe, pivotState.get);
 const fields = useSyncExternalStore(transformState.subscribe, transformState.get);
 const posX = useDecimalNumber(fields.posX, text => transformActions.commit('posX', text));
 const posY = useDecimalNumber(fields.posY, text => transformActions.commit('posY', text));
 const sizeW = useDecimalNumber(fields.sizeW, text => transformActions.commit('sizeW', text), SHAPE_SIZE_RANGE);
 const sizeH = useDecimalNumber(fields.sizeH, text => transformActions.commit('sizeH', text), SHAPE_SIZE_RANGE);
 const rotation = useDecimalNumber(fields.rotation, text => transformActions.commit('rotation', text), undefined, {unit: '°'});
 const info = picking ? t('Click the canvas to set the pivot.') : pivot ? t('Pivot at {x}, {y} mm', {x: pivot[0], y: pivot[1]}) : '';
 // The transform is a form, one row per field, with the ids and commit paths the panel's fields are wired to.
 // An angle's unit is the field's hint under it, written as a word so the hint stays on one line.
 const numberRow = (id: string, label: string, field: ReturnType<typeof useDecimalNumber>, step: string, ariaLabel = label, hint?: string) => (
  <FormRow label={label} htmlFor={id} note={<>{hint && <span className="field-range">{hint}</span>}{field.note && <span className="clamp-note" role="status">{field.note}</span>}</>}
   control={<input id={id} type="text" inputMode="decimal" className="form-field" aria-label={ariaLabel} step={step} {...field.inputProps} />} />
 );
 return (
  <section id="secTransform" data-sec="" hidden={layout.secTransform}><SectionHeading name="Transform" unit="mm" />
   {numberRow('posX', 'X', posX, '0.1')}
   {numberRow('posY', 'Y', posY, '0.1')}
   {numberRow('sizeW', t('Width'), sizeW, '0.1')}
   {numberRow('sizeH', t('Height'), sizeH, '0.1')}
   {numberRow('rotation', t('Rotation'), rotation, '1', t('Rotation'), t('Degrees'))}
   {/* The pivot's two commands share the control column as equal cells, like the other glyph command rows. Reset stays in
       its cell and is disabled while no pivot is set, so the pair never changes width. */}
   <FormRow label={t('Pivot')} htmlFor="pivotPick" note={info && <span id="pivotInfo" className="form-caption" role="status">{info}</span>}
    control={<div className="form-glyph-set" role="group" aria-label={t('Pivot')}>
     <FormAction id="pivotPick" name={t('Set pivot')} glyph="i-snap" pressed={picking} onClick={() => pivotActions.togglePick()} />
     <FormAction id="pivotReset" name={t('Use center')} glyph="i-reset" disabled={!pivot} onClick={() => pivotActions.reset()} />
    </div>} />
   <div id="radiusRow" hidden={rows.radiusRow}>
    {numberRow('radius', 'Corner radius', radius, '0.5')}
    {numberRow('radiusTL', 'Top-left corner', radiusTL, '0.5', 'Top-left corner radius (mm)')}
    {numberRow('radiusTR', 'Top-right corner', radiusTR, '0.5', 'Top-right corner radius (mm)')}
    {numberRow('radiusBR', 'Bottom-right corner', radiusBR, '0.5', 'Bottom-right corner radius (mm)')}
    {numberRow('radiusBL', 'Bottom-left corner', radiusBL, '0.5', 'Bottom-left corner radius (mm)')}
   </div>
  </section>
 );
}
