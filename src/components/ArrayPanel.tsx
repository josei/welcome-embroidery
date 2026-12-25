import {useSyncExternalStore} from 'react';
import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {arrayState, createArray, setArrayFields, setArrayMode} from '../arrayState.js';
import type {ArrayMode} from '../arrayState.js';
import {batchState, setBatchFields} from '../batchState.js';
import {syncBatchInfo} from '../batchExport.js';
import {useNumberInput} from './useNumberInput';
import {useDecimalNumber} from './useDecimalInput';
import {Fold} from './Fold';
import {FormChoice, FormCommand, FormFacts, FormGroup, FormNumberRow, FormRow, FormSection, FormSelect, FormText} from './FormControls';
import type {TileOption} from './FormTiles';
import {useTouchLayout} from './useTouchLayout';
import {t} from '../i18n.js';
// The array panel, rendered by React. Ids match the markup it replaced, because tests and the editor look them up by id.
// The mode, the copies and the steps come from arrayState, and the batch from batchState. The batch files are written from the Export dialog.

// The mode's choices on a phone or tablet, each with its glyph. The tile's word is the short name; the hint and the rest of the
// full name go in the option's title and accessible name.
const ARRAY_MODE_TILES: TileOption[] = [
 {value: 'linear', label: 'Linear', glyph: 'i-array-linear'},
 {value: 'radial', label: 'Radial', glyph: 'i-array-radial', hint: 'Around a point'},
 {value: 'along', label: 'Along', glyph: 'i-array-along', hint: 'Along a path'},
];

export function ArrayPanel() {
 const touch = useTouchLayout();
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const rows = useSyncExternalStore(stitchRowsState.subscribe, stitchRowsState.get);
 const fields = useSyncExternalStore(arrayState.subscribe, arrayState.get);
 const batch = useSyncExternalStore(batchState.subscribe, batchState.get);
 const radial = fields.mode === 'radial';
 const along = fields.mode === 'along';
 // Copies: 2 to 60, the range the array operation enforces (editOps.js). The steps and the total angle have no declared range,
 // so only a blank is refused.
 const count = useNumberInput(fields.count, text => {setArrayFields({count: text}); syncBatchInfo();}, {min: 2, max: 60}, {unit: ''});
 const stepX = useDecimalNumber(fields.stepX, text => setArrayFields({stepX: text}));
 const stepY = useDecimalNumber(fields.stepY, text => setArrayFields({stepY: text}));
 const angle = useDecimalNumber(fields.angle, text => setArrayFields({angle: text}), undefined, {unit: '°'});
  // The array fields as a form, then the batch export under its own heading.
  return (
   <Fold id="secArray" className="sec-fold" dataSec dataScope="object" hidden={layout.secArray} summary="Array">
    <div className="form-group">
     <FormSection>
      {touch
       ? <FormChoice id="arrMode" label={t('Mode')} options={ARRAY_MODE_TILES} value={fields.mode} onChange={v => setArrayMode(v as ArrayMode)} />
       : <FormSelect id="arrMode" label={t('Mode')} ariaLabel={t('Mode')} value={fields.mode} onChange={v => setArrayMode(v as ArrayMode)}>
        <option value="linear">{t('Linear')}</option>
        <option value="radial">{t('Radial (around a point)')}</option>
        <option value="along">{t('Along a path')}</option>
       </FormSelect>}
      <FormRow id="arrCountRow" label={t('Copies')} htmlFor="arrCount"
       note={count.note && <span className="clamp-note" role="status">{count.note}</span>}
       control={<input id="arrCount" type="text" inputMode="numeric" className="form-field" aria-label={t('Copies')} {...count.inputProps} />} />
     </FormSection>
     <FormSection>
      <FormNumberRow id="arrA" rowId="arrALabel" hidden={along} label={radial ? t('Center X') : t('Step X')} ariaLabel={radial ? t('Center X') : t('Step X')} field={stepX} step="1" />
      <FormNumberRow id="arrB" rowId="arrBLabel" hidden={along} label={radial ? t('Center Y') : t('Step Y')} ariaLabel={radial ? t('Center Y') : t('Step Y')} field={stepY} step="1" />
     </FormSection>
     <FormSection>
      <FormNumberRow id="arrAngle" rowId="arrAngleRow" hidden={rows.arrAngleRow} label={t('Total angle')} ariaLabel={t('Total angle')} hint="°" field={angle} step="15" />
     </FormSection>
    </div>
    <div className="form-group">
     <FormCommand id="arrBtn" label={t('Create array')} title={t('Linear and radial use the selected object; along-path needs the motif and the path selected')} onClick={() => createArray()} />
    </div>
    <div className="form-group">
     <FormSection>
      <FormGroup title={t('Batch')}>
      <FormFacts id="batchInfo" facts={[
       {name: t('Copies per hoop'), value: batch.hoops ? batch.perHoop : '—'},
       {name: t('Hoops'), value: batch.hoops ? batch.hoops : '—'},
      ]} />
      {!batch.hoops && <p className="form-hint" role="status">{t('The design does not fit in one hoop.')}</p>}
      <FormText id="batchNames" rowId="batchNamesRow" rows={3} label={t('One name per copy')} value={batch.names}
       onChange={text => {setBatchFields({names: text}); syncBatchInfo();}} />
      </FormGroup>
     </FormSection>
    </div>
   </Fold>
  );
}
