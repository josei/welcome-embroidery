// @ts-check
// The editor view: creates the canvas, draws the document and its controls, and keeps the stores the React inspector
// and simulation read in step with the document. app.js calls render after every change.
import {documentNow} from './documentState.js';

/** An imported layer's canvas count is the count the export the dialog picked writes, so the status line matches the file the user gets. @param {any} plan */
function inspectorPlan(plan) {
  if (!plan?.planned) return plan;
  const {format} = exportFormatState.get();
  const count = exportedStitchCount(plan, format, documentNow().doc);
  return count === null ? plan : {...plan, count, exportFormat: format === 'pes6' ? 'PES v6' : format.toUpperCase()};
}
import {selState, setSelection} from './selectionState.js';
import {selectedObject, orderedIds, selectIds} from './selectionCommands.js';
import {syncInspector} from './inspector.js';
import {syncStitchPanel} from './stitchPanel.js';
import {syncBatchInfo} from './batchExport.js';
import {kickFontLoads, letteringTextFont, ensureFontLoaded, fitHeight} from './letteringFonts.js';
import {sewingTips, sewingTipsAll, rememberSewTips} from './sewingTips.js';
import {setStatus, statusActions} from './statusState.js';
import {issueObjectIds} from './statusCount.js';
import {setZoomPercent, configureZoom} from './zoomState.js';
import {createCanvas} from './canvas.js';
import {menuItems, configureContextMenu} from './contextMenu.js';
import {configureCanvasText, enterEdit} from './canvasText.js';
import {configureStitchPanel} from './stitchPanel.js';
import {configureReference} from './referencePicture.js';
import {toolMode} from './toolMode.js';
import {pivotState} from './pivotState.js';
import {knifeState} from './knifeState.js';
import {measureState} from './measureState.js';
import {editModeNow, setEditMode} from './editModeState.js';
import {openPropertiesAfterStitchesPick} from './phoneSheetState.js';
import {gridSnapState} from './gridSnapState.js';
import {gridState} from './gridState.js';
import {setTransformFields} from './transformState.js';
import {getPlan, getCompileError, compileNow} from './compileService.js';
import {exportedStitchCount, exportedObjectCounts} from './exportedCount.js';
import {setSewingCounts} from './sewingCountsState.js';
import {exportFormatState} from './exportFormatState.js';
import {renderSimulation} from './simulation.js';
import {copyStyle, pasteStyle} from './styleClipboard.js';
import {edit} from './documentCommands.js';
import {editor} from './editorContext.js';
import {toolHint, clearToolHints} from './editorChrome.js';
import {lang} from './i18n.js';
import {formatNumber} from './decimalText.js';

/** Sends the plan and the sewing tips to the inspector. Also run when the export format changes, since an imported layer's count follows it. @returns {any} the sewing tips */
function syncInspectorNow() {
  const tips = sewingTips();
  const plan = getPlan();
  if (plan?.planned) setSewingCounts(exportedObjectCounts(plan, exportFormatState.get().format, documentNow().doc));
  syncInspector({plan: inspectorPlan(getPlan()), compileError: getCompileError(), tips, allTips: sewingTipsAll()});
  return tips;
}

/** Draws everything that depends on the document or the plan. */
export function render() {
  syncBatchInfo();
  kickFontLoads();
  const selected = selState().selected;
  if (selected && !documentNow().doc.objects.some((/** @type {any} */ object) => object.id === selected)) setSelection({selected: null});
  setSelection(
    {multi:
    new Set([...selState().multi].filter((/** @type {string} */ id) => documentNow().doc.objects.some((/** @type {any} */ object) => object.id === id)))});
  const primary = selState().selected;
  if (primary && !selState().multi.has(primary)) setSelection({multi: new Set([primary])});
  else if (!primary && selState().multi.size) setSelection({selected: [...selState().multi][0]});
  const selNode = selState().selNode;
  if (selNode !== null && !(/** @type {any} */ (selectedObject())?.points?.[selNode])) setSelection({selNode: null});
  {
    const points = /** @type {any} */ (selectedObject())?.points;
    const nodes = selState().selNodes;
    setSelection({selNodes: new Set([...nodes].filter((/** @type {number} */ i) => points?.[i]))});
  }
  const canvas = editor.canvas;
  canvas?.drawScene();
  canvas?.drawControls();
  const tips = syncInspectorNow();
  rememberSewTips(tips);
  syncStitchPanel();
  renderSimulation();
  canvas?.refresh();
}

