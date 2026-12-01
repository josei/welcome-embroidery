import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {satinEndRowsActions, satinEndRowsState} from '../satinEndRowsState.js';
import {useSyncExternalStore} from 'react';
import {raisedRowsActions, raisedRowsState} from '../raisedRowsState.js';
import {fillValuesActions, fillValuesState} from '../fillValuesState.js';
import {useDecimalNumber} from './useDecimalInput';
import {SliderField} from './SliderField';
import {PressToggle} from './PressToggle';
import {FormNumberRow, FormToggle} from './FormControls';
import {useHoopInProperties} from './HoopFields';
import {ANGLE_RANGE, ROW_SPACING_RANGE, SATIN_WIDTH_RANGE, rangeText} from '../fieldRanges.js';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// On phones and tablets (stacked) the settings are form rows: switches for the on/off settings, number fields for the values,
// and no range slider beside the spacing field, which is the control there. The units sit in the section heading.
export function StitchFillRows() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const raised = useSyncExternalStore(raisedRowsState.subscribe, raisedRowsState.get);
 const fillValues = useSyncExternalStore(fillValuesState.subscribe, fillValuesState.get);
 const spacing = useDecimalNumber(fillValues.spacing, text => fillValuesActions.commit('spacing', text), ROW_SPACING_RANGE);
 const angle = useDecimalNumber(fillValues.angle, text => fillValuesActions.commit('angle', text), ANGLE_RANGE, {unit: '°'});
 const raisedSpacing = useDecimalNumber(raised.raisedSpacing, text => raisedRowsActions.commit('raisedSpacing', text), {min: 1, max: 4}, {allowEmpty: true});
 const raisedAngle = useDecimalNumber(raised.raisedAngle, text => raisedRowsActions.commit('raisedAngle', text), {min: -180, max: 180}, {allowEmpty: true, unit: '°'});
 const satin = useSyncExternalStore(satinEndRowsState.subscribe, satinEndRowsState.get);
 const satinWidthEnd = useDecimalNumber(satin.satinWidthEnd, text => satinEndRowsActions.commit('satinWidthEnd', text), SATIN_WIDTH_RANGE, {allowEmpty: true});
 const stacked = useHoopInProperties();
 if (stacked) {
  return (
   <>
    <FormToggle id="satinButtonhole" rowId="satinButtonholeRow" hidden={rows.satinButtonholeRow} label="Buttonhole" checked={raised.satinButtonhole}
     onChange={v => raisedRowsActions.choose('satinButtonhole', v)} title="Buttonhole: a satin column with a bar tack across each end" />
    <FormToggle id="edgeClose" rowId="edgeCloseRow" hidden={rows.edgeCloseRow} label="Close edges" checked={raised.edgeClose}
     onChange={v => raisedRowsActions.choose('edgeClose', v)}
     title="Edge closing: a short back-stitch at each place a run or satin is cut by a clipping mask" />
    <FormToggle id="fillRaised" rowId="fillRaisedRow" hidden={rows.fillRaisedRow} label="Raised fill" checked={raised.fillRaised}
     onChange={v => raisedRowsActions.choose('fillRaised', v)}
     title="Raised fill: adds a second tatami underlay so the fill stands up" />
    <FormNumberRow id="raisedSpacing" rowId="raisedSpacingRow" hidden={rows.raisedSpacingRow} label="Raised spacing" ariaLabel="Raised spacing"
     field={raisedSpacing} placeholder="2" title="Row spacing of the raised underlay (1-4 mm); empty uses 2 mm" />
    <FormNumberRow id="raisedAngle" rowId="raisedAngleRow" hidden={rows.raisedAngleRow} label="Raised turn" ariaLabel="Raised turn"
     field={raisedAngle} placeholder="90" title="Angle of the raised underlay from the fill angle; 90 is across the fill, the default" />
    <FormToggle id="satinRaised" rowId="satinRaisedRow" hidden={rows.satinRaisedRow} label="Raised satin" checked={raised.satinRaised}
     onChange={v => raisedRowsActions.choose('satinRaised', v)}
     title="Raised satin: adds a center run and a zigzag underlay under the satin so the column stands up" />
    <FormNumberRow id="satinWidthEnd" rowId="satinEndRow" hidden={rows.satinEndRow} label="End width" ariaLabel="End width"
     field={satinWidthEnd} placeholder="same" title="Leave empty for a constant width; a different value tapers the column from the start width to this one" />
    <FormNumberRow id="spacing" hidden={layout.spacingHidden} label={layout.spacingLabel} ariaLabel={layout.spacingLabel} field={spacing}
     title={[rangeText(ROW_SPACING_RANGE), fillValues.spacingNote].filter(Boolean).join('. ')} />
    <FormNumberRow id="angle" hidden={layout.angleHidden} label="Angle" ariaLabel="Angle" field={angle} disabled={layout.angleDisabled}
     note={layout.angleDisabled && layout.angleNote && !layout.angleHidden ? <small className="field-note" id="angleNote">{layout.angleNote}</small> : undefined} />
   </>
  );
 }
 return (
  <><label id="satinButtonholeRow" hidden={rows.satinButtonholeRow}>{"Buttonhole (bar tacks at both ends)"}<input id="satinButtonhole" type="checkbox" className="icon-check" checked={raised.satinButtonhole} onChange={e =>
    raisedRowsActions.choose('satinButtonhole',
    e.target.checked)} title="Buttonhole: a satin column with a bar tack across each end" /></label><label id="edgeCloseRow"
      hidden={rows.edgeCloseRow}>{"Close edges at the mask (back-stitch at cut ends)"}<input id="edgeClose" type="checkbox" className="icon-check" checked={raised.edgeClose} onChange={e =>
    raisedRowsActions.choose('edgeClose',
    e.target.checked)} title="Edge closing: a short back-stitch at each place a run or satin is cut by a clipping mask" /></label><PressToggle
      id="fillRaised" label="Raised fill (extra tatami underlay)" hidden={rows.fillRaisedRow} pressed={raised.fillRaised}
      title="Raised fill: adds a second tatami underlay so the fill stands up" onToggle={next => raisedRowsActions.choose('fillRaised', next)} /><label id="raisedSpacingRow"
      hidden={rows.raisedSpacingRow}>{"Raised spacing (mm)"}<input id="raisedSpacing" {...raisedSpacing.inputProps} type="text" inputMode="decimal" min="1" max="4" step="0.5" placeholder="2"
      title="Row spacing of the raised underlay (1-4 mm); empty uses 2 mm" />{raisedSpacing.note && <span className="clamp-note" role="status">{raisedSpacing.note}</span>}</label><label id="raisedAngleRow" hidden={rows.raisedAngleRow}>{"Raised underlay turn (° from the fill)"}<input id="raisedAngle" {...raisedAngle.inputProps} type="text" inputMode="decimal" min="-180" max="180" step="5" placeholder="90"
      title="Angle of the raised underlay from the fill angle; 90 is across the fill, the default" />{raisedAngle.note && <span className="clamp-note" role="status">{raisedAngle.note}</span>}</label><label id="satinRaisedRow"
        hidden={rows.satinRaisedRow}>{"Raised satin (thick underlay)"}<input id="satinRaised" type="checkbox" className="icon-check" checked={raised.satinRaised} onChange={e =>
    raisedRowsActions.choose('satinRaised',
    e.target.checked)} title="Raised satin: adds a center run and a zigzag underlay under the satin so the column stands up" /></label><label
      id="satinEndRow" hidden={rows.satinEndRow}>{"End width (mm)"}<input id="satinWidthEnd" {...satinWidthEnd.inputProps} type="text" inputMode="decimal" min="0.5" max="12" step="0.5" placeholder="same"
      title="Leave empty for a constant width; a different value tapers the column from the start width to this one" />{satinWidthEnd.note && <span className="clamp-note" role="status">{satinWidthEnd.note}</span>}</label><div
        className="slider-field" hidden={layout.spacingHidden}>
    <label>{layout.spacingLabel}<input id="spacing" {...spacing.inputProps} type="text" inputMode="decimal" min="0.25" max="1.2" step="0.05" /><span className="field-range">{rangeText(ROW_SPACING_RANGE)}</span>{spacing.note && <span className="clamp-note" role="status">{spacing.note}</span>}</label>
    {fillValues.spacingNote && <small className="field-note" id="spacingNote">{fillValues.spacingNote}</small>}
    <SliderField
     id="spacingSlider"
     label={layout.spacingLabel}
     min={0.25}
     max={1.2}
     step={0.05}
     value={fillValues.spacing}
     onCommit={text => fillValuesActions.commit('spacing', text)}
     swatch
    />
   </div><label hidden={layout.angleHidden}>Angle (°)<input id="angle" {...angle.inputProps} type="text" inputMode="decimal" min="0" max="180" disabled={layout.angleDisabled} />{angle.note && <span className="clamp-note" role="status">{angle.note}</span>}</label>{layout.angleDisabled && layout.angleNote && !layout.angleHidden && <small className="field-note" id="angleNote">{layout.angleNote}</small>}</>
 );
}
