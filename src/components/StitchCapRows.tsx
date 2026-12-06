import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {capRowsActions, capRowsState} from '../capRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {IconSelect} from './IconSelect';
import {SliderField} from './SliderField';
import {documentState} from '../documentState.js';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {FormButton, FormChoice, FormNumberRow, FormToggle} from './FormControls';
import {useStackedLayout} from './stackedLayout';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
const CAP_ENDS = [
 {value: 'butt', label: 'Flat ends', icon: 'i-cap-butt'},
 {value: 'round', label: 'Round ends', icon: 'i-cap-round'},
 {value: 'square', label: 'Square ends', icon: 'i-cap-square'},
];
const JOIN_CORNERS = [
 {value: 'round', label: 'Rounded corners', icon: 'i-join-round'},
 {value: 'miter', label: 'Sharp (mitered) corners', icon: 'i-join-miter'},
 {value: 'bevel', label: 'Bevelled corners', icon: 'i-join-bevel'},
];
const CAP_TILES = CAP_ENDS.map(o => ({value: o.value, label: o.label, glyph: o.icon}));
const JOIN_TILES = JOIN_CORNERS.map(o => ({value: o.value, label: o.label, glyph: o.icon}));

export function StitchCapRows() {
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const cap = useSyncExternalStore(capRowsState.subscribe, capRowsState.get);
 const appliqueWidth = useDecimalNumber(cap.appliqueWidth, text => capRowsActions.commit('appliqueWidth', text), {min: 1, max: 8});
 const compensation = useDecimalNumber(cap.compensation, text => capRowsActions.commit('compensation', text), {min: 0, max: 2}, {allowEmpty: true});
 const nodeWidth = useDecimalNumber(cap.nodeWidth, text => capRowsActions.commit('nodeWidth', text), {min: 0.5, max: 12});
 const stacked = useStackedLayout();
 const {doc} = useSyncExternalStore(documentState.subscribe, documentState.get);
 const choices = useSyncExternalStore(stitchChoicesState.subscribe, stitchChoicesState.get);
 // The slider shows the object's own value, or the document's when the object has none; dragging it sets the object's own.
 const shownComp = cap.compensation !== '' ? cap.compensation : String(doc.settings?.compensation ?? 0.2);
 return (
<>
   <FormChoice id="cap" rowId="capRow" hidden={rows.capRow} label="Line ends" options={CAP_TILES} value={choices.cap}
    onChange={v => stitchChoiceActions.choose('cap', v)} />
   <FormChoice id="join" rowId="joinRow" hidden={rows.joinRow} label="Corners" options={JOIN_TILES} value={choices.join}
    onChange={v => stitchChoiceActions.choose('join', v)} />
   <FormNumberRow id="nodeWidth" rowId="nodeWidthRow" hidden={rows.nodeWidthRow} label="Node width" ariaLabel="Node width" field={nodeWidth}
    title="Select a node of the satin path in node-edit mode, then set the column width there; the width eases between nodes" />
   <FormButton id="widthClear" rowId="widthClearRow" hidden={rows.widthClearRow} onClick={() => capRowsActions.clearWidth()}
    title="Remove the per-node widths and go back to one width">Clear node widths</FormButton>
   <FormToggle id="applique" rowId="appliqueRow" hidden={rows.appliqueRow} label="Appliqué" checked={cap.applique}
    onChange={v => capRowsActions.choose('applique', v)} title="Appliqué: sews a placement line, stops for the fabric, tacks it down, stops to trim, then covers the edge with satin (the area is not filled)" />
   <FormNumberRow id="appliqueWidth" rowId="appliqueWidthRow" hidden={rows.appliqueWidthRow} label="Cover width" ariaLabel="Cover width" field={appliqueWidth} />
   <div id="compRow" hidden={rows.compRow}>
    <FormNumberRow id="compensation" label="Pull compensation" ariaLabel="Pull compensation" field={compensation} placeholder="document"
     title="Overrides the document pull compensation for this object; leave empty to use the document value"
     slider={stacked ? undefined : <SliderField id="compensationSlider" label="Pull compensation" min={0} max={2} step={0.05} value={shownComp}
      onCommit={text => capRowsActions.commit('compensation', text)} />} />
    <FormButton id="compUseDoc" hidden={cap.compensation === ''} onClick={() => capRowsActions.commit('compensation', '')}>Use document value</FormButton>
   </div>
  </>
 );
}
