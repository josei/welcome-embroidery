import {useSyncExternalStore} from 'react';
import {hoopActions, hoopState} from '../hoopState.js';
import {useDecimalNumber} from './useDecimalInput';
import {HOOP_SIDE_RANGE} from '../fieldRanges.js';
import {FormAction, FormRow, FormSection, FormSelect, unitCaption} from './FormControls';
import {t} from '../i18n.js';

// The stacked layout, where Layers and Properties panels stack: the same condition styles.css uses for them.
export const STACKED_LAYOUT_QUERY = '(max-width: 900px), (max-height: 500px) and (pointer: coarse)';
function subscribeStacked(onChange: () => void) {
 const query = window.matchMedia(STACKED_LAYOUT_QUERY);
 query.addEventListener('change', onChange);
 return () => query.removeEventListener('change', onChange);
}
/** Whether the layout is stacked (phone and tablet), where the design summary is drawn as form rows. */
export function useHoopInProperties(): boolean {
 return useSyncExternalStore(subscribeStacked, () => window.matchMedia(STACKED_LAYOUT_QUERY).matches);
}

// The hoop size and rotation, in the Document section of Properties (shown when nothing is selected). Ids and labels match
// the markup app.js wires them to, so the keyboard shortcuts and tests address them.
export function HoopFields() {
 const hoop = useSyncExternalStore(hoopState.subscribe, hoopState.get);
 const width = useDecimalNumber(hoop.hoopW, text => hoopActions.commit('hoopW', text), HOOP_SIDE_RANGE);
 const height = useDecimalNumber(hoop.hoopH, text => hoopActions.commit('hoopH', text), HOOP_SIDE_RANGE);
 // The unit is shown once, in the section caption, so the rows name only the dimension.
 return (
  <div className="form-group hoop-form">
   <FormSection caption={unitCaption('Hoop')}>
    <FormSelect id="hoopPreset" label={t('Hoop')} ariaLabel={t('Hoop preset')} value={hoop.preset} onChange={hoopActions.preset}
     title="Hoop presets: 110 × 110 mm, 4×4 in, 5×7 in and 6×10 in">
     {/* The caption above names the unit, so the presets show their sizes without repeating it. */}
     <option value="custom">Custom</option><option value="110x110">110 × 110</option><option value="4x4in">4×4 in</option>
     <option value="5x7in">5×7 in</option><option value="6x10in">6×10 in</option>
    </FormSelect>
    {/* An empty action slot keeps Ancho's field as wide as Alto's, which has the rotate action beside it. */}
    <FormRow label={t('Width')} htmlFor="hoopW" note={width.note && <span className="clamp-note" role="status">{width.note}</span>}
     action={<span aria-hidden="true" />}
     control={<input id="hoopW" type="text" inputMode="decimal" className="form-field" aria-label={t('Hoop width (mm)')} {...width.inputProps} />} />
    <FormRow label={t('Height')} htmlFor="hoopH" note={height.note && <span className="clamp-note" role="status">{height.note}</span>}
     action={<FormAction id="hoopRotate" name={t('Rotate hoop')} glyph="i-hoop-rotate" onClick={() => hoopActions.rotate()} />}
     control={<input id="hoopH" type="text" inputMode="decimal" className="form-field" aria-label={t('Hoop height (mm)')} {...height.inputProps} />} />
   </FormSection>
  </div>
 );
}
