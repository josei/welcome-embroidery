import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {pinActions, pinClearActions, pinSetState, pinState} from '../pinState.js';
import {pathRowsActions, pathRowsState} from '../pathRowsState.js';
import {selectClipMask} from '../selectionCommands.js';
import {photoRowsActions, photoRowsState} from '../photoRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {ThreadSelect} from './ThreadSelect';
import {stitchPanelActions} from '../stitchPanelState.js';
import {FormAction, FormButton, FormNumberRow, FormRow, FormToggle} from './FormControls';
import {t} from '../i18n.js';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
function pinClass(pin: string | null, key: string) {
 return pin === key ? 'armed' : undefined;
}

export function StitchPathRows() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const pin = useSyncExternalStore(pinState.subscribe, pinState.get);
 const pinSet = useSyncExternalStore(pinSetState.subscribe, pinSetState.get);
 const path = useSyncExternalStore(pathRowsState.subscribe, pathRowsState.get);
 const photo = useSyncExternalStore(photoRowsState.subscribe, photoRowsState.get);
 const photoSpacing = useDecimalNumber(photo.spacing, text => photoRowsActions.commit('spacing', text), {min: 0.3, max: 2});
 const photoContrast = useDecimalNumber(photo.contrast, text => photoRowsActions.commit('contrast', text), {min: 0.4, max: 3});
 return (
<>
   <div id="pathProps" hidden={rows.pathProps}>
    <FormToggle id="pathClosed" label="Closed shape" checked={path.closed} disabled={path.disabled} onChange={v => pathRowsActions.choose('closed', v)}
     title="Closed shape: joins the last point to the first, so the path can be filled" />
    <FormToggle id="pathSmooth" label="Smooth curve" checked={path.smooth} disabled={path.disabled} onChange={v => pathRowsActions.choose('smooth', v)}
     title="Smooth curve: rounds the corners of the path" />
   </div>
   <FormButton id="selectMask" rowId="maskRow" hidden={rows.maskRow} onClick={() => selectClipMask()}
    title="Select the shape that clips this object so it can be moved or edited">Select mask</FormButton>
   <div id="photoBox" hidden={rows.photoBox}>
    <FormNumberRow id="photoSpacing" label="Photo row spacing" ariaLabel="Photo row spacing" field={photoSpacing} />
    <FormNumberRow id="photoContrast" label="Photo contrast" ariaLabel="Photo contrast" field={photoContrast} />
    <FormToggle id="photoInvert" label="Invert picture" checked={photo.invert} onChange={v => photoRowsActions.choose('invert', v)} />
    <FormRow label="Second thread" control={<ThreadSelect id="photoThread2" label="Second thread" value={photo.thread2} onPick={hex => photoRowsActions.pickThread('thread2', hex)} />} />
    <FormRow id="photoThread3Row" hidden={rows.photoThread3Row} label="Third thread" control={<ThreadSelect id="photoThread3" label="Third thread" value={photo.thread3} onPick={hex => photoRowsActions.pickThread('thread3', hex)} />} />
    <FormRow id="photoThread4Row" hidden={rows.photoThread4Row} label="Fourth thread" control={<ThreadSelect id="photoThread4" label="Fourth thread" value={photo.thread4} onPick={hex => photoRowsActions.pickThread('thread4', hex)} />} />
   </div>
   {/* The start and end points are an equal pair, filling the row: a pair cannot share the label's half of a phone row in Spanish. */}
   <FormRow id="pinRow" hidden={rows.pinRow} label="" control={<div className="form-action-pair" role="group" aria-label={t('Start and end')}>
    <FormAction id="pinStart" name={t('Start point')} glyph="i-pin-start" label={t('Start')} pressed={pin === 'startAt'} set={pinSet.start}
     onClick={() => pinActions.press('startAt')} />
    <FormAction id="pinEnd" name={t('End point')} glyph="i-pin-end" label={t('Finish')} pressed={pin === 'endAt'} set={pinSet.end}
     onClick={() => pinActions.press('endAt')} />
   </div>} />
   <FormButton id="pinClear" rowId="pinClearRow" hidden={rows.pinRow} title={t('Clear')} disabled={!(pinSet.start || pinSet.end || pinSet.center)}
    onClick={() => pinClearActions.clear()}>{t('Clear')}</FormButton>
   <FormRow id="pinCenterRow" hidden={rows.pinRow || rows.pinCenter} label={t('Ripple center')} control={<div className="form-action-group">
    <FormAction id="pinCenter" name={t('Click the canvas to choose the point the ripple shrinks towards')} glyph="i-pin-center" label={t('Pick')}
     pressed={pin === 'rippleCenter'} set={pinSet.center} onClick={() => pinActions.press('rippleCenter')} />
   </div>} />
   <FormRow id="fillReset" hidden={rows.fillReset} label="Own fill settings" control={<button id="fillResetBtn" type="button" className="form-field form-button" onClick={() => stitchPanelActions.resetFill()}>Use defaults</button>} />
  </>
 );
}
