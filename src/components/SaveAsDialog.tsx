import {useRef, useSyncExternalStore} from 'react';
import {useModalDialog} from './useModalDialog';
import {CloseButton} from './CloseButton';
import {FormText} from './FormControls';
import {saveAsDownload} from '../projectIO.js';
import {saveState, setSave} from '../saveState.js';
import {t} from '../i18n.js';
// The Save As name prompt for browsers without a file picker. Their download cannot ask for a name, so the name typed here
// becomes the download's file name. It opens through saveState, which projectSaveAs sets.
export function SaveAsDialog() {
 const {saveAsOpen, saveAsName} = useSyncExternalStore(saveState.subscribe, saveState.get);
 const ref = useRef<HTMLDialogElement>(null);
 useModalDialog(ref, saveAsOpen);
 return (
  <dialog id="saveAsDialog" ref={ref} onClose={() => setSave({saveAsOpen: false})}>
   <form onSubmit={e => { e.preventDefault(); saveAsDownload(saveAsName); }}>
    <div className="dialog-head">
     <h2>{t('Save As')}</h2>
     <CloseButton onClick={() => setSave({saveAsOpen: false})} />
    </div>
    <FormText id="saveAsName" label={t('File name')} value={saveAsName} onChange={v => setSave({saveAsName: v})} />
    <div className="dialog-actions form-row">
     <span className="form-label" aria-hidden="true" />
     <button type="submit" id="saveAsConfirm" className="dialog-primary">{t('Save')}</button>
    </div>
   </form>
  </dialog>
 );
}
