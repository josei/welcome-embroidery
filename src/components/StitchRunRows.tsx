import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {useSyncExternalStore} from 'react';
import {runRowsActions, runRowsState} from '../runRowsState.js';
import {useDecimalNumber} from './useDecimalInput';
import {IconSelect} from './IconSelect';
import {underlayActions, underlayState} from '../underlayState.js';
import {stitchChoiceActions, stitchChoicesState} from '../stitchChoicesState.js';
import {stitchPanelActions, stitchPanelState} from '../stitchPanelState.js';
import {STITCH_LENGTH_RANGE, rangeText} from '../fieldRanges.js';
import {PressToggle} from './PressToggle';
import {selectionLabelsState} from '../selectionLabelsState.js';
import {FormChoice, FormNumberRow, FormSelect, FormToggle} from './FormControls';
import {useHoopInProperties} from './HoopFields';
// Part of the stitch panel, rendered by React. Ids match the markup it replaced, because app.js wires them by id.
const RUN_STYLES = [
 {value: 'single', label: 'Single run', icon: 'i-run'},
 {value: 'bean', label: 'Bean (triple) run', icon: 'i-bean'},
 {value: 'redwork', label: 'Redwork (out and back)', icon: 'i-run', hint: 'Redwork: one run sewn out along a line and back over the same stitches, for a fine outline.'},
 {value: 'stem', label: 'Stem stitch (braid)', icon: 'i-run'},
];
// The stacked run style choice shows the same four choices and glyphs as the icon row.
const RUN_STYLE_TILES = RUN_STYLES.map(o => ({value: o.value, label: o.label, glyph: o.icon}));

