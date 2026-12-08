import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {FormButton, FormRow, FormSection} from './FormControls';
import {Fold} from './Fold';
// The thread plan panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function ThreadPlan() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 // The rows are form rows (drawn by threadControls), under one caption that says what a tap does. The worksheet's
 // format and its two commands follow them.
 return (
  <Fold id="secPlan" className="sec-fold" summary="Thread plan">
   <FormSection caption="Tap a thread to change it everywhere">
    <p id="planEmpty" className="sel-hint" hidden={rows.planEmpty}>Compile the design to see the thread colors in sewing order.</p>
    <div id="planList" className="plan-list"></div>
   </FormSection>
   <div className="form-group">
    <FormRow label="Worksheet format" htmlFor="worksheetFormat" control={<select id="worksheetFormat" className="form-field form-select" aria-label="Worksheet format" defaultValue="text"><option value="text">Text (.txt)</option><option value="svg">{"SVG (printable)"}</option></select>} />
    <FormButton id="worksheetDownload">Download sewing worksheet</FormButton>
    <FormButton id="worksheetCopy" title="Copies the text worksheet to the clipboard">Copy worksheet</FormButton>
   </div>
  </Fold>
 );
}
