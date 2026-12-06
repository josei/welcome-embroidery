import {useRef, useSyncExternalStore} from 'react';
import type {ChangeEvent} from 'react';
import {documentState} from '../documentState.js';
import {referenceFieldsState, setReferenceFields} from '../referenceFieldsState.js';
import {interactionState} from '../interactionState.js';
import {t} from '../i18n.js';
import {
  chooseReference,
  commitReferenceField,
  commitReferenceOpacity,
  fitReference,
  loadReference,
  previewReferenceOpacity,
  removeReference,
  toggleReferenceMove,
} from '../referencePicture.js';
import {useDecimalNumber} from './useDecimalInput';
import {Fold} from './Fold';
import {FormButtonPair, FormCommand, FormNumberRow, FormRow, FormSection, FormToggle} from './FormControls';
import {useHoopInProperties} from './HoopFields';
// The reference image panel, rendered by React. Ids match the markup it replaced; the picture itself is ReferenceLayer.
// On phones and tablets it is a form: the opacity slider, the two switches, the position fields, then the commands.
export function ReferencePicture() {
  const {doc} = useSyncExternalStore(documentState.subscribe, documentState.get);
  const fields = useSyncExternalStore(referenceFieldsState.subscribe, referenceFieldsState.get);
  const interaction = useSyncExternalStore(interactionState.subscribe, interactionState.get);
  const file = useRef<HTMLInputElement>(null);
  const ref = doc.reference;
  const refX = useDecimalNumber(fields.refX, (text: string) => commitReferenceField('refX', text), {min: -2000, max: 2000});
  const refY = useDecimalNumber(fields.refY, (text: string) => commitReferenceField('refY', text), {min: -2000, max: 2000});
  const refW = useDecimalNumber(fields.refW, (text: string) => commitReferenceField('refW', text), {min: 1, max: 4000});
  const refH = useDecimalNumber(fields.refH, (text: string) => commitReferenceField('refH', text), {min: 1, max: 4000});
  const pickFile = (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = '';
    if (chosen) void loadReference(chosen);
  };
  const stacked = useHoopInProperties();
  if (stacked) {
    const choosePicture = () => file.current?.click();
    return (
      <Fold id="secRef" className="sec-fold" open={fields.refOpen} onToggle={open => setReferenceFields({refOpen: open})} summary={t('Reference image')}>
        <input id="refFile" ref={file} type="file" accept="image/*" hidden onChange={pickFile} />
        {ref ? (
          <div id="refControls">
            <FormRow
              label={t('Opacity (%)')}
              htmlFor="refOpacity"
              control={
                <input
                  id="refOpacity"
                  type="range"
                  className="form-range"
                  min="5"
                  max="100"
                  step="5"
                  value={Math.round(fields.refOpacity * 100)}
                  onInput={e => previewReferenceOpacity(Number(e.currentTarget.value))}
                  onPointerUp={e => commitReferenceOpacity(Number(e.currentTarget.value))}
                  onKeyUp={e => commitReferenceOpacity(Number(e.currentTarget.value))}
                  onBlur={e => commitReferenceOpacity(Number(e.currentTarget.value))}
                />
              }
            />
            <FormToggle id="refVisible" label={t('Show the picture')} checked={fields.refVisible} onChange={checked => chooseReference('refVisible', checked)} />
            <FormToggle id="refLocked" label={t('Lock its position')} checked={fields.refLocked} onChange={checked => chooseReference('refLocked', checked)} />
            <FormSection caption={t('Measures in mm')}>
              <FormNumberRow id="refX" label="X" ariaLabel="X" field={refX} />
              <FormNumberRow id="refY" label="Y" ariaLabel="Y" field={refY} />
              <FormNumberRow id="refW" label={t('Width')} ariaLabel={t('Width')} field={refW} />
              <FormNumberRow id="refH" label={t('Height')} ariaLabel={t('Height')} field={refH} />
            </FormSection>
            {/* The two full-row commands stack in a group, so they keep the group's gap between them. */}
            <div className="form-group">
              <FormCommand id="refFit" label={t('Fit to hoop')} onClick={() => fitReference()} />
              <FormCommand
                id="refMove"
                label={t('Move on canvas')}
                title={t('Drag the picture on the canvas to position it')}
                disabled={fields.refLocked}
                pressed={interaction.refMoving}
                onClick={() => toggleReferenceMove()}
              />
            </div>
            <FormButtonPair
              first={{id: 'refLoad', label: t('Replace picture…'), onClick: choosePicture}}
              second={{id: 'refRemove', label: t('Remove'), onClick: () => removeReference()}}
            />
          </div>
        ) : (
          <div className="form-section">
            <p id="refEmpty" className="form-caption">
              {t('Load a picture to draw over: it is shown under your shapes (never sewn), so you can trace it by hand with the drawing tools.')}
            </p>
            <FormCommand id="refLoad" label={t('Load picture…')} onClick={choosePicture} />
          </div>
        )}
      </Fold>
    );
  }
  return (
    <Fold
      id="secRef"
      className="sec-fold"
      open={fields.refOpen}
      onToggle={open => setReferenceFields({refOpen: open})}
      summary={t('Reference image')}
    >
      <p id="refEmpty" className="sel-hint" hidden={Boolean(ref)}>
        Load a picture to draw over: it is shown under your shapes (never sewn), so you can trace it by hand with the drawing tools.
      </p>
      <input id="refFile" ref={file} type="file" accept="image/*" hidden onChange={pickFile} />
      <div className="btn-row">
        <button type="button" id="refLoad" onClick={() => file.current?.click()}>{t(ref ? 'Replace picture…' : 'Load picture…')}</button>
        <button type="button" id="refRemove" hidden={!ref} onClick={() => removeReference()}>Remove</button>
      </div>
      <div id="refControls" hidden={!ref}>
        <label>
          Opacity (%)
          <input
            id="refOpacity"
            type="range"
            min="5"
            max="100"
            step="5"
            value={Math.round(fields.refOpacity * 100)}
            onInput={e => previewReferenceOpacity(Number(e.currentTarget.value))}
            onPointerUp={e => commitReferenceOpacity(Number(e.currentTarget.value))}
            onKeyUp={e => commitReferenceOpacity(Number(e.currentTarget.value))}
            onBlur={e => commitReferenceOpacity(Number(e.currentTarget.value))}
          />
        </label>
        <label>
          Show the picture
          <input id="refVisible" type="checkbox" checked={fields.refVisible} onChange={e => chooseReference('refVisible', e.target.checked)} />
        </label>
        <label>
          Lock its position
          <input id="refLocked" type="checkbox" checked={fields.refLocked} onChange={e => chooseReference('refLocked', e.target.checked)} />
        </label>
        <div className="xywh">
          <label>X<input id="refX" type="text" inputMode="decimal" step="0.5" {...refX.inputProps} />{refX.note && <span className="clamp-note" role="status">{refX.note}</span>}</label>
          <label>Y<input id="refY" type="text" inputMode="decimal" step="0.5" {...refY.inputProps} />{refY.note && <span className="clamp-note" role="status">{refY.note}</span>}</label>
          <label>W<input id="refW" type="text" inputMode="decimal" min="1" step="0.5" {...refW.inputProps} />{refW.note && <span className="clamp-note" role="status">{refW.note}</span>}</label>
          <label>H<input id="refH" type="text" inputMode="decimal" min="1" step="0.5" {...refH.inputProps} />{refH.note && <span className="clamp-note" role="status">{refH.note}</span>}</label>
        </div>
        <div className="btn-row">
          <button type="button" id="refFit" onClick={() => fitReference()}>Fit to hoop</button>
          <button
            type="button"
            id="refMove"
            title="Drag the picture on the canvas to position it"
            disabled={fields.refLocked}
            className={interaction.refMoving ? 'armed' : undefined}
            onClick={() => toggleReferenceMove()}
          >
            Move on canvas
          </button>
        </div>
      </div>
    </Fold>
  );
}
