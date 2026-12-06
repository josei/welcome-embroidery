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
import {useStackedLayout} from './stackedLayout';
import {ANGLE_RANGE, ROW_SPACING_RANGE, SATIN_WIDTH_RANGE, rangeText} from '../fieldRanges.js';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// On phones and tablets (stacked) the settings are form rows: switches for the on/off settings, number fields for the values.
// The range slider beside the spacing field is drawn on the desktop only; the phone and tablet field is the control there.
export function StitchFillRows() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const stacked = useStackedLayout();
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const raised = useSyncExternalStore(raisedRowsState.subscribe, raisedRowsState.get);
 const fillValues = useSyncExternalStore(fillValuesState.subscribe, fillValuesState.get);
 const spacing = useDecimalNumber(fillValues.spacing, text => fillValuesActions.commit('spacing', text), ROW_SPACING_RANGE);
 const angle = useDecimalNumber(fillValues.angle, text => fillValuesActions.commit('angle', text), ANGLE_RANGE, {unit: '°'});
 const raisedSpacing = useDecimalNumber(raised.raisedSpacing, text => raisedRowsActions.commit('raisedSpacing', text), {min: 1, max: 4}, {allowEmpty: true});
 const raisedAngle = useDecimalNumber(raised.raisedAngle, text => raisedRowsActions.commit('raisedAngle', text), {min: -180, max: 180}, {allowEmpty: true, unit: '°'});
 const satin = useSyncExternalStore(satinEndRowsState.subscribe, satinEndRowsState.get);
 const satinWidthEnd = useDecimalNumber(satin.satinWidthEnd, text => satinEndRowsActions.commit('satinWidthEnd', text), SATIN_WIDTH_RANGE, {allowEmpty: true});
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
    title={[rangeText(ROW_SPACING_RANGE), fillValues.spacingNote].filter(Boolean).join('. ')}
    slider={stacked ? undefined : <SliderField id="spacingSlider" label={layout.spacingLabel} min={0.25} max={1.2} step={0.05} value={fillValues.spacing}
     onCommit={text => fillValuesActions.commit('spacing', text)} swatch />} />
   <FormNumberRow id="angle" hidden={layout.angleHidden} label="Angle" ariaLabel="Angle" field={angle} disabled={layout.angleDisabled}
    note={layout.angleDisabled && layout.angleNote && !layout.angleHidden ? <small className="field-note" id="angleNote">{layout.angleNote}</small> : undefined} />
  </>
 );
}
