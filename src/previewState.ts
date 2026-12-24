import {createStore} from './store.js';

/**
 * The 3D preview's own state: whether the 3D view is on, whether the loupe is on, whether the pull estimate is shown,
 * whether the turntable is spinning (turning), and the line under the checkbox that gives the estimate's peak. app.js sets
 * threeD and note and passes loupe and turning to the 3D canvas; the controls change them through previewActions. turning
 * is off until the user starts it; pausing it holds the angle, and starting it again resumes from that angle.
 */
export interface PreviewState {
  threeD: boolean;
  loupe: boolean;
  pull: boolean;
  turning: boolean;
  note: string;
}

export const previewState = createStore<PreviewState>({threeD: false, loupe: false, pull: false, turning: false, note: ''});

/** Changes some of the preview values. */
export function setPreviewState(patch: Partial<PreviewState>) {
  previewState.set({...previewState.get(), ...patch});
}

/** The controls call these. app.js runs them. */
export const previewActions: {
  choosePull: (checked: boolean) => void;
  chooseLoupe: (on: boolean) => void;
  chooseTurn: (on: boolean) => void;
  resetCamera: () => void;
  waveCloth: () => void;
} = {
  choosePull() {},
  chooseLoupe() {},
  chooseTurn() {},
  resetCamera() {},
  waveCloth() {},
};
