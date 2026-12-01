import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {pivotActions, pivotState} from '../pivotState.js';
import {transformActions, transformState} from '../transformState.js';
import {useDecimalNumber} from './useDecimalInput';
import {SHAPE_SIZE_RANGE} from '../fieldRanges.js';
import {radiusActions, radiusState} from '../radiusState.js';
import {FormRow} from './FormControls';
import {useHoopInProperties} from './HoopFields';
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
 const stacked = useHoopInProperties();
 if (stacked) {
  // Phones and tablets: the transform is a form, one row per field, with the same ids and commit paths as the desktop markup.
  const numberRow = (id: string, label: string, field: ReturnType<typeof useDecimalNumber>) => (
   <FormRow label={label} htmlFor={id} note={field.note && <span className="clamp-note" role="status">{field.note}</span>}
    control={<input id={id} type="text" inputMode="decimal" className="form-field" aria-label={label} {...field.inputProps} />} />
  );
  return (
   <section id="secTransform" data-sec="" hidden={layout.secTransform}><h4 className="section-heading">Transform · mm</h4>
    {numberRow('posX', 'X', posX)}
    {numberRow('posY', 'Y', posY)}
    {numberRow('sizeW', t('Width'), sizeW)}
    {numberRow('sizeH', t('Height'), sizeH)}
    {numberRow('rotation', 'Rotation (°)', rotation)}
    <FormRow label="Pivot" htmlFor="pivotPick" note={info && <span id="pivotInfo" className="form-caption" role="status">{info}</span>}
     control={<>
      <button type="button" id="pivotPick" className="form-field form-button" aria-pressed={picking} onClick={() => pivotActions.togglePick()} title="Choose the point the rotation field turns the selection around">Set pivot</button>
      <button type="button" id="pivotReset" className="form-field form-button" hidden={!pivot} onClick={() => pivotActions.reset()}>Use center</button>
     </>} />
    <div id="radiusRow" hidden={rows.radiusRow}>
     {numberRow('radius', 'Corner radius', radius)}
     {numberRow('radiusTL', 'Top-left corner', radiusTL)}
     {numberRow('radiusTR', 'Top-right corner', radiusTR)}
     {numberRow('radiusBR', 'Bottom-right corner', radiusBR)}
     {numberRow('radiusBL', 'Bottom-left corner', radiusBL)}
    </div>
   </section>
  );
 }
 return (
  <section id="secTransform" data-sec="" hidden={layout.secTransform}><h4 className="section-heading">Transform · mm</h4><div className="xywh"><label>X<input id="posX" type="text" inputMode="decimal"
    step="0.1" {...posX.inputProps} />{posX.note && <span className="clamp-note" role="status">{posX.note}</span>}</label><label>Y<input id="posY" type="text" inputMode="decimal" step="0.1" {...posY.inputProps} />{posY.note && <span className="clamp-note" role="status">{posY.note}</span>}</label><label>W<input id="sizeW" type="text" inputMode="decimal" min="0.5"
      step="0.1" {...sizeW.inputProps} />{sizeW.note && <span className="clamp-note" role="status">{sizeW.note}</span>}</label><label>H<input id="sizeH" type="text" inputMode="decimal" min="0.5" step="0.1" {...sizeH.inputProps} />{sizeH.note && <span className="clamp-note" role="status">{sizeH.note}</span>}</label></div><label>{"Rotation (°)"}<input id="rotation" type="text" inputMode="decimal" step="1" {...rotation.inputProps} />{rotation.note && <span className="clamp-note" role="status">{rotation.note}</span>}</label><div className="pivot-row"><button type="button" id="pivotPick"
      aria-pressed={picking} onClick={(
    ) =>
    pivotActions.togglePick(
    )} title="Choose the point the rotation field turns the selection around">Set pivot</button><button type="button" id="pivotReset" hidden={!pivot} onClick={(
    ) =>
    pivotActions.reset(
    )}>Use center</button><span id="pivotInfo" className="sel-hint" role="status">{info}</span></div><div id="radiusRow"
      hidden={rows.radiusRow}><label>{"Corner radius (mm)"}<input id="radius" {...radius.inputProps} type="text" inputMode="decimal" min="0" max="500" step="0.5" />{radius.note && <span className="clamp-note" role="status">{radius.note}</span>}</label><div className="corner-radii" role="group"
      aria-label="Corner radii (mm)"><label><span className="corner-name">TL</span><input aria-label="Top-left corner radius (mm)" id="radiusTL" {...radiusTL.inputProps} type="text" inputMode="decimal" min="0" max="500" step="0.5" />{radiusTL.note && <span className="clamp-note" role="status">{radiusTL.note}</span>}</label><label><span className="corner-name">TR</span><input aria-label="Top-right corner radius (mm)"
        id="radiusTR" {...radiusTR.inputProps} type="text" inputMode="decimal" min="0" max="500" step="0.5" />{radiusTR.note && <span className="clamp-note" role="status">{radiusTR.note}</span>}</label><label><span className="corner-name">BR</span><input aria-label="Bottom-right corner radius (mm)" id="radiusBR" {...radiusBR.inputProps} type="text" inputMode="decimal"
          min="0" max="500" step="0.5" />{radiusBR.note && <span className="clamp-note" role="status">{radiusBR.note}</span>}</label><label><span className="corner-name">BL</span><input aria-label="Bottom-left corner radius (mm)" id="radiusBL" {...radiusBL.inputProps} type="text" inputMode="decimal" min="0" max="500"
            step="0.5" />{radiusBL.note && <span className="clamp-note" role="status">{radiusBL.note}</span>}</label></div></div></section>
 );
}
