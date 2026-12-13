import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {previewActions, previewState, type PreviewDrape, type PreviewView} from '../previewState.js';
import {inputMode} from '../inputMode.js';
import {ChromeTile} from './ChromeTile';

const DRAPES: [PreviewDrape, string][] = [['tensa', 'Hooped'], ['suelta', 'Hanging']];
const VIEWS: [PreviewView, string][] = [['front', 'Front ¾'], ['close', 'Close-up'], ['turntable', 'Turntable']];

// The 3D view's chrome, in two layout slots (see the canvas-top and view-foot rules in styles.css). The camera presets go in the
// canvas's top slot, the tiles in the slot under the canvas. No sentence sits in the chrome: the pull estimate is the Pull tile's tooltip.
export function PreviewViews() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 return (
  <div id="previewView" className="segmented" hidden={!preview.threeD} role="group" aria-label={t('3D view')}>
   {VIEWS.map(([view, label]) => (
    <button key={view} type="button" aria-pressed={preview.view === view && !preview.orbited} onClick={() => previewActions.chooseView(view)}>{t(label)}</button>
   ))}
  </div>
 );
}

// The drape toggle: Hooped keeps the cloth flat in the hoop, Hanging lets it fall from its top edge. It sits beside the camera presets.
export function PreviewDrapeToggle() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 return (
  <div id="previewDrape" className="segmented" hidden={!preview.threeD} role="group" aria-label={t('Cloth')}>
   {DRAPES.map(([drape, label]) => (
    <button key={drape} id={drape === 'suelta' ? 'drapeSuelta' : 'drapeTensa'} type="button" aria-pressed={preview.drape === drape} onClick={() => previewActions.chooseDrape(drape)}>{t(label)}</button>
   ))}
  </div>
 );
}

// The 3D tiles: Pull (a toggle), Loupe (a toggle for devices with a hovering pointer, since a finger never hovers), Wave and Reset.
export function PreviewTiles() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 const pullLabel = t('Show pull for the fabric');
 const loupeLabel = t('Loupe 8×');
 const resetLabel = t('Reset the camera');
 const waveLabel = t('Wave the cloth');
 const touch = useSyncExternalStore(inputMode.subscribe, inputMode.get) === 'touch';
 // A touch screen has no double-click, so the reset tooltip names the gesture the device has.
 const resetHint = touch ? t('Double-tap to reset') : t('Double-click to reset');
 return (
  <div id="previewTiles" className="context-tiles" hidden={!preview.threeD}>
   <ChromeTile id="showPull" icon="pull" label={t('Pull')} name={pullLabel} title={preview.note || undefined} selected={preview.pull} pressed={preview.pull}
    onClick={() => previewActions.choosePull(!preview.pull)} />
   <ChromeTile id="showLoupe" className="hover-only" icon="loupe" label={t('Loupe')} name={loupeLabel} selected={preview.loupe} pressed={preview.loupe}
    onClick={() => previewActions.chooseLoupe(!preview.loupe)} />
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