/** Creates the canvas and wires its tools, context menu, text editor, reference layer and stitch panel. */
export function mountCanvas() {
  // The status line and inspector count follow the export format, so re-sync them when it changes (no edit or reload needed).
  exportFormatState.subscribe(() => syncInspectorNow());
  const canvas = createCanvas({
    svg: document.getElementById('art'),
    container: document.querySelector('.canvas'),
    overlay: document.getElementById('overlay'),
    doc: () => documentNow().doc,
    ids: orderedIds,
    tool: () => toolMode.get(),
    pivot: () => pivotState.get().pivot,
    knife: () => knifeState.get(),
    measure: () => measureState.get(),
    pickPivot: (/** @type {any} */ point) => {
      if (!pivotState.get().picking) return false;
      pivotState.set({pivot: [Math.round(point[0] * 10) / 10, Math.round(point[1] * 10) / 10], picking: false});
      render();
      canvas.refresh();
      return true;
    },
    snapPt: (/** @type {any} */ point) => canvas.snapPt(point),
    snapOn: () => gridSnapState.get(),
    gridSize: () => Number(gridState.get().value),
    isEditing: editModeNow,
    setEditing: setEditMode,
    selectedObject,
    textFont: letteringTextFont,
    ensureFontLoaded,
    fitHeight,
    select: selectIds,
    commit: (/** @type {any[]} */ operations, /** @type {any} */ after, /** @type {string} */ label, /** @type {string} */ coalesceKey) => edit(operations, after, coalesceKey, label),
    render,
    toast: editor.toast,
    hint: toolHint,
    clearHints: clearToolHints,
    selectNodesIn: (/** @type {any} */ rect, /** @type {any} */ add) => {
      const object = /** @type {any} */ (selectedObject());
      if (object?.kind !== 'path') return;
      const inside = /** @type {number[]} */ (object.points.map((/** @type {any} */ point, /** @type {number} */ i) => [point, i])
        .filter((/** @type {any} */ [point]) => point[0] >= rect[0] && point[0] <= rect[2] && point[1] >= rect[1] && point[1] <= rect[3])
        .map((/** @type {any} */ [, i]) => i));
      setSelection({selNodes: new Set(add ? [...selState().selNodes, ...inside] : inside)});
      setSelection({selNode: inside.at(-1) ?? null});
      render();
    },
    previewMove: (/** @type {number[]} */ ids, /** @type {number} */ dx, /** @type {number} */ dy) => {
      const object = /** @type {any} */ (selectedObject());
      if (!object || !ids.includes(object.id)) return;
      setTransformFields({posX: (Number(object.x) + dx).toFixed(1), posY: (Number(object.y) + dy).toFixed(1)});
    },
    // A tap that picks an object without moving it. On a phone in the Stitches view this opens its Properties.
    tapped: () => openPropertiesAfterStitchesPick(),
    dblclick: (/** @type {any} */ object, /** @type {any} */ point) => {
      if (object.kind === 'path' && editModeNow() && selState().selected === object.id) canvas.insertNodeAt(object, point);
      else enterEdit(object);
    },
    menuItems,
    onViewport: () => {
      canvas?.drawControls();
      setZoomPercent(`${canvas ? canvas.percent() : 100}%`);
    },
    zoomUi: configureZoom,
  });
  editor.canvas = canvas;
  canvas.fitHoop();
  configureContextMenu(
    {edit, copyStyle, pasteStyle, fitHoop: () => canvas.fitHoop(), fitAll: () => canvas.fitAll(), fitSelection: () => canvas.fitSelection()});
  configureCanvasText({edit, render, selectIds, setEditing: setEditMode, toScreen: (x, y) => /** @type {[number, number]} */ (canvas.toScreen(x, y))});
  configureReference({edit, toast: editor.toast, coord: event => canvas.coord(event)});
  configureStitchPanel({edit, orderedIds, toast: editor.toast});

  const art = /** @type {HTMLElement} */ (document.getElementById('art'));
  art.addEventListener('pointermove', event => {
    const point = canvas.coord(event);
    setStatus({cursor: `x ${formatNumber(point[0], lang, 1)} mm · y ${formatNumber(point[1], lang, 1)} mm`});
  });

  statusActions.compile = () => compileNow(true);
  let issueAt = 0;
  statusActions.issues = () => {
    const ids = issueObjectIds({issues: getPlan()?.issues || [], tips: sewingTips()});
    if (!ids.length) return;
    const id = ids[issueAt++ % ids.length];
    selectIds([...canvas.withGroup(id)], id);
    canvas.fitSelection();
  };
  editor.render = render;
}
