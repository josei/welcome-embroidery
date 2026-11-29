import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {previewActions, previewState, type PreviewView} from '../previewState.js';
import {inputMode} from '../inputMode.js';
import {ChromeTile} from './ChromeTile';

const VIEWS: [PreviewView, string][] = [['front', 'Front ¾'], ['close', 'Close-up'], ['turntable', 'Turntable']];

// The 3D view's chrome, in two layout slots (see the canvas-top and view-foot rules in styles.css). The camera presets go in the
// canvas's top slot, the tiles in the slot under the canvas. The hint is drawn over the canvas and the pull note is read by screen
// readers only: the peak estimate is also the Pull tile's explanation, so no sentence sits in the chrome.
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

// The 3D tiles: Pull (a toggle), Loupe (a toggle for devices with a hovering pointer, since a finger never hovers) and Reset.
export function PreviewTiles() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 const pullLabel = t('Show pull for the fabric');
 const loupeLabel = t('Loupe 8×');
 const resetLabel = t('Reset the camera');
 const touch = useSyncExternalStore(inputMode.subscribe, inputMode.get) === 'touch';
 // A touch screen has no double-click, so the reset tooltip names the gesture the device has.
 const resetHint = touch ? t('Double-tap to reset') : t('Double-click to reset');
 return (
  <div id="previewTiles" className="context-tiles" hidden={!preview.threeD}>
   <ChromeTile id="showPull" icon="pull" label={t('Pull')} name={pullLabel} selected={preview.pull} pressed={preview.pull}
    onClick={() => previewActions.choosePull(!preview.pull)} />
   <ChromeTile id="showLoupe" className="hover-only" icon="loupe" label={t('Loupe')} name={loupeLabel} selected={preview.loupe} pressed={preview.loupe}
    onClick={() => previewActions.chooseLoupe(!preview.loupe)} />
   <ChromeTile id="previewReset" icon="view-cube" label={t('Reset')} name={resetLabel}
    title={resetHint} onClick={() => previewActions.resetCamera()} />
  </div>
 );
}

export function PreviewPanel() {
 const preview = useSyncExternalStore(previewState.subscribe, previewState.get);
 // A touch screen has no scroll wheel or double-click, so its hint names the gestures it has.
 const touch = useSyncExternalStore(inputMode.subscribe, inputMode.get) === 'touch';
 // The hint teaches the two gestures the canvas has: orbit (the Hand's glyph) and zoom. Reset is a tile below the canvas, so the
 // hint does not name it a second time.
 const hint: [string, string][] = [
  ['i-hand', t('Drag to orbit')],
  ['i-zoom-in', touch ? t('Pinch to zoom') : t('Scroll to zoom')],
 ];
 return (
  <>
   <div id="previewHint" hidden={!preview.threeD}>
    {hint.map(([glyph, label]) => (
     <span key={glyph} className="hint-item">
      <span className="hint-glyph" role="img" aria-label={label} title={label}><svg className="icon" aria-hidden="true" focusable="false"><use href={`#${glyph}`} /></svg></span>
     </span>
    ))}
   </div>
   <p id="pullNote" className="sr-only" hidden={!preview.pull} role="status">{preview.note}</p>
  </>
 );
}
