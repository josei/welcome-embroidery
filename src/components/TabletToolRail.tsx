// The tablet's tool rail: the desktop's tools in the desktop's order, each drawn as the phone's ChromeTile with its word.
// It holds the same commands and names as the desktop rail (EditorLayout), so only the tile differs.
import {useSyncExternalStore} from 'react';
import {toolActions} from '../toolMode.js';
import {inputMode} from '../inputMode.js';
import {shortcutFor} from '../shortcutTable.js';
import {t} from '../i18n.js';
import {ChromeTile} from './ChromeTile';
import {PhotoStitch} from './PhotoStitch';
import {addShape, pathTile, useEditingText, useTool} from './ContextBar';

export function TabletToolRail({onTrace}: {onTrace: () => void}) {
 const current = useTool();
 const editingText = useEditingText();
 const touch = useSyncExternalStore(inputMode.subscribe, inputMode.get) === 'touch';
 const path = pathTile(current, touch);
 const selectOn = current === 'select' && !editingText;
 const drawTile = (tool: 'line' | 'measure' | 'polygon' | 'star' | 'pen', id: string, icon: string, label: string, tip: string) => (
  <ChromeTile id={id} icon={icon} label={label} name={tip} selected={current === tool} pressed={current === tool}
   onClick={() => toolActions.press(tool)} />
 );
 return (
  <div className="tool-rail tablet-rail" role="toolbar" aria-label={t('Tools')}>
   <ChromeTile id="select" icon="select" label={t('Select')} name={t('Select ({shortcut})', {shortcut: shortcutFor('select')})}
    selected={selectOn} pressed={selectOn} onClick={() => toolActions.press('select')} />
   <ChromeTile id="rect" icon="rect" label={t('Rectangle')} name={t('Rectangle')} title={t('Add rectangle ({shortcut})', {shortcut: shortcutFor('rect')})}
    onClick={event => addShape('rect', event.detail === 0)} />
   <ChromeTile id="ellipse" icon="ellipse" label={t('Ellipse')} name={t('Ellipse')} title={t('Add ellipse ({shortcut})', {shortcut: shortcutFor('ellipse')})}
    onClick={event => addShape('ellipse', event.detail === 0)} />
   <ChromeTile id="path" icon="path" label={path.word} name={path.word} title={path.title} selected={current === 'path'} pressed={current === 'path'}
    onClick={() => toolActions.press('path')} />
   <ChromeTile id="letter" icon="text" label={t('Text')} name={t('Text')} title={t('Add lettering ({shortcut})', {shortcut: shortcutFor('letter')})}
    selected={editingText} pressed={editingText} onClick={event => addShape('text', event.detail === 0)} />
   {drawTile('line', 'line', 'line', t('Line'), t('Line ({shortcut}, drag)', {shortcut: shortcutFor('line')}))}
   {drawTile('measure', 'measure', 'measure', t('Measure'), t('Measure ({shortcut})', {shortcut: shortcutFor('measure')}))}
   {drawTile('polygon', 'polygon', 'polygon', t('Polygon'), t('Polygon ({shortcut}, drag from center)', {shortcut: shortcutFor('polygon')}))}
   {drawTile('star', 'star', 'star', t('Star'), t('Star ({shortcut}, drag from center)', {shortcut: shortcutFor('star')}))}
   <ChromeTile id="traceBtn" icon="trace" label={t('Trace')} name={t('Trace')} title="Trace a picture into filled shapes" onClick={onTrace} />
   <PhotoStitch tile />
   {drawTile('pen', 'pen', 'pen', t('Pen'), t('Pen with curves ({shortcut}, drag for handles)', {shortcut: shortcutFor('pen')}))}
  </div>
 );
}
