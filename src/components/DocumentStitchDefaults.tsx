import {useSyncExternalStore} from 'react';
import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {fillValuesActions, fillValuesState} from '../fillValuesState.js';
import {runRowsActions, runRowsState} from '../runRowsState.js';
import {underlayActions, underlayState} from '../underlayState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {t} from '../i18n.js';
import {useDecimalNumber} from './useDecimalInput';
import {FormRow, FormSection, FormSelect} from './FormControls';
import {ANGLE_RANGE, ROW_SPACING_RANGE, STITCH_LENGTH_RANGE, rangeText} from '../fieldRanges.js';

// The default stitch settings in the Document section on phones and tablets, shown when nothing is selected. It is a form of its
// own, with the same state and ids as the object rows it replaces there; the object rows keep their markup for object Properties.
// Units sit in the section's one unit caption rather than in each label, and each range is shown without its unit for the same reason.
export function DocumentStitchDefaults() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const fill = useSyncExternalStore(fillValuesState.subscribe, fillValuesState.get);
 const run = useSyncExternalStore(runRowsState.subscribe, runRowsState.get);
 const underlay = useSyncExternalStore(underlayState.subscribe, underlayState.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 const spacing = useDecimalNumber(fill.spacing, text => fillValuesActions.commit('spacing', text), ROW_SPACING_RANGE);
 const angle = useDecimalNumber(fill.angle, text => fillValuesActions.commit('angle', text), ANGLE_RANGE, {unit: '°'});
 const stitchLength = useDecimalNumber(panel.stitchLength, text => stitchPanelActions.commitValue('stitchLength', text), STITCH_LENGTH_RANGE);
 return (
  <div className="form-group stitch-defaults-form">
   <h4 id="stitchTitle" className="section-heading">{t('Default stitches')}</h4>
   <FormSection caption={t('For objects without their own value')}>
   {layout.spacingHidden ? null : (
    <FormRow label={t(layout.spacingLabel)} htmlFor="spacing"
     note={<>
      <span className="field-range">{rangeText(ROW_SPACING_RANGE, '')}</span>
      {spacing.note && <span className="clamp-note" role="status">{spacing.note}</span>}
      {fill.spacingNote && <small className="field-note" id="spacingNote">{fill.spacingNote}</small>}
     </>}
     control={<input id="spacing" type="text" inputMode="decimal" className="form-field" aria-label={t(layout.spacingLabel)} {...spacing.inputProps} />} />
   )}
   {layout.angleHidden ? null : (
    <FormRow label="Angle" htmlFor="angle"
     note={<>
      <span className="field-range">°</span>
      {layout.angleDisabled && layout.angleNote && <small className="field-note" id="angleNote">{layout.angleNote}</small>}
      {angle.note && <span className="clamp-note" role="status">{angle.note}</span>}
     </>}
     control={<input id="angle" type="text" inputMode="decimal" className="form-field" aria-label="Angle" disabled={layout.angleDisabled} {...angle.inputProps} />} />
   )}
   {rows.stitchLenRow ? null : (
    <FormStitchLength id="stitchLength" label="Stitch length" value={stitchLength} />
   )}
   {rows.staggerRow ? null : (
    <FormSelect id="stagger" label="Needle stagger" ariaLabel="Needle stagger" value={run.stagger}
     onChange={v => runRowsActions.choose('stagger', v)}>
     <option value="1">Off</option><option value="2">2 phases</option><option value="4">4 phases</option><option value="8">8 phases</option>
    </FormSelect>
   )}
   {rows.underlayRow ? null : (
    <FormSelect id="underlayType" label="Default underlay" ariaLabel="Default underlay" value={underlay.value}
     onChange={v => underlayActions.choose(v)}
     title="Underlay: a first layer of stitches under the top stitches that holds the fabric flat. Automatic by default.">
     {underlay.types.map(o => <option key={o.value} value={o.value} title={o.hint}>{formUnderlayName(o.label)}</option>)}
    </FormSelect>
   )}
   </FormSection>
  </div>
 );
}

// The form shows an underlay by its name. Names such as "Tatami (90°)" drop the angle, which the hint carries, so the section shows the degree sign once.
function formUnderlayName(label: string): string {
 // The laydown's full name is too long for the form's control column, so the field shows its short name; the title keeps the rest.
 if (label === 'Laydown (wide rows)') return t('Wide rows');
 return label.replace(/\s*\(\d+°\)/, '');
}

// The stitch length field: its range is the note under the field, as the other rows show it.
function FormStitchLength({id, label, value}: {id: string; label: string; value: ReturnType<typeof useDecimalNumber>}) {
 return (
  <FormRow label={label} htmlFor={id}
   note={<>
    <span className="field-range">{rangeText(STITCH_LENGTH_RANGE, '')}</span>
    {value.note && <span className="clamp-note" role="status">{value.note}</span>}
   </>}
   control={<input id={id} type="text" inputMode="decimal" className="form-field" aria-label={label} {...value.inputProps} />} />
 );
}
