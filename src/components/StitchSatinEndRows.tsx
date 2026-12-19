import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {satinEndRowsActions, satinEndRowsState} from '../satinEndRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {runRowsActions, runRowsState} from '../runRowsState.js';
import {ThreadSelect} from './ThreadSelect';
import {t} from '../i18n.js';
import {BORDER_WIDTH_RANGE, rangeText} from '../fieldRanges.js';
import {FormNumberRow, FormRow, numberPlaceholder} from './FormControls';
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
 return (
<>
   <FormNumberRow id="endInsetStart" rowId="endInsetStartRow" hidden={rows.endInsetStartRow} label="Start inset" ariaLabel="Start inset" field={endInsetStart}
    placeholder={numberPlaceholder('0')} title="Moves the first needle of the satin column inward, so the start stitch is shorter" />
   <FormNumberRow id="endInsetEnd" rowId="endInsetEndRow" hidden={rows.endInsetEndRow} label="End inset" ariaLabel="End inset" field={endInsetEnd}
    placeholder={numberPlaceholder('0')} title="Moves the last needle of the satin column inward, so the end stitch is shorter" />
   <FormNumberRow id="pullRight" rowId="pullRightRow" hidden={rows.pullRightRow} label="Pull right" ariaLabel="Pull right" field={pullRight}
    placeholder="—" title="Pulls the right-hand satin rail (as seen walking along the path) out by this much; leave empty to use the pull compensation" />
   <FormNumberRow id="pullLeft" rowId="pullLeftRow" hidden={rows.pullLeftRow} label="Pull left" ariaLabel="Pull left" field={pullLeft}
    placeholder="—" title="Pulls the left-hand satin rail (as seen walking along the path) out by this much; leave empty to use the pull compensation" />
   <FormNumberRow id="borderWidth" rowId="borderWidthRow" hidden={rows.borderWidthRow} label="Border width" ariaLabel="Border width" field={borderWidth}
    title={`${t('0 sews a plain running outline; more makes a satin border of that width.')} ${rangeText(BORDER_WIDTH_RANGE)}`} />
   <FormRow hidden={layout.borderThreadHidden} label="Border thread" control={<ThreadSelect id="borderThread" label="Border thread" value={run.borderThread}
    disabled={run.borderThreadDisabled} onPick={hex => runRowsActions.choose('borderThread', hex)} />} />
  </>
 );
}
