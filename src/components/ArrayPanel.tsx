import {useSyncExternalStore} from 'react';
import {layoutState} from '../layoutState.js';
import {stitchRowsState} from '../stitchRowsState.js';
import {arrayState, createArray, setArrayFields, setArrayMode} from '../arrayState.js';
import type {ArrayMode} from '../arrayState.js';
import {batchState, setBatchFields} from '../batchState.js';
import {exportBatch, syncBatchInfo} from '../batchExport.js';
import {useNumberInput} from './useNumberInput';
import {useDecimalNumber} from './useDecimalInput';
import {Fold} from './Fold';
import {FormCommand, FormNumberRow, FormRow, FormSection, FormSelect, FormText} from './FormControls';
import {useHoopInProperties} from './HoopFields';
import {t} from '../i18n.js';
// The array panel, rendered by React. Ids match the markup it replaced, because tests and the editor look them up by id.
// The mode, the copies and the steps come from arrayState, and the batch from batchState; the button actions edit the document.
// The batch formats, by the value the export reads and the label the list shows.
const BATCH_FORMATS: [string, string][] = [['jef', 'JEF'], ['vp3', 'VP3'], ['dst', 'DST'], ['sew', 'SEW'], ['exp', 'EXP'], ['pec', 'PEC'], ['pes', 'PES'], ['pes6', 'PES v6'], ['u01', 'U01'], ['xxx', 'XXX'], ['tbf', 'TBF']];

export function ArrayPanel() {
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
  const stacked = useHoopInProperties();
  if (stacked) {
   // Phones and tablets: the array fields as a form, then the batch export under its own heading.
   return (
    <Fold id="secArray" className="sec-fold" dataSec hidden={layout.secArray} summary="Array">
     <div className="form-group">
      <FormSection>
       <FormSelect id="arrMode" label={t('Mode')} ariaLabel={t('Mode')} value={fields.mode} onChange={v => setArrayMode(v as ArrayMode)}>
        <option value="linear">{t('Linear')}</option>
        <option value="radial">{t('Radial (around a point)')}</option>
        <option value="along">{t('Along a path')}</option>
       </FormSelect>
       <FormRow id="arrCountRow" label={t('Copies')} htmlFor="arrCount"
        note={count.note && <span className="clamp-note" role="status">{count.note}</span>}
        control={<input id="arrCount" type="text" inputMode="numeric" className="form-field" aria-label={t('Copies')} {...count.inputProps} />} />
      </FormSection>
      <FormSection caption={t('Measures in mm')}>
       <FormNumberRow id="arrA" rowId="arrALabel" hidden={along} label={radial ? t('Center X') : t('Step X')} ariaLabel={radial ? t('Center X') : t('Step X')} field={stepX} />
       <FormNumberRow id="arrB" rowId="arrBLabel" hidden={along} label={radial ? t('Center Y') : t('Step Y')} ariaLabel={radial ? t('Center Y') : t('Step Y')} field={stepY} />
      </FormSection>
      <FormSection>
       <FormNumberRow id="arrAngle" rowId="arrAngleRow" hidden={rows.arrAngleRow} label={t('Total angle (°)')} ariaLabel={t('Total angle (°)')} field={angle} />
      </FormSection>
     </div>
     <div className="form-group">
      <FormCommand id="arrBtn" label={t('Create array')} title={t('Linear and radial use the selected object; along-path needs the motif and the path selected')} onClick={() => createArray()} />
     </div>
     <div className="form-group">
      <FormSection caption={t('Batch')}>
       <p id="batchInfo" className="sel-hint">{batch.info}</p>
       <FormText id="batchNames" rowId="batchNamesRow" rows={1} label={t('Names')} placeholder={t('Empty: copies')} value={batch.names}
        onChange={text => {setBatchFields({names: text}); syncBatchInfo();}} />
       <FormSelect id="batchFormat" label={t('Batch format')} ariaLabel={t('Batch format')} value={batch.format} onChange={v => setBatchFields({format: v})}>
        {BATCH_FORMATS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
       </FormSelect>
      </FormSection>
     </div>
     <div className="form-group">
      <FormCommand id="batchExport" label={t('Export batch')} title={t('Name drop: names, one per line (each name replaces the lettering marked for name drop, or the first lettering if none is marked)')} onClick={() => void exportBatch()} />
     </div>
    </Fold>
   );
  }
 return (
  <Fold id="secArray" className="sec-fold" dataSec hidden={layout.secArray} summary="Array">
   <div className="tool-grid">
    <label>Mode<select id="arrMode" value={fields.mode} onChange={e => setArrayMode(e.target.value as ArrayMode)}>
     <option value="linear">Linear</option>
     <option value="radial">Radial (around a point)</option>
     <option value="along">Along a path</option>
    </select></label><span></span>
    <label>Copies (incl. original)<input id="arrCount" type="number" min="2" max="60" {...count.inputProps} />{count.note && <span className="clamp-note" role="status">{count.note}</span>}</label><span></span>
    <label>Batch format<select id="batchFormat" value={batch.format}
     onChange={e => setBatchFields({format: e.target.value})}>
     <option value="jef">JEF</option>
     <option value="vp3">VP3</option>
     <option value="dst">DST</option>
     <option value="sew">SEW</option>
     <option value="exp">EXP</option>
     <option value="pec">PEC</option>
     <option value="pes">PES</option>
     <option value="pes6">PES v6</option>
     <option value="u01">U01</option>
     <option value="xxx">XXX</option>
     <option value="tbf">TBF</option>
    </select></label><span></span>
    <p id="batchInfo" className="sel-hint" style={{gridColumn: '1 / -1'}}>{batch.info}</p>
    <label id="batchNamesRow" style={{gridColumn: '1 / -1'}}>Name drop: names, one per line (each name replaces the
     lettering marked for name drop, or the first lettering if none is marked)
     <textarea id="batchNames" rows={3} style={{width: '100%'}} placeholder="Empty: copies"
      value={batch.names} onChange={e => {setBatchFields({names: e.target.value}); syncBatchInfo();}} />
    </label>
    <button id="batchExport" type="button" style={{gridColumn: '1 / -1'}} onClick={() => void exportBatch()}>
     Export batch
    </button>
    <label id="arrALabel" hidden={along}>{radial ? 'Center X (mm)' : 'Step X (mm)'}
     <input id="arrA" type="text" inputMode="decimal" step="1" {...stepX.inputProps} />{stepX.note && <span className="clamp-note" role="status">{stepX.note}</span>}
    </label>
    <label id="arrBLabel" hidden={along}>{radial ? 'Center Y (mm)' : 'Step Y (mm)'}
     <input id="arrB" type="text" inputMode="decimal" step="1" {...stepY.inputProps} />{stepY.note && <span className="clamp-note" role="status">{stepY.note}</span>}
    </label>
    <label id="arrAngleRow" hidden={rows.arrAngleRow}>Total angle (°)
     <input id="arrAngle" type="text" inputMode="decimal" step="15" {...angle.inputProps} />{angle.note && <span className="clamp-note" role="status">{angle.note}</span>}
    </label><span></span>
   </div>
   <div className="btn-row">
    <button id="arrBtn" onClick={() => createArray()}
     title="Linear and radial use the selected object; along-path needs the motif and the path selected">Create array</button>
   </div>
  </Fold>
 );
}
