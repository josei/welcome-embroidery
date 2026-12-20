import {createStore} from './store.js';

/**
 * The 3D preview's own state: whether the 3D view is on, its view (front, close-up or turntable), whether the loupe is on,
 * the environment (Plain or Studio), whether the pull estimate is shown, whether the camera has been orbited off the chosen view's start (orbited), and the line
 * under the checkbox that gives the estimate's peak. app.js sets threeD and note and passes view and loupe to the 3D canvas; the
 * controls change them through previewActions. The 3D canvas sets orbited when the user moves the camera. turnPaused holds the
 * turntable's angle; it resets to spinning whenever the view changes. parked is set by Reset: the camera is back at the default
 * view, so no camera preset stays highlighted until the user picks one or orbits the camera.
 */
export type PreviewView = 'front' | 'close' | 'turntable';
// The environment behind the design: Plain is the bare cloth; Studio puts the work table, paper backdrop and lights behind it.
export type PreviewEnvironment = 'plain' | 'studio';
export interface PreviewState {
  threeD: boolean;
  view: PreviewView;
  environment: PreviewEnvironment;
  loupe: boolean;
  pull: boolean;
  orbited: boolean;
  turnPaused: boolean;
  parked: boolean;
  note: string;
}

export const previewState = createStore<PreviewState>({threeD: false, view: 'front', environment: 'plain', loupe: false, pull: false, orbited: false, turnPaused: false, parked: false, note: ''});

/** Changes some of the preview values. */
export function setPreviewState(patch: Partial<PreviewState>) {
  previewState.set({...previewState.get(), ...patch});
}

/** The controls call these. app.js runs them. */
export const previewActions: {
  choosePull: (checked: boolean) => void;
  chooseView: (view: PreviewView) => void;
  chooseEnvironment: (environment: PreviewEnvironment) => void;
  chooseLoupe: (on: boolean) => void;
  chooseTurnPaused: (paused: boolean) => void;
  resetCamera: () => void;
  waveCloth: () => void;
} = {
  choosePull() {},
  chooseView() {},
  chooseEnvironment() {},
  chooseLoupe() {},
  chooseTurnPaused() {},
  resetCamera() {},
  waveCloth() {},
};
