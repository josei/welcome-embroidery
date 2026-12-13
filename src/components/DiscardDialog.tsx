import {useEffect, useRef, useSyncExternalStore} from 'react';
import {useModalDialog} from './useModalDialog';
import {CloseButton} from './CloseButton';
import {FormButtonPair} from './FormControls';
import {answerDiscard, discardState} from '../discardState.js';
import {t} from '../i18n.js';
// The discard dialog: Save or Discard before unsaved objects are replaced, or close it with the × (Escape does the same). It
// opens through discardState. Closing is Cancel, and focus starts on Save so Discard is never the one Enter presses by accident.
export function DiscardDialog() {
 const {open, name, objects, minutes, notice} = useSyncExternalStore(discardState.subscribe, discardState.get);
 const ref = useRef<HTMLDialogElement>(null);
 useModalDialog(ref, open);
 useEffect(() => {
  if (open) ref.current?.querySelector<HTMLButtonElement>('#discardSave')?.focus();
 }, [open]);
 const count = objects === 1 ? t('1 object') : t('{n} objects', {n: objects});
 const question = minutes === null
  ? t('Discard {objects} from «{name}»?', {objects: count, name: t(name)})
  : t('Discard {objects} from «{name}», edited {m} min ago?', {objects: count, name: t(name), m: minutes});
 return (
  <dialog id="discardDialog" ref={ref} aria-labelledby="discardTitle" onCancel={e => { e.preventDefault(); answerDiscard('cancel'); }}>
   <form method="dialog" onSubmit={e => e.preventDefault()}>
    <div className="dialog-head">
     <h2 id="discardTitle">{t('Unsaved changes')}</h2>
     <CloseButton onClick={() => answerDiscard('cancel')} />
    </div>
    <p id="discardInfo" className="dlg-note">{question}</p>
    {notice && <p id="discardNotice" className="dlg-note" role="status">{notice}</p>}
    <FormButtonPair
     id="discardActions"
     first={{id: 'discardDiscard', label: t('Discard'), onClick: () => answerDiscard('discard')}}
     second={{id: 'discardSave', label: t('Save'), onClick: () => answerDiscard('save')}}
    />
   </form>
  </dialog>
 );
}
