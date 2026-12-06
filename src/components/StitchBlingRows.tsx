import {blingRowsActions, blingRowsState} from '../blingRowsState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {FormSelect, FormToggle} from './FormControls';
import {t} from '../i18n.js';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
// On phones and tablets (stacked) the settings are form rows: selects and switches in the form's two columns.
export function StitchBlingRows() {
 const b = useSyncExternalStore(blingRowsState.subscribe, blingRowsState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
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
    title={t('Paired motif loops: one loop on each side of the center line, at the satin width (uses Satin width)')} />
  </>
 );
}
