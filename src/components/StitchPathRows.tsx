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
import {useHoopInProperties} from './HoopFields';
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
 const stacked = useHoopInProperties();
 if (stacked) {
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
    <FormRow id="pinRow" hidden={rows.pinRow} label={t('Start and end')} control={<div className="form-action-group">
     <FormAction id="pinStart" name={t('Start point')} glyph="i-pin-start" label={t('Start')} pressed={pin === 'startAt'} set={pinSet.start}
      onClick={() => pinActions.press('startAt')} />
     <FormAction id="pinEnd" name={t('End point')} glyph="i-pin-end" label={t('Finish')} pressed={pin === 'endAt'} set={pinSet.end}
      onClick={() => pinActions.press('endAt')} />
     <FormAction id="pinClear" name={t('Clear')} label={t('Clear')} disabled={!(pinSet.start || pinSet.end || pinSet.center)}
      onClick={() => pinClearActions.clear()} />
    </div>} />
    <FormRow id="pinCenterRow" hidden={rows.pinRow || rows.pinCenter} label={t('Ripple center')} control={<div className="form-action-group">
     <FormAction id="pinCenter" name={t('Click the canvas to choose the point the ripple shrinks towards')} glyph="i-pin-center" label={t('Pick')}
      pressed={pin === 'rippleCenter'} set={pinSet.center} onClick={() => pinActions.press('rippleCenter')} />
    </div>} />
    <FormRow id="fillReset" hidden={rows.fillReset} label="Own fill settings" control={<button id="fillResetBtn" type="button" className="form-field form-button" onClick={() => stitchPanelActions.resetFill()}>Use defaults</button>} />
   </>
  );
 }
 return (
  <><div id="pathProps" hidden={rows.pathProps}><label>Closed shape <input id="pathClosed" type="checkbox" className="icon-check" data-icon="closed"
    checked={path.closed} disabled={path.disabled} onChange={e =>
    pathRowsActions.choose('closed',
    e.target.checked)} title="Closed shape: joins the last point to the first, so the path can be filled" /></label><label>Smooth curve <input
      id="pathSmooth" type="checkbox" className="icon-check" data-icon="smooth" checked={path.smooth} disabled={path.disabled} onChange={e =>
    pathRowsActions.choose('smooth',
    e.target.checked)} title="Smooth curve: rounds the corners of the path" /></label></div><div id="maskRow" className="btn-row" hidden={rows.maskRow}><button
        type="button" id="selectMask" title="Select the shape that clips this object so it can be moved or edited" onClick={(
    ) => selectClipMask()}>Select mask</button></div><div id="photoBox" hidden={rows.photoBox}><label>{"Photo row spacing (mm)"}<input id="photoSpacing" {...photoSpacing.inputProps} type="text" inputMode="decimal" min="0.3" max="2" step="0.1" />{photoSpacing.note && <span className="clamp-note" role="status">{photoSpacing.note}</span>}</label><label>Photo contrast<input id="photoContrast"
      {...photoContrast.inputProps} type="text" inputMode="decimal" min="0.4" max="3" step="0.1" />{photoContrast.note && <span className="clamp-note" role="status">{photoContrast.note}</span>}</label><label>Invert picture <input id="photoInvert" type="checkbox"
        checked={photo.invert} onChange={e =>
    photoRowsActions.choose('invert', e.target.checked)} /></label><label>{"Second thread (light tones)"}<ThreadSelect id="photoThread2" label="Second thread (light tones)" value={photo.thread2} onPick={hex =>
    photoRowsActions.pickThread('thread2', hex)} /></label><label id="photoThread3Row" hidden={rows.photoThread3Row}>{"Third thread (mid-tones)"}<ThreadSelect id="photoThread3" label="Third thread (mid-tones)" value={photo.thread3} onPick={hex =>
    photoRowsActions.pickThread('thread3', hex)} /></label><label id="photoThread4Row" hidden={rows.photoThread4Row}>{"Fourth thread (mid-dark)"}<ThreadSelect id="photoThread4" label="Fourth thread (mid-dark)" value={photo.thread4} onPick={hex =>
    photoRowsActions.pickThread('thread4',
    hex)} /></label></div><div id="pinRow" className="btn-row" hidden={rows.pinRow}><button type="button" id="pinStart" className={pinClass(pin,
    'startAt')} onClick={() =>
    pinActions.press(
    'startAt')} title="Click the canvas to choose where this object starts sewing">Start point</button><button type="button" id="pinEnd" className={pinClass(
    pin, 'endAt')} onClick={() =>
    pinActions.press(
    'endAt')} title="Click the canvas to choose where this object finishes sewing">End point</button><button type="button" id="pinCenter" className={pinClass(
    pin, 'rippleCenter')} onClick={() =>
    pinActions.press(
    'rippleCenter')} title="Click the canvas to choose the point the ripple shrinks towards" hidden={rows.pinCenter}>Ripple center</button><button
      type="button" id="pinClear" disabled={!(pinSet.start || pinSet.end || pinSet.center)} onClick={(
    ) =>
    pinClearActions.clear(
    )} title="Remove the start and end points">Clear</button></div><label id="fillReset" hidden={rows.fillReset}>{"This object overrides row spacing/angle"}<button id="fillResetBtn" type="button" onClick={() => stitchPanelActions.resetFill()}>Use defaults</button></label></>
 );
}
