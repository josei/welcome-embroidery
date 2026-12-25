import {createStore} from './store.js';

/** The labels that depend on whether objects are selected: the hint shown when nothing is, and the stitch panel heading. app.js sets them. */
export interface SelectionLabels {
  hintHidden: boolean;
  stitchTitle: string;
  /** Which order table the object sections follow: lettering or any other selection. */
  selectionKind: 'text' | 'shape';
}

export const selectionLabelsState = createStore<SelectionLabels>({
  hintHidden: false,
  stitchTitle: 'Stitching',
  selectionKind: 'shape',
});

/** Changes some of the selection labels. */
export function setSelectionLabels(patch: Partial<SelectionLabels>) {
  selectionLabelsState.set({...selectionLabelsState.get(), ...patch});
}