export function StitchRunRows() {
 const selection = useSyncExternalStore(selectionLabelsState.subscribe, selectionLabelsState.get);
 // With nothing selected this row sets the default for every object without its own underlay, so its name says so.
 const underlayLabel = selection.hintHidden ? 'Underlay' : 'Default underlay';
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const choices = useSyncExternalStore(stitchChoicesState.subscribe, stitchChoicesState.get);
 const underlay = useSyncExternalStore(underlayState.subscribe, underlayState.get);
 const run = useSyncExternalStore(runRowsState.subscribe, runRowsState.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 const stitchLength = useDecimalNumber(panel.stitchLength, text => stitchPanelActions.commitValue('stitchLength', text), STITCH_LENGTH_RANGE);
 const underlayInset = useDecimalNumber(panel.underlayInset, text => stitchPanelActions.commitValue('underlayInset', text), {min: 0, max: 3});
 const underlaySpacing = useDecimalNumber(panel.underlaySpacing, text => stitchPanelActions.commitValue('underlaySpacing', text), {min: 0.5, max: 8});
 const laydownSpacing = useDecimalNumber(run.laydownSpacing, text => runRowsActions.commit('laydownSpacing', text), {min: 2, max: 8}, {allowEmpty: true});
 const stemWidth = useDecimalNumber(run.stemWidth, text => runRowsActions.commit('stemWidth', text), {min: 0.4, max: 4}, {allowEmpty: true});
 const lengthVariance = useDecimalNumber(run.lengthVariance, text => runRowsActions.commit('lengthVariance', text), {min: 0, max: 50}, {unit: '%'});
 const stacked = useHoopInProperties();
 if (stacked) {
  return (
<>
    <FormChoice id="runStyle" rowId="runStyleRow" hidden={rows.runStyleRow} label="Run style" options={RUN_STYLE_TILES} value={choices.runStyle}
     onChange={v => stitchChoiceActions.choose('runStyle', v)} />
    <FormNumberRow id="stemWidth" rowId="stemWidthRow" hidden={rows.stemWidthRow} label="Stem width" ariaLabel="Stem width" field={stemWidth}
     placeholder="1.2" title="Full width of the stem stitch braid (0.4-4 mm); empty uses 1.2 mm" />
    <FormToggle id="underpath" rowId="underpathRow" hidden={rows.underpathRow} label="Underpath travel" checked={run.underpath}
     onChange={v => runRowsActions.choose('underpath', v)} title="Hide longer travel stitches under rows that are sewn later instead of jumping" />
    <FormNumberRow id="lengthVariance" rowId="varianceRow" hidden={rows.varianceRow} label="Length variation" ariaLabel="Length variation"
     field={lengthVariance} title="Randomises the needle spacing from row to row so the fill shows less pattern (moiré)" />
    <FormNumberRow id="stitchLength" rowId="stitchLenRow" hidden={rows.stitchLenRow} label="Stitch length" ariaLabel="Stitch length"
     field={stitchLength} title={`Stitch length: the distance between needle holes along a stitch, in mm. ${rangeText(STITCH_LENGTH_RANGE)}`} />
    <FormSelect id="stagger" rowId="staggerRow" hidden={rows.staggerRow} label="Needle stagger" ariaLabel="Needle stagger" value={run.stagger}
     onChange={v => runRowsActions.choose('stagger', v)}>
     <option value="1">Off</option><option value="2">2 phases</option><option value="4">4 phases</option><option value="8">8 phases</option>
    </FormSelect>
    <FormSelect id="underlayType" rowId="underlayRow" hidden={rows.underlayRow} label={underlayLabel} ariaLabel={underlayLabel} value={underlay.value}
     title="Underlay: a first layer of stitches under the top stitches that holds the fabric flat. Automatic by default." onChange={v => underlayActions.choose(v)}>
     {/* The section heading gives the degree sign once, so an underlay's name drops its angle here. */}
     {underlay.types.map(o => <option key={o.value} value={o.value} title={o.hint}>{o.label.replace(/\s*\(\d+°\)/, '')}</option>)}
    </FormSelect>
    <div id="underlayDetails" hidden={rows.underlayDetails}>
     <FormNumberRow id="underlayInset" label="Inset" ariaLabel="Inset" field={underlayInset} />
     <FormNumberRow id="underlaySpacing" label="Spacing" ariaLabel="Spacing" field={underlaySpacing} />
     <FormNumberRow id="laydownSpacing" rowId="laydownSpacingRow" hidden={rows.laydownSpacingRow} label="Laydown rows" ariaLabel="Laydown rows"
      field={laydownSpacing} placeholder="4" title="Row spacing of the laydown underlay (2-8 mm); empty uses 4 mm" />
    </div>
    <FormToggle id="border" rowId="borderRow" hidden={layout.borderHidden} label="Border" checked={run.border} disabled={run.borderDisabled}
     onChange={v => runRowsActions.choose('border', v)} title="Border: sew an outline around the fill" />
   </>
  );
 }
 return (
  <><label id="runStyleRow" hidden={rows.runStyleRow}>Run style<IconSelect id="runStyle" groupLabel="Run style" value={choices.runStyle}
    options={RUN_STYLES} onChoose={v =>
    stitchChoiceActions.choose('runStyle', v)} /></label><label id="stemWidthRow" hidden={rows.stemWidthRow}>{"Stem width (mm)"}<input id="stemWidth" {...stemWidth.inputProps} type="text" inputMode="decimal" min="0.4" max="4" step="0.1" placeholder="1.2"
      title="Full width of the stem stitch braid (0.4-4 mm); empty uses 1.2 mm" />{stemWidth.note && <span className="clamp-note" role="status">{stemWidth.note}</span>}</label><label id="underpathRow" hidden={rows.underpathRow}>Underpath
        travel <input id="underpath" type="checkbox" checked={run.underpath} onChange={e =>
    runRowsActions.choose('underpath',
    e.target.checked)} title="Hide longer travel stitches under rows that are sewn later instead of jumping" /></label><label id="varianceRow"
      hidden={rows.varianceRow}>{"Stitch length variation (%)"}<input id="lengthVariance" {...lengthVariance.inputProps} type="text" inputMode="decimal" min="0" max="50" step="5"
      title="Randomises the needle spacing from row to row so the fill shows less pattern (moiré)" />{lengthVariance.note && <span className="clamp-note" role="status">{lengthVariance.note}</span>}</label><label id="stitchLenRow" title="Stitch length: the distance between needle holes along a stitch, in mm."
        hidden={rows.stitchLenRow}>{"Stitch length"}<input id="stitchLength" {...stitchLength.inputProps} type="text" inputMode="decimal" min="0.5" max="7" step="0.1" /><span className="field-range">{rangeText(STITCH_LENGTH_RANGE)}</span>{stitchLength.note && <span className="clamp-note" role="status">{stitchLength.note}</span>}</label><label id="staggerRow" className="block"
      hidden={rows.staggerRow}>Needle stagger<select id="stagger" value={run.stagger} onChange={e =>
    runRowsActions.choose('stagger',
    e.target.value)}><option value="1">Off</option><option value="2">2 phases</option><option value="4">4 phases</option><option value="8">8
      phases</option></select></label><label id="underlayRow" className="block" hidden={rows.underlayRow} title="Underlay: a first layer of stitches under the top stitches that holds the fabric flat. Automatic by default.">{underlayLabel}<select id="underlayType" value={underlay.value} onChange={e =>
    underlayActions.choose(e.target.value)}>{underlay.types.map(o => <option key={o.value} value={o.value} title={o.hint}>{o.label}</option>)}</select></label><div id="underlayDetails" className="underlay-details" hidden={rows.underlayDetails}><label>{"Inset (mm)"}<input id="underlayInset" {...underlayInset.inputProps} type="text" inputMode="decimal" min="0" max="3" step="0.1" />{underlayInset.note && <span className="clamp-note" role="status">{underlayInset.note}</span>}</label><label>{"Spacing (mm)"}<input id="underlaySpacing" {...underlaySpacing.inputProps} type="text" inputMode="decimal" min="0.5" max="8" step="0.1" />{underlaySpacing.note && <span className="clamp-note" role="status">{underlaySpacing.note}</span>}</label><label id="laydownSpacingRow"
      hidden={rows.laydownSpacingRow}>{"Laydown rows (mm)"}<input id="laydownSpacing" {...laydownSpacing.inputProps} type="text" inputMode="decimal" min="2" max="8" step="0.5" placeholder="4"
      title="Row spacing of the laydown underlay (2-8 mm); empty uses 4 mm" />{laydownSpacing.note && <span className="clamp-note" role="status">{laydownSpacing.note}</span>}</label></div><PressToggle id="border" label="Border" hidden={layout.borderHidden} pressed={run.border} disabled={run.borderDisabled} title="Border: sew an outline around the fill"
      onToggle={next => runRowsActions.choose('border', next)} /></>
 );
}
