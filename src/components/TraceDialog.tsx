import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {useModalDialog} from './useModalDialog';
import {useNumberInput} from './useNumberInput';
import {CloseButton} from './CloseButton';
import {FormNumberRow, FormRow, FormSelect, FormToggle} from './FormControls';
import {useDecimalNumber} from './useDecimalInput';
import {setTraceDialogOpen, traceDialogState} from '../traceDialogState.js';
import {tracePicture} from '../traceCommands.js';
import {t} from '../i18n.js';
// The Vectorize a picture dialog, rendered by React. Its button opens it through traceDialogState; the choices stay as they
// were left, and the status line shows what happened to the last picture. Its fields are the product's form rows.
export function TraceDialog() {
 const open = useSyncExternalStore(traceDialogState.subscribe, traceDialogState.get);
 const [mode, setMode] = useState<'regions' | 'lines'>('regions');
 const [info, setInfo] = useState('');
 const dialog = useRef<HTMLDialogElement>(null);
 const file = useRef<HTMLInputElement>(null);
 const [pictureName, setPictureName] = useState('');
 const [colorsText, setColorsText] = useState('6');
 const colorsField = useNumberInput(colorsText, setColorsText, {min: 2, max: 16}, {unit: ''});
 const [detail, setDetail] = useState('0.5');
 const [widthText, setWidthText] = useState('60');
 const widthField = useDecimalNumber(widthText, setWidthText, {min: 10, max: 200});
 const [background, setBackground] = useState(true);
 useModalDialog(dialog, open);
 useEffect(() => {
  if (open) setInfo('');
 }, [open]);
 async function trace() {
  const picture = file.current?.files?.[0];
  if (!picture) {
   setInfo(t('Choose a picture first.'));
   return;
  }
  setInfo(t('Tracing…'));
  try {
   const result = await tracePicture(picture, {
    mode,
    colors: Number(colorsText),
    detail: Number(detail) || .5,
    widthMm: Number(widthText),
    background,
   });
   setInfo(result.info);
   if (result.done) setTraceDialogOpen(false);
  } catch (error) {
   setInfo((error as Error).message || t('That picture could not be read.'));
  }
 }
 const lines = mode === 'lines';
 return (
  <dialog id="traceDialog" ref={dialog} onClose={() => setTraceDialogOpen(false)}>
   <form method="dialog" noValidate>
    <div className="dialog-head">
     <h2>{t('Trace a picture')}</h2>
     <CloseButton onClick={() => setTraceDialogOpen(false)} />
    </div>
    <FormRow label={t('Picture')} htmlFor="traceFile" control={
     <label className="form-file">
      <input id="traceFile" ref={file} type="file" accept="image/*" className="sr-only"
       onChange={e => setPictureName(e.target.files?.[0]?.name ?? '')} />
      <span className="form-file-button">{t('Choose file')}</span>
      <span className="form-file-name" title={pictureName || t('No file')}>{pictureName || t('No file')}</span>
     </label>
    } />
    <FormSelect id="traceMode" label={t('Mode')} ariaLabel={t('Mode')} value={mode}
     onChange={v => setMode(v === 'lines' ? 'lines' : 'regions')}>
     <option value="regions">{t('Regions')}</option>
     <option value="lines">{t('Line art')}</option>
    </FormSelect>
    <FormRow id="traceColorsRow" hidden={lines} label={t('Colors')} htmlFor="traceColors" control={<>
     <input id="traceColors" type="number" className="form-field" min="2" max="16" {...colorsField.inputProps} />
     {colorsField.note && <span className="clamp-note" role="status">{colorsField.note}</span>}
    </>} />
    <FormSelect id="traceDetail" label={t('Detail')} ariaLabel={t('Detail')} value={detail} onChange={setDetail}>
     <option value="0.3">{t('Fine')}</option>
     <option value="0.5">{t('Normal')}</option>
     <option value="1.2">{t('Smooth')}</option>
    </FormSelect>
    <FormNumberRow id="traceWidth" label={t('Width')} ariaLabel={t('Width')} field={widthField}
     suffix="mm" title={t('Width in mm')} />
    <FormToggle id="traceBg" rowId="traceBgRow" hidden={lines} label={t('Skip background')} checked={background}
     onChange={setBackground} />
    <p id="traceInfo" role="status">{info}</p>
    <div className="dialog-actions">
     <button type="button" id="traceGo" onClick={() => void trace()}>{t('Vectorize image')}</button>
    </div>
   </form>
  </dialog>
 );
}
