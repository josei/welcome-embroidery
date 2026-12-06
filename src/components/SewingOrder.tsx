import {layoutState} from '../layoutState.js';
import {useSyncExternalStore} from 'react';
import {moveSelection, sortByColour} from '../sewingOrder.js';
import {Fold} from './Fold';
import {FormButtonPair, FormCommand} from './FormControls';
import {useHoopInProperties} from './HoopFields';
import {t} from '../i18n.js';
// The sewing order panel, rendered by React. Ids match the markup it replaced, because the keyboard shortcuts and the
// context menu act on the same ids; each button moves the selection through the document or sorts it by colour.
export function SewingOrder() {
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const stacked = useHoopInProperties();
 if (stacked) {
  // Phones and tablets: two pairs of moves and the sort, as the form's command rows.
  return (
   <Fold id="secOrder" className="sec-fold" dataSec hidden={layout.secOrder} summary={t('Sewing order')}>
    <div className="form-group">
     <FormButtonPair
      first={{id: 'ordBackward', label: t('Earlier'), title: t('Sew earlier'), onClick: () => moveSelection('backward')}}
      second={{id: 'ordForward', label: t('Later'), title: t('Sew later'), onClick: () => moveSelection('forward')}}
     />
     <FormButtonPair
      first={{id: 'ordBack', label: t('To back'), title: t('Sew first'), onClick: () => moveSelection('back')}}
      second={{id: 'ordFront', label: t('To front'), title: t('Sew last'), onClick: () => moveSelection('front')}}
     />
     <FormCommand id="ordSort" label={t('Sort by color')} title={t('Group objects by thread color to minimize color changes')} onClick={() => sortByColour()} />
    </div>
   </Fold>
  );
 }
 return (
  <Fold id="secOrder" className="sec-fold" dataSec hidden={layout.secOrder} summary="Sewing order">
   <div className="btn-row">
    <button id="ordBack" title="Sew first" onClick={() => moveSelection('back')}>To back</button>
    <button id="ordBackward" title="Sew earlier" onClick={() => moveSelection('backward')}>Earlier</button>
    <button id="ordForward" title="Sew later" onClick={() => moveSelection('forward')}>Later</button>
    <button id="ordFront" title="Sew last" onClick={() => moveSelection('front')}>To front</button>
    <button id="ordSort" title="Group objects by thread color to minimize color changes" onClick={() => sortByColour()}>
     Sort by color
    </button>
   </div>
  </Fold>
 );
}
