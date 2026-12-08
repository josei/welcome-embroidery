import {createStore} from './store.js';

// Whether the phone top bar's issues sheet is open. The sheet shows the warning and sewing-tip words as text, since the
// indicator itself is only a glyph and a count, and a touch user cannot read its title.
export const issuesSheetState = createStore<boolean>(false);
