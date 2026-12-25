import {useSyncExternalStore} from 'react';
import {t} from '../i18n.js';
import {selectionState} from '../selectionState.js';
import {statusState} from '../statusState.js';
import {IssueList} from './IssueList';

// The issues and sewing tips card under the selection heading. It lists the rows of the issues list that belong to the selected
// objects, at most four, so the card and the phone's Avisos dialog give the same wording for a problem. Its heading is Avisos when
// a row is a problem, and Consejos de bordado when it holds tips alone. Ids match the markup it replaced, because the tests and styles use them.
export function TipCard() {
 const s = useSyncExternalStore(statusState.subscribe, statusState.get);
 const selection = useSyncExternalStore(selectionState.subscribe, selectionState.get);
 const items = s.issuesItems.filter(item => selection.multi.has(item.id)).slice(0, 4);
 const heading = items.some(item => item.issue) ? t('Issues') : t('Sewing tips');
 return (
  <div id="sewTips" className="sew-tips" role="status" hidden={items.length === 0}>
   {items.length > 0 && <b>{heading}</b>}
   <IssueList items={items} />
  </div>
 );
}
