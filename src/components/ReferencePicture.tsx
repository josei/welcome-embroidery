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
import {FormButtonPair, FormCommand, FormNumberRow, FormRow, FormSection, FormToggle, unitCaption} from './FormControls';
// The reference image panel, rendered by React. Ids match the markup it replaced; the picture itself is ReferenceLayer.
// It is a form: the opacity slider, the two switches, the position fields, then the commands.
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
  const choosePicture = () => file.current?.click();
  return (
    <Fold id="secRef" className="sec-fold" open={fields.refOpen} onToggle={open => setReferenceFields({refOpen: open})} summary={t('Reference image')}>
      <input id="refFile" ref={file} type="file" accept="image/*" hidden onChange={pickFile} />
      {ref ? (
        <div id="refControls">
          <FormRow
            label={t('Opacity')}
            htmlFor="refOpacity"
            note={<span className="field-range">%</span>}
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
          <FormSection caption={unitCaption('Position')}>
            <FormNumberRow id="refX" label="X" ariaLabel="X" field={refX} step="0.5" />
            <FormNumberRow id="refY" label="Y" ariaLabel="Y" field={refY} step="0.5" />
            <FormNumberRow id="refW" label={t('Width')} ariaLabel={t('Width')} field={refW} step="0.5" />
            <FormNumberRow id="refH" label={t('Height')} ariaLabel={t('Height')} field={refH} step="0.5" />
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
          <FormSection>
            <FormButtonPair
              first={{id: 'refLoad', label: t('Replace picture…'), onClick: choosePicture}}
              second={{id: 'refRemove', label: t('Remove'), onClick: () => removeReference()}}
            />
          </FormSection>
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
