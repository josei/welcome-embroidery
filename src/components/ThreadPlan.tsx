import {stitchRowsState} from '../stitchRowsState.js';
import {useState, useSyncExternalStore} from 'react';
import {FormButton, FormGroup, FormSection, FormSelect} from './FormControls';
import {Fold} from './Fold';
import {t} from '../i18n.js';
// The thread plan panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function ThreadPlan() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const [worksheetFormat, setWorksheetFormat] = useState('text');
 // The rows are form rows (drawn by threadControls), under one caption that says what a tap does. The worksheet's
 // format and its two commands follow them.
 return (
  <Fold id="secPlan" className="sec-fold" summary="Thread plan">
   <FormSection>
    <FormGroup title="Change everywhere" hidden={!rows.planEmpty}>
    <div id="planList" className="plan-list" title={t('Tap a thread to change it everywhere')}></div>
    </FormGroup>
    <p id="planEmpty" className="sel-hint" hidden={rows.planEmpty} title={t('Compile the design to see the thread colors in sewing order.')}>Compile first</p>
   </FormSection>
   <div className="form-group">
    <FormSelect id="worksheetFormat" label="Worksheet format" ariaLabel="Worksheet format" value={worksheetFormat} onChange={setWorksheetFormat}><option value="text">Text (.txt)</option><option value="svg">{"SVG (printable)"}</option></FormSelect>
    <FormButton id="worksheetDownload">Download sewing worksheet</FormButton>
    <FormButton id="worksheetCopy" title="Copies the text worksheet to the clipboard">Copy worksheet</FormButton>
   </div>
  </Fold>
 );
}
