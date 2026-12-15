import {useSyncExternalStore} from 'react';
import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {fillValuesActions, fillValuesState} from '../fillValuesState.js';
import {runRowsActions, runRowsState} from '../runRowsState.js';
import {underlayActions, underlayState} from '../underlayState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {t} from '../i18n.js';
import {useDecimalNumber} from './useDecimalInput';
import {FormNumberRow, FormSection, FormSelect} from './FormControls';
import {ANGLE_RANGE, ROW_SPACING_RANGE, STITCH_LENGTH_RANGE, rangeText} from '../fieldRanges.js';

// The default stitch settings in the Document section on phones and tablets, shown when nothing is selected. It is a form of its
// own, with the same state and ids as the object rows it replaces there; the object rows keep their markup for object Properties.
// Units sit in the Document heading or as a suffix in the field, and each range is in the field's title.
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
 const spacingRange = rangeText(ROW_SPACING_RANGE, '');
 return (
  <div className="form-group stitch-defaults-form">
   <h4 id="stitchTitle" className="section-heading" title={t('For objects without their own value')}>{t('Default stitches')}</h4>
   <FormSection>
   {layout.spacingHidden ? null : (
    <FormNumberRow id="spacing" label={t(layout.spacingLabel)} ariaLabel={t(layout.spacingLabel)} field={spacing}
     title={[spacingRange, fill.spacingNote].filter(Boolean).join('. ')} />
   )}
   {layout.angleHidden ? null : (
    <FormNumberRow id="angle" label="Angle" ariaLabel="Angle" field={angle} suffix="°" disabled={layout.angleDisabled}
     title={[layout.angleDisabled && layout.angleNote, rangeText(ANGLE_RANGE, '')].filter(Boolean).join('. ')} />
   )}
   {rows.stitchLenRow ? null : (
    <FormNumberRow id="stitchLength" label="Stitch length" ariaLabel="Stitch length" field={stitchLength} title={rangeText(STITCH_LENGTH_RANGE, '')} />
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
