import {useState, useSyncExternalStore} from 'react';
import {documentState, settingsActions} from '../documentState.js';
import {useDecimalNumber} from './useDecimalInput';
import {FABRIC_PROFILES} from '../engine.js';
import {rangeText} from '../fieldRanges.js';
import {FormNumber, FormRow, FormSelect} from './FormControls';
import {useHoopInProperties} from './HoopFields';

// The units of these two fields are shown under them, not in the label, so the label fits the inspector's label column.
const TRIM_RANGE = {min: 2, max: 30};
const COMP_RANGE = {min: 0, max: 2};
// The advanced stitch settings: the document's tie-in, jump trimming and pull compensation. Rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// The fabric choice, at the bottom of the inspector: it sets the document's density, underlay, pull compensation and stabilizer tip.
export function FabricSection() {
 const {doc} = useSyncExternalStore(documentState.subscribe, documentState.get);
 const settings = doc.settings ?? {};
 const stacked = useHoopInProperties();
 if (stacked) {
  // Phones and tablets: the fabric is one row of the Document form, with the same note as the desktop hint.
  return (
   <section className="fabric-section form-group" aria-labelledby="fabricHeading">
    <h4 id="fabricHeading" className="section-heading">Fabric</h4>
    <FormSelect id="fabric" label="Fabric" ariaLabel="Fabric" value={settings.fabric ?? 'woven'} onChange={v => settingsActions.set({fabric: v})}
     title="Sets the spacing, stitch length and pull compensation for the fabric, and names a stabilizer. Explicit settings still apply.">
     {Object.entries(FABRIC_PROFILES).map(([key, profile]) => <option key={key} value={key}>{formFabricName(key, profile.label)}</option>)}
    </FormSelect>
    <p className="form-caption">Sets density, pull compensation and the stabilizer tip for the design. Objects with their own values keep them.</p>
   </section>
  );
 }
 return (
  <section className="fabric-section" aria-labelledby="fabricHeading">
   <h4 id="fabricHeading" className="section-heading">Fabric</h4>
   <label className="block">
    <select
     id="fabric"
     aria-label="Fabric"
     value={settings.fabric ?? 'woven'}
     onChange={e => settingsActions.set({fabric: e.target.value})}
     title="Sets the spacing, stitch length and pull compensation for the fabric, and names a stabilizer. Explicit settings still apply."
    >
     {Object.entries(FABRIC_PROFILES).map(([key, profile]) => <option key={key} value={key}>{profile.label}</option>)}
    </select>
   </label>
   <p className="fabric-hint">Sets density, pull compensation and the stabilizer tip for the design. Objects with their own values keep them.</p>
  </section>
 );
}

// The advanced stitch settings: the document's tie-in, jump trimming and pull compensation. Rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// The panel is remounted when the selection changes (it sits in a different place in the inspector then), so its open state is kept here.
let documentSettingsOpen = false;
export function DocumentSettings() {
 const {doc} = useSyncExternalStore(documentState.subscribe, documentState.get);
 const [open, setOpen] = useState(documentSettingsOpen);
 const settings = doc.settings ?? {};
 const trim = useDecimalNumber(String(settings.trimMm ?? ''), text => settingsActions.set({trimMm: text === '' ? 5 : Number(text)}), {min: 2, max: 30}, {allowEmpty: true});
 const comp = useDecimalNumber(String(settings.compensation ?? ''), text => settingsActions.set({compensation: Number(text)}), {min: 0, max: 2});
 const stacked = useHoopInProperties();
 if (stacked) {
  // Phones and tablets: the advanced settings are form rows under the same summary. Each range is the note under its field.
  return (
   <details id="secDoc" className="doc-settings" open={open} onToggle={e => {documentSettingsOpen = e.currentTarget.open; setOpen(e.currentTarget.open);}}>
    <summary>Advanced stitch settings</summary>
    <div className="form-group">
     <FormRow label="Tie-in / tie-off" htmlFor="ties" control={<input id="ties" type="checkbox" className="icon-check" checked={Boolean(settings.ties)} onChange={e => settingsActions.set({ties: e.target.checked})} />} />
     <FormRow label="Trim long jumps" htmlFor="trims" control={<input id="trims" type="checkbox" className="icon-check" checked={Boolean(settings.trims)} onChange={e => settingsActions.set({trims: e.target.checked})} />} />
     <FormNumber id="trimMm" label="Trim jumps from" ariaLabel="Trim jumps from" stored={String(settings.trimMm ?? '')}
      commit={text => settingsActions.set({trimMm: text === '' ? 5 : Number(text)})} range={TRIM_RANGE} hint={rangeText(TRIM_RANGE, '')} options={{allowEmpty: true}}
      title="A jump at least this long is trimmed when Trim long jumps is on (2-30 mm, default 5)" />
     <FormNumber id="comp" label="Pull compensation" ariaLabel="Pull compensation" stored={String(settings.compensation ?? '')}
      commit={text => settingsActions.set({compensation: Number(text)})} range={COMP_RANGE} hint={rangeText(COMP_RANGE, '')} />
    </div>
   </details>
  );
 }
 return (
  <details id="secDoc" className="doc-settings" open={open} onToggle={e => {documentSettingsOpen = e.currentTarget.open; setOpen(e.currentTarget.open);}}><summary>Advanced stitch settings</summary><label>Tie-in /
    tie-off <input id="ties" type="checkbox" checked={Boolean(settings.ties)} onChange={e =>
    settingsActions.set({ties: e.target.checked})} /></label><label>Trim long jumps <input id="trims" type="checkbox" checked={Boolean(
    settings.trims)} onChange={e => settingsActions.set({trims: e.target.checked})} /></label><label>{"Trim jumps from"}<input id="trimMm" type="text" inputMode="decimal" min="2" max="30" step="0.5" placeholder="5"
      {...trim.inputProps} title="A jump at least this long is trimmed when Trim long jumps is on (2-30 mm, default 5)" /><span className="field-range">{rangeText(TRIM_RANGE)}</span>{trim.note && <span className="clamp-note" role="status">{trim.note}</span>}</label><label>{"Pull compensation"}<input id="comp" type="text" inputMode="decimal" min="0" max="2" step="0.05" {...comp.inputProps} /><span className="field-range">{rangeText(COMP_RANGE)}</span>{comp.note && <span className="clamp-note" role="status">{comp.note}</span>}</label></details>
 );
}

// The form names a fabric by one word, so the value fits the control column beside its label. The profile keeps its full
// name for the engine and the desktop; the caption under the row carries what the short name leaves out.
const FORM_FABRIC_NAMES: Record<string, string> = {woven: 'Woven', knit: 'Knit', towel: 'Towel', denim: 'Denim'};
function formFabricName(key: string, label: string): string {
 return FORM_FABRIC_NAMES[key] ?? label;
}
