import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {threadStockActions, threadStockState} from '../threadStockState.js';
import {FormButton, FormRow, FormSection, FormText} from './FormControls';
import {Fold} from './Fold';
import {useHoopInProperties} from './HoopFields';
// The thread plan panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function ThreadPlan() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const stock = useSyncExternalStore(threadStockState.subscribe, threadStockState.get);
 const stacked = useHoopInProperties();
 const format = stacked ? (
  <FormRow label="Worksheet format" htmlFor="worksheetFormat" control={<select id="worksheetFormat" className="form-field form-select" aria-label="Worksheet format" defaultValue="text"><option value="text">Text (.txt)</option><option value="svg">{"SVG (printable)"}</option></select>} />
 ) : (
  <select id="worksheetFormat" aria-label="Worksheet format"><option value="text">Text (.txt)</option><option value="svg">{"SVG (printable)"}</option></select>
 );
 if (stacked) {
  // Phones and tablets: the rows are form rows (drawn by threadControls), under one caption that says what a tap does. The
  // user's threads are a full-width field, and the worksheet's two commands are full-width buttons.
  return (
   <Fold id="secPlan" className="sec-fold" summary="Thread plan">
    <FormSection caption="Tap a thread to change it everywhere">
     <p id="planEmpty" className="sel-hint" hidden={rows.planEmpty}>Compile the design to see the thread colors in sewing order.</p>
     <div id="planList" className="plan-list"></div>
    </FormSection>
    <div className="form-group">
     <FormText id="threadStock" label="My threads" rows={1} placeholder={'#c0392b\n#2471a3'} value={stock.text}
      onChange={text => threadStockActions.commit(text)} />
     <p className="sel-hint">One hex color per line</p>
     <p id="threadStockInfo" className="sel-hint" role="status">{stock.info}</p>
     {format}
     <FormButton id="worksheetDownload">Download sewing worksheet</FormButton>
     <FormButton id="worksheetCopy" title="Copies the text worksheet to the clipboard">Copy worksheet</FormButton>
    </div>
   </Fold>
  );
 }
 return (
  <Fold id="secPlan" className="sec-fold" summary="Thread plan"><p id="planEmpty" className="sel-hint" hidden={rows.planEmpty}>Compile the design
    to see the thread colors in sewing order.</p><div id="planList" className="plan-list"></div><label className="stock-label">{"My threads (one hex color per line)"}<textarea id="threadStock" rows={3} placeholder={'#c0392b\n#2471a3'} value={stock.text} onChange={e =>
    threadStockActions.commit(
    e.target.value)} /></label><p id="threadStockInfo" className="sel-hint" role="status">{stock.info}</p><div className="btn-row">{format}<button type="button" id="worksheetDownload">Download sewing worksheet</button><button type="button" id="worksheetCopy"
      title="Copies the text worksheet to the clipboard">Copy worksheet</button></div></Fold>
 );
}
