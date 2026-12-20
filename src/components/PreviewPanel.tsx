import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {previewActions, previewState, type PreviewEnvironment, type PreviewView} from '../previewState.js';
import {touchPointer} from '../canvasGeometry.js';
import {ChromeTile} from './ChromeTile';

// Each preset's tooltip says what the view shows; its name is the word on the button.
const VIEWS: [PreviewView, string, string][] = [
 ['front', 'Front ¾', 'Three-quarter view of the whole design'],
 ['close', 'Close-up', 'Close-up of the middle of the design, zoomed in'],
 ['turntable', 'Turntable', 'The design turning slowly; pause to stop it'],
];

// The environment behind the design. Its two words are the names of the choices, so each button is one word, with its hint as the tooltip.
const ENVIRONMENTS: [PreviewEnvironment, string, string][] = [
 ['plain', 'Plain', 'The cloth alone'],
 ['studio', 'Studio', 'The design on a work table, with a paper backdrop and soft light'],
];

// The 3D view's chrome, in two layout slots (see the canvas-top and view-foot rules in styles.css). The camera presets go in the
// canvas's top slot, the tiles in the slot under the canvas. No sentence sits in the chrome: the pull estimate is the Pull tile's tooltip.
export function PreviewViews() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 return (
  <div id="previewChoices" className="preview-choices" hidden={!preview.threeD}>
   <div id="previewView" className="segmented" hidden={!preview.threeD} role="group" aria-label={t('3D view')}>
    {VIEWS.map(([view, label, hint]) => (
     <button key={view} type="button" aria-label={t(label)} title={t(hint)} aria-pressed={preview.view === view && !preview.orbited && !preview.parked}
      onClick={() => previewActions.chooseView(view)}>{t(label)}</button>
    ))}
   </div>
   <div id="previewEnvironment" className="segmented" hidden={!preview.threeD} role="group" aria-label={t('Environment')}>
    {ENVIRONMENTS.map(([environment, label, hint]) => (
     <button key={environment} type="button" aria-label={t(label)} title={t(hint)} aria-pressed={preview.environment === environment}
      onClick={() => previewActions.chooseEnvironment(environment)}>{t(label)}</button>
    ))}
   </div>
  </div>
 );
}

// Read once at load: a device with a coarse pointer is a touch screen, whatever input was used last.
const COARSE_POINTER = touchPointer();

// The 3D tiles: Pull and Loupe (toggles; Loupe is for devices with a hovering pointer, since a finger never hovers), Wave and Reset.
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
   {preview.view === 'turntable' ? (
    <ChromeTile id="previewTurnPause" icon="turn-pause" label={t('Pause')} name={t('Pause the turntable')} selected={preview.turnPaused}
     pressed={preview.turnPaused} onClick={() => previewActions.chooseTurnPaused(!preview.turnPaused)} />
   ) : null}
   <ChromeTile id="previewWave" icon="wave" label={t('Wave')} name={waveLabel} onClick={() => previewActions.waveCloth()} />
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
