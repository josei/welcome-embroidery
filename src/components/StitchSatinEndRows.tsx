import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {satinEndRowsActions, satinEndRowsState} from '../satinEndRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {runRowsActions, runRowsState} from '../runRowsState.js';
import {ThreadSelect} from './ThreadSelect';
import {BORDER_WIDTH_RANGE, rangeText} from '../fieldRanges.js';
import {FormNumberRow, FormRow} from './FormControls';
import {useHoopInProperties} from './HoopFields';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
export function StitchSatinEndRows() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const satin = useSyncExternalStore(satinEndRowsState.subscribe, satinEndRowsState.get);
 const run = useSyncExternalStore(runRowsState.subscribe, runRowsState.get);
 const borderWidth = useDecimalNumber(run.borderWidth, text => runRowsActions.commit('borderWidth', text), BORDER_WIDTH_RANGE);
 const endInsetStart = useDecimalNumber(satin.endInsetStart, text => satinEndRowsActions.commit('endInsetStart', text), {min: 0, max: 2}, {allowEmpty: true});
 const endInsetEnd = useDecimalNumber(satin.endInsetEnd, text => satinEndRowsActions.commit('endInsetEnd', text), {min: 0, max: 2}, {allowEmpty: true});
 const pullRight = useDecimalNumber(satin.pullRight, text => satinEndRowsActions.commit('pullRight', text), {min: 0, max: 2}, {allowEmpty: true});
 const pullLeft = useDecimalNumber(satin.pullLeft, text => satinEndRowsActions.commit('pullLeft', text), {min: 0, max: 2}, {allowEmpty: true});
 const stacked = useHoopInProperties();
 if (stacked) {
  return (
<>
    <FormNumberRow id="endInsetStart" rowId="endInsetStartRow" hidden={rows.endInsetStartRow} label="Start inset" ariaLabel="Start inset" field={endInsetStart}
     placeholder="0" title="Moves the first needle of the satin column inward, so the start stitch is shorter" />
    <FormNumberRow id="endInsetEnd" rowId="endInsetEndRow" hidden={rows.endInsetEndRow} label="End inset" ariaLabel="End inset" field={endInsetEnd}
     placeholder="0" title="Moves the last needle of the satin column inward, so the end stitch is shorter" />
    <FormNumberRow id="pullRight" rowId="pullRightRow" hidden={rows.pullRightRow} label="Pull right" ariaLabel="Pull right" field={pullRight}
     placeholder="pull compensation" title="Pulls the right-hand satin rail (as seen walking along the path) out by this much; leave empty to use the pull compensation" />
    <FormNumberRow id="pullLeft" rowId="pullLeftRow" hidden={rows.pullLeftRow} label="Pull left" ariaLabel="Pull left" field={pullLeft}
     placeholder="pull compensation" title="Pulls the left-hand satin rail (as seen walking along the path) out by this much; leave empty to use the pull compensation" />
    <FormNumberRow id="borderWidth" rowId="borderWidthRow" hidden={rows.borderWidthRow} label="Border width" ariaLabel="Border width" field={borderWidth}
     title={`0 sews a plain running outline; more makes a satin border of that width. ${rangeText(BORDER_WIDTH_RANGE)}`} />
    <FormRow hidden={layout.borderThreadHidden} label="Border thread" control={<ThreadSelect id="borderThread" label="Border thread" value={run.borderThread}
     disabled={run.borderThreadDisabled} onPick={hex => runRowsActions.choose('borderThread', hex)} />} />
   </>
  );
 }
 return (
  <><label id="endInsetStartRow" hidden={rows.endInsetStartRow}>{"Satin end inset: start (mm)"}<input id="endInsetStart" {...endInsetStart.inputProps} type="text" inputMode="decimal" min="0" max="2" step="0.1" placeholder="0"
      title="Moves the first needle of the satin column inward, so the start stitch is shorter" />{endInsetStart.note && <span className="clamp-note" role="status">{endInsetStart.note}</span>}</label><label id="endInsetEndRow"
        hidden={rows.endInsetEndRow}>{"Satin end inset: end (mm)"}<input id="endInsetEnd" {...endInsetEnd.inputProps} type="text" inputMode="decimal" min="0" max="2" step="0.1" placeholder="0"
      title="Moves the last needle of the satin column inward, so the end stitch is shorter" />{endInsetEnd.note && <span className="clamp-note" role="status">{endInsetEnd.note}</span>}</label><label id="pullRightRow"
        hidden={rows.pullRightRow}>{"Satin pull on the right (mm)"}<input id="pullRight" {...pullRight.inputProps} type="text" inputMode="decimal" min="0" max="2" step="0.05" placeholder="pull compensation"
      title={"Pulls the right-hand satin rail (as seen walking along the path) out by this much; leave empty to use the pull " +
        "compensation"} />{pullRight.note && <span className="clamp-note" role="status">{pullRight.note}</span>}</label><label id="pullLeftRow" hidden={rows.pullLeftRow}>{"Satin pull on the left (mm)"}<input id="pullLeft" {...pullLeft.inputProps} type="text" inputMode="decimal" min="0" max="2" step="0.05" placeholder="pull compensation"
      title={"Pulls the left-hand satin rail (as seen walking along the path) out by this much; leave empty to use the pull " +
        "compensation"} />{pullLeft.note && <span className="clamp-note" role="status">{pullLeft.note}</span>}</label><label id="borderWidthRow" hidden={rows.borderWidthRow}>{"Border width (mm)"}<input id="borderWidth" {...borderWidth.inputProps} type="text" inputMode="decimal" min="0" max="12" step="0.5"
      title="0 sews a plain running outline; more makes a satin border of that width" /><span className="field-range">{rangeText(BORDER_WIDTH_RANGE)}</span>{borderWidth.note && <span className="clamp-note" role="status">{borderWidth.note}</span>}</label><label hidden={layout.borderThreadHidden}>Border
        thread<ThreadSelect id="borderThread" label="Border thread" value={run.borderThread} disabled={run.borderThreadDisabled} onPick={hex =>
    runRowsActions.choose('borderThread', hex)} /></label></>
 );
}
