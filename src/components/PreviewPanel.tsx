import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {previewActions, previewState} from '../previewState.js';
import {touchPointer} from '../canvasGeometry.js';
import {ChromeTile} from './ChromeTile';

// Read once at load: a device with a coarse pointer is a touch screen, whatever input was used last.
const COARSE_POINTER = touchPointer();

// The 3D tiles, in the slot under the canvas: Pull and Loupe (toggles; Loupe is for devices with a hovering pointer, since a finger
// never hovers), Wave, Turntable (a toggle: it starts the spin, pauses it, and resumes it) and Reset.
export function PreviewTiles() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 const pullLabel = t('Show pull for the fabric');
 const loupeLabel = t('Loupe 8×');
 const resetLabel = t('Reset the camera');
 const waveLabel = t('Wave the cloth');
 // A touch screen has no double-click, so the reset tooltip names the gesture the device has. The pointer is read at load:
 // the input mode starts as mouse and only changes after a touch, which would leave the first tooltip wrong.
 const resetHint = COARSE_POINTER ? t('Double-tap to reset') : t('Double-click to reset');
 return (
  <div id="previewTiles" className="context-tiles" hidden={!preview.threeD}>
   <ChromeTile id="showPull" icon="pull" label={t('Pull')} name={pullLabel} title={preview.note || undefined} selected={preview.pull} pressed={preview.pull}
    onClick={() => previewActions.choosePull(!preview.pull)} />
   <ChromeTile id="showLoupe" className="hover-only" icon="loupe" label={t('Loupe')} name={loupeLabel} selected={preview.loupe} pressed={preview.loupe}
    onClick={() => previewActions.chooseLoupe(!preview.loupe)} />
   <ChromeTile id="previewWave" icon="wave" label={t('Wave')} name={waveLabel} onClick={() => previewActions.waveCloth()} />
   <ChromeTile id="previewTurn" icon="turntable" label={t('Turntable')} name={t('Turntable')}
    title={t('Turn the design slowly; press again to pause it')} selected={preview.turning} pressed={preview.turning}
    onClick={() => previewActions.chooseTurn(!preview.turning)} />
   <ChromeTile id="previewReset" icon="view-cube" label={t('Reset')} name={resetLabel}
    title={resetHint} onClick={() => previewActions.resetCamera()} />
  </div>
 );
}

// The pull key: the colours the Pull estimate paints, from less to more. It sits on the canvas while Pull is on, so the coloured
// stitches read as the estimate rather than as a glitch.
export function PullLegend() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 return (
  <div id="pullLegend" className="pull-legend" hidden={!preview.pull || !preview.threeD}>
   <span className="pull-legend-title">{t('Pull')}</span>
   <span className="pull-legend-scale" role="img" aria-label={`${t('Less pull')} → ${t('More pull')}`} />
   <span className="pull-legend-ends"><span>{t('Less pull')}</span><span>{t('More pull')}</span></span>
  </div>
 );
}
