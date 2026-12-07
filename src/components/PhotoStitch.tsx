import {useRef} from 'react';
import {t} from '../i18n.js';
import {addPhoto} from '../photoCommands.js';
import {ChromeTile} from './ChromeTile';
// The Photo stitch button on the tool rail and the picture input it opens. The picture is read by photoCommands.
// A tablet's rail draws it as a phone tile (`tile`); the desktop keeps the icon button.
export function PhotoStitch({tile = false}: {tile?: boolean}) {
 const input = useRef<HTMLInputElement>(null);
 const open = () => input.current?.click();
 return (
  <>
   {tile ? (
    <ChromeTile id="photo" icon="photo" label={t('Photo')} name={t('Photo')} title="Photo stitch from a picture" onClick={open} />
   ) : (
   <button
    className="icon-button chrome-state"
    id="photo"
    aria-label="Photo stitch from a picture"
    title="Photo stitch from a picture"
    data-tooltip="Photo stitch from a picture"
    onClick={open}
   >
    <svg className="icon"><use href="#i-photo" /></svg><span className="rail-label">{t('Photo')}</span>
   </button>
   )}
   <input
    id="photoFile"
    ref={input}
    type="file"
    accept="image/*"
    hidden
    onChange={event => {
     const file = event.target.files?.[0];
     event.target.value = '';
     if (file) void addPhoto(file);
    }}
   />
  </>
 );
}
