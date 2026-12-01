import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {accordionRowsActions, accordionRowsState} from '../accordionRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {guideButtonState} from '../guideButtonState.js';
import {FormButton, FormNumberRow, FormSelect} from './FormControls';
import {useHoopInProperties} from './HoopFields';
// The accordion row spacing runs from 0.25 to 1.2 mm, the same range as row spacing (ROW_SPACING_RANGE in fieldRanges.ts).
const accordionRange = {min: 0.25, max: 1.2};
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function StitchAccordionRows() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const acc = useSyncExternalStore(accordionRowsState.subscribe, accordionRowsState.get);
 const guide = useSyncExternalStore(guideButtonState.subscribe, guideButtonState.get);
 const accordionStart = useDecimalNumber(acc.accordionStart, text => accordionRowsActions.commit('accordionStart', text), accordionRange, {allowEmpty: true});
 const accordionEnd = useDecimalNumber(acc.accordionEnd, text => accordionRowsActions.commit('accordionEnd', text), accordionRange, {allowEmpty: true});
 const crossSize = useDecimalNumber(acc.crossSize, text => accordionRowsActions.commit('crossSize', text), {min: 1, max: 8});
 const stacked = useHoopInProperties();
 if (stacked) {
  return (
<>
    <FormNumberRow id="accordionStart" rowId="accordionStartRow" hidden={rows.accordionStartRow} label="Accordion start" ariaLabel="Accordion start"
     field={accordionStart} placeholder="off" title="Row spacing at the top of the fill, changing linearly to the end spacing. Set both or neither." />
    <FormNumberRow id="accordionEnd" rowId="accordionEndRow" hidden={rows.accordionEndRow} label="Accordion end" ariaLabel="Accordion end"
     field={accordionEnd} placeholder="off" title="Row spacing at the bottom of the fill (rows pattern only)." />
    <FormSelect id="accordionEase" rowId="accordionEaseRow" hidden={rows.accordionEaseRow} label="Accordion curve" ariaLabel="Accordion curve"
     value={acc.accordionEase} onChange={v => accordionRowsActions.choose('accordionEase', v)}
     title="Linear changes the row spacing evenly; ease in and out is slowest at both ends; ease in is slowest at the top, ease out at the bottom">
     <option value="linear">Linear</option><option value="ease">Ease in and out</option><option value="easeIn">Ease in</option><option value="easeOut">Ease out</option>
    </FormSelect>
    <div id="guideRow" hidden={rows.guideRow}>
     <FormButton id="guideDraw" className={guide.armed ? 'armed' : undefined} title="Click points on the canvas for the line the rows follow, then press this button again">{guide.label}</FormButton>
     <FormButton id="guideClear" disabled={guide.clearDisabled} title="Remove the guide line">Clear guide</FormButton>
    </div>
    <FormNumberRow id="crossSize" rowId="crossRow" hidden={rows.crossRow} label="Cross size" ariaLabel="Cross size" field={crossSize} />
   </>
  );
 }
 return (
  <><label id="accordionStartRow" hidden={rows.accordionStartRow}>{"Accordion start (mm)"}<input id="accordionStart" {...accordionStart.inputProps} type="text" inputMode="decimal" min="0.25" max="1.2" step="0.05" placeholder="off"
      title="Row spacing at the top of the fill, changing linearly to the end spacing. Set both or neither." />{accordionStart.note && <span className="clamp-note" role="status">{accordionStart.note}</span>}</label><label id="accordionEndRow"
        hidden={rows.accordionEndRow}>{"Accordion end (mm)"}<input id="accordionEnd" {...accordionEnd.inputProps} type="text" inputMode="decimal" min="0.25" max="1.2" step="0.05" placeholder="off"
      title="Row spacing at the bottom of the fill (rows pattern only)." />{accordionEnd.note && <span className="clamp-note" role="status">{accordionEnd.note}</span>}</label><label id="accordionEaseRow" className="block" hidden={rows.accordionEaseRow}>Accordion
        curve<select id="accordionEase" value={acc.accordionEase} onChange={e =>
    accordionRowsActions.choose('accordionEase',
    e.target.value)}
      title={"Linear changes the row spacing evenly; ease in and out is slowest at both ends; ease in is slowest at the top, ease out at the " +
        "bottom"}><option value="linear">Linear</option><option value="ease">Ease in and out</option><option value="easeIn">Ease in</option><option
          value="easeOut">Ease out</option></select></label><div id="guideRow" className="btn-row" hidden={rows.guideRow}><button type="button"
            id="guideDraw" className={guide.armed ?
    'armed' : undefined} title="Click points on the canvas for the line the rows follow, then press this button again">{guide.label}</button><button
      type="button" id="guideClear" title="Remove the guide line" disabled={guide.clearDisabled}>Clear guide</button></div><label id="crossRow"
        hidden={rows.crossRow}>{"Cross size (mm)"}<input id="crossSize" {...crossSize.inputProps} type="text" inputMode="decimal" min="1" max="8" step="0.5" />{crossSize.note && <span className="clamp-note" role="status">{crossSize.note}</span>}</label></>
 );
}
