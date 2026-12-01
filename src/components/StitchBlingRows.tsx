import {blingRowsActions, blingRowsState} from '../blingRowsState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {FormSelect, FormToggle} from './FormControls';
import {useHoopInProperties} from './HoopFields';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// On phones and tablets (stacked) the settings are form rows: selects and switches in the form's two columns.
export function StitchBlingRows() {
 const b = useSyncExternalStore(blingRowsState.subscribe, blingRowsState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const stacked = useHoopInProperties();
 if (stacked) {
  return (
   <>
    <FormSelect id="blingShape" rowId="blingShapeRow" hidden={rows.blingShapeRow} label="Stone shape" ariaLabel="Stone shape"
     value={b.blingShape} onChange={v => blingRowsActions.choose('blingShape', v)}>
     <option value="round">Round</option><option value="square">Square</option><option value="oval">Oval</option><option value="hexagon">Hexagon</option>
     <option value="star">Star</option><option value="heart">Heart</option><option value="teardrop">Teardrop</option><option value="baguette">Baguette</option>
     <option value="marquise">Marquise</option><option value="pear">Pear</option><option value="cushion">Cushion</option>
    </FormSelect>
    <FormToggle id="sequinTwin" rowId="sequinTwinRow" hidden={rows.sequinTwinRow} label="Twin sequins" checked={b.sequinTwin}
     onChange={v => blingRowsActions.choose('sequinTwin', v)}
     title="Two sequins side by side across the path, one either side of the center line, each a sequin wide" />
    <FormToggle id="stoneTurn" rowId="stoneTurnRow" hidden={rows.stoneTurnRow} label="Turn stones with the path" checked={b.stoneTurn}
     onChange={v => blingRowsActions.choose('stoneTurn', v)}
     title="Square, hexagon and star stones rotate to follow the path, as oval stones do; off keeps them in the same position on every path" />
    <FormSelect id="blingRings" rowId="blingRingsRow" hidden={rows.blingRingsRow} label="Fixing rings" ariaLabel="Fixing rings"
     value={b.blingRings} onChange={v => blingRowsActions.choose('blingRings', v)}
     title="Bling stones sew a center stitch and fixing rings: two rings is the default, one ring is a lighter stone">
     <option value="2">Two rings</option><option value="1">One ring</option>
    </FormSelect>
    <FormSelect id="beadShape" rowId="beadShapeRow" hidden={rows.beadShapeRow} label="Bead shape" ariaLabel="Bead shape"
     value={b.beadShape} onChange={v => blingRowsActions.choose('beadShape', v)}
     title="Dash: a short pass across the path at each point. Dot: a small round bead the size of the bead length">
     <option value="dash">Dash</option><option value="dot">Dot</option>
    </FormSelect>
    <FormToggle id="beadTwin" rowId="beadTwinRow" hidden={rows.beadTwinRow} label="Twin beads" checked={b.beadTwin}
     onChange={v => blingRowsActions.choose('beadTwin', v)}
     title="Two beads side by side across the path, one either side of the center line, each a bead length wide" />
    <FormToggle id="motifPair" rowId="motifPairRow" hidden={rows.motifPairRow} label="Paired loops" checked={b.motifPair}
     onChange={v => blingRowsActions.choose('motifPair', v)}
     title="Paired motif loops: one loop on each side of the center line, at the satin width (uses Satin width)" />
   </>
  );
 }
 return (
  <><label id="blingShapeRow" hidden={rows.blingShapeRow}>Stone shape<select id="blingShape" value={b.blingShape} onChange={e =>
    blingRowsActions.choose('blingShape',
    e.target.value)}><option value="round">Round</option><option value="square">Square</option><option value="oval">Oval</option><option
      value="hexagon">Hexagon</option><option value="star">Star</option><option value="heart">Heart</option><option
        value="teardrop">Teardrop</option><option value="baguette">Baguette</option><option value="marquise">Marquise</option><option
          value="pear">Pear</option><option value="cushion">Cushion</option></select></label><label id="sequinTwinRow"
            hidden={rows.sequinTwinRow}>{"Twin sequins (two side by side across the path)"}<input id="sequinTwin" checked={b.sequinTwin} onChange={e =>
    blingRowsActions.choose('sequinTwin',
    e.target.checked)} type="checkbox" className="icon-check"
      title="Two sequins side by side across the path, one either side of the center line, each a sequin wide" /></label><label id="stoneTurnRow"
        hidden={rows.stoneTurnRow}>Turn stones with the path<input id="stoneTurn" checked={b.stoneTurn} onChange={e =>
    blingRowsActions.choose('stoneTurn',
    e.target.checked)} type="checkbox" className="icon-check"
      title={"Square, hexagon and star stones rotate to follow the path, as oval stones do; off keeps them in the same position on every " +
        "path"} /></label><label id="blingRingsRow" hidden={rows.blingRingsRow}>Fixing rings<select id="blingRings" value={b.blingRings} onChange={e =>
    blingRowsActions.choose('blingRings',
    e.target.value)} title="Bling stones sew a center stitch and fixing rings: two rings is the default, one ring is a lighter stone"><option
      value="2">Two rings</option><option value="1">One ring</option></select></label><label id="beadShapeRow" hidden={rows.beadShapeRow}>Bead
        shape<select id="beadShape" value={b.beadShape} onChange={e =>
    blingRowsActions.choose('beadShape',
    e.target.value)} title="Dash: a short pass across the path at each point. Dot: a small round bead the size of the bead length"><option
      value="dash">Dash</option><option value="dot">Dot</option></select></label><label id="beadTwinRow" hidden={rows.beadTwinRow}>{"Twin beads (two side by side across the path)"}<input id="beadTwin" checked={b.beadTwin} onChange={e =>
    blingRowsActions.choose('beadTwin',
    e.target.checked)} type="checkbox" className="icon-check"
      title="Two beads side by side across the path, one either side of the center line, each a bead length wide" /></label><label id="motifPairRow"
        hidden={rows.motifPairRow}>{"Paired loops across the width (uses Satin width)"}<input id="motifPair" checked={b.motifPair} onChange={e =>
    blingRowsActions.choose('motifPair',
    e.target.checked)} type="checkbox" className="icon-check"
      title="Paired motif loops: one loop on each side of the center line, at the satin width" /></label></>
 );
}
