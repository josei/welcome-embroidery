import {createStore} from './store.js';

/**
 * The batch fields the Array sheet shows: the names, one per line, and the fit the design gets in one hoop. `perHoop` and
 * `hoops` are zero when the design does not fit in one hoop at all.
 */
export interface BatchFields {
  names: string;
  perHoop: number;
  hoops: number;
}

export const batchState = createStore<BatchFields>({names: '', perHoop: 0, hoops: 0});

/** Changes some of the batch fields. */
export function setBatchFields(patch: Partial<BatchFields>) {
  batchState.set({...batchState.get(), ...patch});
}

/** The names in the box, one per line, trimmed; blank lines are dropped. */
export function batchNames(): string[] {
  return batchState.get().names.split('\n').map(v => v.trim()).filter(Boolean);
}
