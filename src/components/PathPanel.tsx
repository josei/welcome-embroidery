import {layoutState} from '../layoutState.js';
import {useState, useSyncExternalStore} from 'react';
import {useDecimalNumber} from './useDecimalInput';
import {toolActions, toolMode} from '../toolMode.js';
import {stitchPanelState} from '../stitchPanelState.js';
import {shapePathActions} from '../shapePathState.js';
import {shortcutFor} from '../shortcutTable.js';
import {t} from '../i18n.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {Fold} from './Fold';
import {FormAction, FormButtonPair, FormCommand, FormGroup, FormNumberRow, FormSection} from './FormControls';
// The shape and path tools panel, rendered by React. Ids match the markup it replaced, because tests and layout address them.
export function PathPanel() {
 // The knife's tooltip names the key from the shortcut table.
 const knifeTip = t('Knife ({shortcut}): click two points to cut the selected closed shape along the line between them', {shortcut: shortcutFor('knife')});
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const tool = useSyncExternalStore(toolMode.subscribe, toolMode.get);
 const panel = useSyncExternalStore(stitchPanelState.subscribe, stitchPanelState.get);
 // Each number field keeps its committed text here, so each button runs with a value that is inside the field's range.
 const [holeArea, setHoleArea] = useState('1');
 const [islandArea, setIslandArea] = useState('1');
 const [offsetMm, setOffsetMm] = useState('1');
 const [strokeW, setStrokeW] = useState('3');
 const [simpTol, setSimpTol] = useState('0.2');
 const [roundMm, setRoundMm] = useState('2');
 const smallHole = useDecimalNumber(holeArea, setHoleArea, {min: 0.1, max: 20}, {unit: 'mm²'});
 const smallIsland = useDecimalNumber(islandArea, setIslandArea, {min: 0.1, max: 20}, {unit: 'mm²'});
 const offsetField = useDecimalNumber(offsetMm, setOffsetMm);
 const strokeField = useDecimalNumber(strokeW, setStrokeW, {min: 0.5, max: 40});
 const simpField = useDecimalNumber(simpTol, setSimpTol, {min: 0.05, max: 10});
 const roundField = useDecimalNumber(roundMm, setRoundMm, {min: 0.5, max: 200});
  // The value rows take the form's Apply action, the area limits sit under their own caption, and the
  // commands are pairs or full rows.
  return (
   <Fold id="secPath" className="sec-fold" dataSec dataScope="object" hidden={layout.secPath} summary={t('Shape & path tools')}>
    <FormSection>
     <FormNumberRow id="offsetMm" label={t('Offset')} ariaLabel={t('Offset')} field={offsetField} step="0.5"
      action={<FormAction id="offsetBtn" name={t('Apply: Offset')} glyph="i-apply" disabled={panel.pathOffset} onClick={() => shapePathActions.offset(offsetMm)} />} />
     <FormNumberRow id="roundMm" label={t('Round corners')} ariaLabel={t('Round corners')} field={roundField} step="0.5"
      action={<FormAction id="roundBtn" name={t('Apply: Round corners')} glyph="i-apply" onClick={() => shapePathActions.roundCorners(roundMm)} />} />
     <FormNumberRow id="simpTol" label={t('Simplify')} ariaLabel={t('Simplify')} field={simpField} step="0.05"
      action={<FormAction id="simpBtn" name={t('Apply: Simplify')} glyph="i-apply" disabled={panel.pathSimplify} onClick={() => shapePathActions.simplify(simpTol)} />} />
     <FormNumberRow id="strokeW" label={t('Stroke to shape')} ariaLabel={t('Stroke to shape')} field={strokeField} step="0.5"
      action={<FormAction id="strokeBtn" name={t('Apply: Stroke to shape')} glyph="i-apply" disabled={panel.pathStroke} onClick={() => shapePathActions.strokeToShape(strokeW)} />} />
    </FormSection>
    <div className="form-group">
     <FormSection>
      <FormNumberRow id="smallHoleArea" label={t('Remove holes')} ariaLabel={t('Remove holes')} field={smallHole} step="0.1"
       title={t('Remove smaller than this area, in mm²')} action={<FormAction id="removeSmallHoles" name={t('Apply: Remove holes')} glyph="i-apply" onClick={() => shapePathActions.removeSmallHoles(holeArea)} />} />
      <FormNumberRow id="smallIslandArea" label={t('Remove islands')} ariaLabel={t('Remove islands')} field={smallIsland} step="0.1"
       title={t('Remove smaller than this area, in mm²')} action={<FormAction id="removeSmallIslands" name={t('Apply: Remove islands')} glyph="i-apply" onClick={() => shapePathActions.removeSmallIslands(islandArea)} />} />
     </FormSection>
    </div>
    <div className="form-group">
     <FormSection>
      <FormGroup title={t('Edit the path')}>
      <div hidden={rows.pathProps}>
       <FormCommand id="continueDig" label={t('Continue digitizing')} title={t('Continue digitizing this path')} />
      </div>
      <FormButtonPair
       first={{id: 'knife', label: t('Knife'), pressed: tool === 'knife', title: knifeTip, onClick: () => toolActions.press('knife')}}
       second={{id: 'splitBtn', label: t('Split at node'), disabled: panel.pathSplit, title: t('Split the selected path at the selected node'), onClick: () => shapePathActions.split()}}
      />
      <FormButtonPair
       first={{id: 'joinBtn', label: t('Join'), disabled: panel.pathJoin, title: t('Join the selected open paths end to end'), onClick: () => shapePathActions.join()}}
       second={{id: 'reverseBtn', label: t('Reverse'), disabled: panel.pathReverse, title: t('Reverse the path direction'), onClick: () => shapePathActions.reverse()}}
      />
      </FormGroup>
     </FormSection>
    </div>
    <div className="form-group">
     <FormSection>
      <FormGroup title={t('Build stitches')}>
      <FormCommand id="redworkOutline" label={t('Redwork outline')} title={t('Adds a redwork run that follows the outline of the selected closed shape, out and back')}
       onClick={() => shapePathActions.redworkOutline()} />
      <FormCommand id="redworkGroup" label={t('Redwork by color')} title={t('Makes each selected path a redwork run, out and back, and groups them by thread so each thread sews as one block')}
       onClick={() => shapePathActions.redworkGroup()} />
      <FormCommand id="appliqueGroup" label={t('Appliqué from selection')} title={t('With two or more closed shapes selected: the bottom-most stays the fabric, and each other shape becomes an appliqué on it')}
       onClick={() => shapePathActions.appliqueFromSelection()} />
      <FormCommand id="selectSame" label={t('Select same thread')} title={t('Select every object with this thread color')} onClick={() => shapePathActions.selectSameThread()} />
      </FormGroup>
     </FormSection>
    </div>
   </Fold>
  );
}
