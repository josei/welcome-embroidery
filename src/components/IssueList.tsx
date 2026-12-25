import {t} from '../i18n.js';
import {sewTipActions} from '../sewTipsState';
import type {IssueItem} from '../statusState';
import {FormButtonPair, FormCommand} from './FormControls';

// The issues and sewing tips as one list, drawn the same on the phone's Avisos dialog and on the tablet and desktop card. Each row
// is the desktop's glyph for it, then its message, then the actions that clear it: a Corregir and Ignorar pair when the tip has a
// fix, and one full-width Ignorar otherwise. A row with no tip has no action, because there is nothing to ignore.
export function IssueList({id, items}: {id?: string; items: IssueItem[]}) {
 return (
  <ul id={id} className="issue-list" data-issue-list>
   {items.map((item, i) => (
    <li key={item.key ?? i} className="issue-row">
     <svg className={item.issue ? 'icon issue-glyph issue' : 'icon issue-glyph tip'} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={item.issue ? '#i-issues' : '#i-tip'} />
     </svg>
     <div className="issue-body">
      <p>{item.message}</p>
      {item.key !== null && <IssueActions itemKey={item.key} canFix={item.canFix} />}
     </div>
    </li>
   ))}
  </ul>
 );
}

function IssueActions({itemKey, canFix}: {itemKey: string; canFix: boolean}) {
 const ignore = () => sewTipActions.ignore(itemKey);
 if (!canFix) return <FormCommand className="tip-ignore" label={t('Ignore')} onClick={ignore} />;
 return (
  <FormButtonPair
   first={{className: 'tip-fix', label: t('Fix tip'), onClick: () => sewTipActions.fix(itemKey)}}
   second={{className: 'tip-ignore', label: t('Ignore'), onClick: ignore}}
  />
 );
}
