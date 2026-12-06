import {layoutState} from '../layoutState.js';
import {inspectorOpenState} from '../inspectorOpenState.js';
import {useTabletPortrait} from '../tabletLayoutState.js';
import {closePhoneSheet, isPhoneSheetLayout, phoneSheetState, togglePhoneSheet, usePhonePortrait} from '../phoneSheetState.js';
import {selectionState} from '../selectionState.js';
import {selectionLabelsState} from '../selectionLabelsState.js';
import {t} from '../i18n.js';
import {designName} from '../designName.js';
import {documentState} from '../documentState.js';
import {sewingCountsState} from '../sewingCountsState.js';
import {shortcutLabel} from '../shortcutLabels.js';
import {shortcutFor} from '../shortcutTable.js';
import {CanvasTextEditor} from './CanvasTextEditor';
import {PreviewTiles, PreviewViews, PullLegend} from './PreviewPanel';
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {SelectionHint} from './SelectionHint';
import {CanvasHint} from './CanvasHint';
import {ActionButton} from './ActionButton';
import {DesignSummary, SelectionHeading, SourceInfo} from './InspectorText';
import {AlignButtons} from './AlignButtons';
import {ArrayPanel} from './ArrayPanel';
import {DocumentSettings, FabricSection} from './DocumentSettings';
import {DocumentStitchDefaults} from './DocumentStitchDefaults';
import {HoopFields} from './HoopFields';
import {LetteringPanel} from './LetteringPanel';
import {PathNodeButtons} from './PathNodeButtons';
import {PathPanel} from './PathPanel';
import {selectionToolbarActions} from '../selectionToolbarState.js';
import {ReferenceLayer, referenceCanvasHandlers} from './ReferenceLayer';
import {ReferencePicture} from './ReferencePicture';
import {BooleanButtons, FlipButtons, SelectToggleButton} from './SelectionToolbarButtons';
import {ArrangeSheet} from './ArrangeSheet';
import {SewingOrder} from './SewingOrder';
import {SnapObjectButton} from './SnapObjectButton';
import {StatusRun} from './StatusRun';
import {ToastStack} from './ToastStack';
import {CloseButton} from './CloseButton';
import {StitchAccordionRows} from './StitchAccordionRows';
import {StitchBlendRows} from './StitchBlendRows';
import {StitchBlingRows} from './StitchBlingRows';
import {StitchCapRows} from './StitchCapRows';
import {StitchFillRows} from './StitchFillRows';
import {StitchPathRows} from './StitchPathRows';
import {StitchRunRows} from './StitchRunRows';
import {StitchSatinEndRows} from './StitchSatinEndRows';
import {StitchTypeRows} from './StitchTypeRows';
import {ThreadPlan} from './ThreadPlan';
import {PathTool, PenTool, SelectTool, ToolButtons} from './ToolButtons';
import {ContextBar, LandscapeRail, PhoneDock} from './ContextBar';
import {TabletToolRail} from './TabletToolRail';
import {TransformPanel} from './TransformPanel';
import {ObjectList, ObjectListHead} from './ObjectList';
import {PhotoStitch} from './PhotoStitch';
import {PlaybackBar} from './PlaybackBar';
import {TipCard} from './TipCard';
import {GridControl} from './GridControl';
import {ViewSwitch} from './ViewSwitch';
import {ZoomBar} from './ZoomBar';
import {AddShapeButton, GridSnapButton} from './ToolButtons';
import {toolbarActions} from '../toolbarCommands.js';
import {viewMode} from '../viewMode.js';
import {gridSnapState} from '../gridSnapState.js';
import {gridShownState} from '../gridState.js';
import {useCompactLayout} from '../compactLayout';
import {editModeState} from '../editModeState.js';
import {deletingGuideState, handModeState, panningState} from '../canvasModeState.js';
import {setTraceDialogOpen} from '../traceDialogState.js';
import {useStackedLayout} from './stackedLayout';
const groupLabel = t('Group ({shortcut})', {shortcut: shortcutLabel([{mod: true, key: 'G'}])});
const ungroupLabel = t('Ungroup ({shortcut})', {shortcut: shortcutLabel([{mod: true, shift: true, key: 'G'}])});
// Landscape phones (the bar is 52 px tall there).
const NARROW_QUERY = '(max-height: 500px)';
// Below the desktop width the Properties panel is a scrolling panel of its own, rather than a column that stays in view.
const BELOW_DESKTOP_QUERY = '(max-width: 1100px)';
const subscribeNarrow = (listen: () => void) => {
 const media = window.matchMedia(NARROW_QUERY);
 media.addEventListener('change', listen);
 return () => media.removeEventListener('change', listen);
};
const narrowNow = () => window.matchMedia(NARROW_QUERY).matches;
// A landscape phone, where the tool rail is a two-column grid inside the window. Same window as the landscape block in styles.css.
const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (max-height: 500px) and (max-width: 1000px)';
const subscribeLandscapePhone = (listen: () => void) => {
 const media = window.matchMedia(LANDSCAPE_PHONE_QUERY);
 media.addEventListener('change', listen);
 return () => media.removeEventListener('change', listen);
};
const landscapePhoneNow = () => window.matchMedia(LANDSCAPE_PHONE_QUERY).matches;
const duplicateLabel = t('Duplicate selected object');
const deleteLabel = t('Delete selected object');

// The editor layout: the object list, the canvas and the inspector. Rendered by React; ids match the markup it
// replaced, because the keyboard shortcuts and tests address them.

export function EditorLayout() {
 const canvasDoc = useSyncExternalStore(documentState.subscribe, documentState.get);
 const canvasCounts = useSyncExternalStore(sewingCountsState.subscribe, sewingCountsState.get);
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 const inspectorOpen = useSyncExternalStore(inspectorOpenState.subscribe, inspectorOpenState.get);
 const tablet = useTabletPortrait();
 // Stacked phone and tablet layouts keep the design summary alone under object Properties; desktop also shows the thread plan,
 // reference picture and document settings there.
 const stacked = useStackedLayout();
 const phoneSheet = useSyncExternalStore(phoneSheetState.subscribe, phoneSheetState.get);
 const phone = usePhonePortrait();
 const landscapePhone = useSyncExternalStore(subscribeLandscapePhone, landscapePhoneNow);
 const selection = useSyncExternalStore(selectionState.subscribe, selectionState.get);
 const hasSelection = selection.selected !== null || selection.multi.size > 0;
 // Below desktop the selection bar is contextual: it is shown only with a selection, so an empty bar never covers the drawing.
 // At desktop widths it stays, because it also holds the grid and snap controls.
 const narrow = useSyncExternalStore(subscribeNarrow, narrowNow);
 const selectionLabels = useSyncExternalStore(selectionLabelsState.subscribe, selectionLabelsState.get);
 const view = useSyncExternalStore(viewMode.subscribe, viewMode.get);
 const snapping = useSyncExternalStore(gridSnapState.subscribe, gridSnapState.get);
 const gridShown = useSyncExternalStore(gridShownState.subscribe, gridShownState.get);
 // At phone and tablet widths the grid and snap chips are not on the canvas; the View menu holds them.
 const compact = useCompactLayout();
 const editing = useSyncExternalStore(editModeState.subscribe, editModeState.get);
 const hand = useSyncExternalStore(handModeState.subscribe, handModeState.get);
 const panning = useSyncExternalStore(panningState.subscribe, panningState.get);
 const deletingGuide = useSyncExternalStore(deletingGuideState.subscribe, deletingGuideState.get);
 // The Layers list is a scroll region: the sheet marks itself while rows lie past its bottom edge, so the edge fades and
 // shows that more rows can be reached by scrolling. Once the list is read to its end, the mark is cleared. On a phone the
 // sheet itself scrolls; at tablet width the sheet is capped and only its list (#objects) scrolls inside it.
 useEffect(() => {
  const sheet = document.getElementById('layersSheet');
  if (!sheet) return;
  const scroller = () => {
   const list = document.getElementById('objects');
   return list && getComputedStyle(list).overflowY === 'auto' && getComputedStyle(sheet).overflowY !== 'auto' ? list : sheet;
  };
  const update = () => {
   const s = scroller();
   sheet.dataset.more = String(s.scrollTop + s.clientHeight < s.scrollHeight - 2);
  };
  update();
  // Scroll events do not bubble, but a capturing listener on the sheet hears the list's scrolling too.
  sheet.addEventListener('scroll', update, {passive: true, capture: true});
  const resize = new ResizeObserver(update);
  resize.observe(sheet);
  // Rows change with the document, and the sheet's class changes when it opens or closes (a hidden sheet has no size).
  const content = new MutationObserver(update);
  content.observe(sheet, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class']});
  return () => {
   sheet.removeEventListener('scroll', update, {capture: true});
   resize.disconnect();
   content.disconnect();
  };
 }, []);
 // An open sheet puts focus on its heading (not a field, so no keyboard opens on a phone), and Escape closes it.
 // Closing returns focus to the opener (closePhoneSheet).
 useEffect(() => {
  if (phoneSheet === 'none') return;
  const sheet = document.getElementById(phoneSheet === 'layers' ? 'layersSheet' : 'inspector');
  sheet?.querySelector<HTMLElement>('.sheet-title')?.focus();
  const escape = (e: KeyboardEvent) => {
   if (e.key !== 'Escape' || e.defaultPrevented || !isPhoneSheetLayout() || document.querySelector('dialog[open]')) return;
   e.preventDefault();
   closePhoneSheet();
  };
  document.addEventListener('keydown', escape);
  return () => document.removeEventListener('keydown', escape);
 }, [phoneSheet]);
 // Where a tablet's Properties panel scrolls is kept for the object it showed. A new selection opens at the top, so its name and
 // size are in view, rather than at the old scroll offset. Desktop keeps its own scroll position.
 const selectedId = selection.selected;
 useEffect(() => {
  if (!window.matchMedia(BELOW_DESKTOP_QUERY).matches) return;
  const panel = document.getElementById('inspector');
  if (panel) panel.scrollTop = 0;
 }, [selectedId]);
 const canvasClass = ['canvas', hand && 'hand', snapping && 'snapping', (gridShown || snapping) && 'grid-shown', view === 'preview' && 'preview-mode', panning && 'panning',
  deletingGuide && 'deleting-guide'].filter(Boolean).join(' ');
 // The desktop and tablet tool rail. Phones use PhoneDock (portrait) or LandscapeRail (landscape), which share one tile component.
 const toolRail = (
   <>
             <div className={"tool-row tool-rail"} aria-label={"Tools"}>
               <SelectTool />
               <AddShapeButton kind={"rect"} id={"rect"} label={"Add rectangle"} icon={"rect"} tip={t('Add rectangle ({shortcut})', {shortcut: shortcutFor('rect')})} short={t('Rectangle')} />
               <AddShapeButton kind={"ellipse"} id={"ellipse"} label={"Add ellipse"} icon={"ellipse"} tip={t('Add ellipse ({shortcut})', {shortcut: shortcutFor('ellipse')})} short={t('Ellipse')} />
               <PathTool />
               <AddShapeButton kind={"text"} id={"letter"} label={"Add lettering"} icon={"text"} tip={t('Add lettering ({shortcut})', {shortcut: shortcutFor('letter')})} short={t('Text')} />
               <ToolButtons />
               <button
                 className={"icon-button chrome-state"}
                 id={"traceBtn"}
                 aria-label={"Trace a picture into filled shapes"}
                 title={"Trace a picture into filled shapes"}
                 data-tooltip={"Trace a picture into filled shapes"}
                 onClick={() => setTraceDialogOpen(true)}
               >
                 <svg className={"icon"}>
                   <use href={"#i-trace"} />
                 </svg><span className={"rail-label"}>{t('Trace')}</span>
               </button>
               <PhotoStitch />
               <PenTool />
             </div>
   </>
  );
 const phoneChrome = phone || landscapePhone;
 // A tablet (phone width and landscape phones excluded) has the phone's bottom bar and no floating pills: its view switch sits in a
 // strip above the canvas, and its zoom and selection commands are in the context bar under it.
 const tabletChrome = compact && !phoneChrome;
 const floatingBar = (
             <div className={"floating"} role={"toolbar"} aria-label={"Canvas tools"} hidden={(compact || narrow || phone) && (!hasSelection || (phone && view !== 'design'))}>
               {/* Select, Duplicate, Delete and Arrange lead the bar. On phones the bar is not shown at all: its commands are in the Menu. */}
               <SelectToggleButton />
               <ActionButton flag="duplicate" className={"icon-button chrome-state bar-edit"} id={"barDuplicate"} aria-label={duplicateLabel} title={duplicateLabel}
                 data-tooltip={duplicateLabel} onClick={() => toolbarActions.duplicate()}>
                 <svg className={"icon"}>
                   <use href={"#i-copy"} />
                 </svg>
                 <span className={"bar-word"}>{t('Duplicate')}</span>
               </ActionButton>
               <ActionButton flag="remove" className={"icon-button chrome-state bar-edit"} id={"barDelete"} aria-label={deleteLabel} title={deleteLabel}
                 data-tooltip={deleteLabel} onClick={() => toolbarActions.remove()}>
                 <svg className={"icon"}>
                   <use href={"#i-delete"} />
                 </svg>
                 <span className={"bar-word"}>{t('Delete')}</span>
               </ActionButton>
               <ArrangeSheet />
               {/* The Arrange sheet holds these at every size. From 1025px the bar also keeps them as direct buttons, where it has room. */}
               {compact ? null : <GridSnapButton />}
               {compact ? null : <SnapObjectButton />}
               {compact ? null : <GridControl />}
               <span className={"bar-direct"}>
                 <AlignButtons />
                 <FlipButtons />
               </span>
               <ActionButton flag="group" hideWhenDisabled className={"icon-button chrome-state"} aria-label={groupLabel} title={groupLabel}
                 data-tooltip={groupLabel} id={"group"} onClick={(
                 ) => toolbarActions.group()}>
                 <svg className={"icon"}>
                   <use href={"#i-group"} />
                 </svg>
               </ActionButton>
               <ActionButton flag="ungroup" hideWhenDisabled
                 className={"icon-button chrome-state"}
                 aria-label={ungroupLabel}
                 title={ungroupLabel}
                 data-tooltip={ungroupLabel}
                 id={"ungroup"}
                 onClick={() => toolbarActions.ungroup()}
               >
                 <svg className={"icon"}>
                   <use href={"#i-ungroup"} />
                 </svg>
               </ActionButton>
               <span className={"bar-direct"}>
                 <BooleanButtons />
               </span>
               <ActionButton flag="clip" hideWhenDisabled
                 className={"icon-button chrome-state tb-start"}
                 aria-label={"Clip: use the top selected shape as a mask for the other selected objects"}
                 title={"Clip: use the top selected shape as a mask for the other selected objects"}
                 data-tooltip={"Clip: use the top selected shape as a mask for the other selected objects"}
                 id={"clipBtn"}
                 onClick={() => selectionToolbarActions.clip()}
               >
                 <svg className={"icon"}>
                   <use href={"#i-clip"} />
                 </svg>
               </ActionButton>
               <ActionButton flag="unclip" hideWhenDisabled
                 className={"icon-button chrome-state"}
                 aria-label={"Release the clipping mask"}
                 title={"Release the clipping mask"}
                 data-tooltip={"Release the clipping mask"}
                 id={"unclipBtn"}
                 onClick={() => selectionToolbarActions.unclip()}
               >
                 <svg className={"icon"}>
                   <use href={"#i-unclip"} />
                 </svg>
               </ActionButton>
               <ActionButton flag="textOnPath" hideWhenDisabled
                 className={"icon-button chrome-state tb-start"}
                 aria-label={"Put the selected text on the selected path"}
                 title={"Put the selected text on the selected path"}
                 data-tooltip={"Put the selected text on the selected path"}
                 id={"textOnPath"}
                 onClick={() => selectionToolbarActions.textOnPath()}
               >
                 <svg className={"icon"}>
                   <use href={"#i-text-path"} />
                 </svg>
               </ActionButton>
               <ActionButton flag="textOffPath" hideWhenDisabled
                 className={"icon-button chrome-state"}
                 aria-label={"Detach text from its path"}
                 title={"Detach text from its path"}
                 data-tooltip={"Detach text from its path"}
                 id={"textOffPath"}
                 onClick={() => selectionToolbarActions.textOffPath()}
               >
                 <svg className={"icon"}>
                   <use href={"#i-text-detach"} />
                 </svg>
               </ActionButton>
               <ActionButton flag="editNodes" hideWhenDisabled
                 className={editing ? "icon-button chrome-state tb-start active-tool" : "icon-button chrome-state tb-start"}
                 aria-label={t("Edit nodes (Enter)")}
                 title={t("Edit nodes (Enter) — converts rectangles and ellipses to paths")}
                 data-tooltip={t("Edit nodes (Enter) — converts rectangles and ellipses to paths")}
                 id={"editNodes"}
                 onClick={() => toolbarActions.editNodes()}
               >
                 <svg className={"icon"}>
                   <use href={"#i-node-edit"} />
                 </svg>
                 <span className={"bar-word"}>{t('Edit nodes')}</span>
               </ActionButton>
               <PathNodeButtons />
             </div>
  );
  // The object stitch rows. With nothing selected they set the defaults for new objects and sit in the Document section.
  const stitchSection = (
    <section id={"secStitch"} data-sec={""} hidden={layout.secStitch}>
      <StitchTypeRows />
      <StitchBlingRows />
      <StitchFillRows />
      <StitchBlendRows />
      <StitchAccordionRows />
      <StitchRunRows />
      <StitchCapRows />
      <StitchSatinEndRows />
      <StitchPathRows />
      {" "}
    </section>
  );
  // The thread plan and reference image: in the Document section with nothing selected, after the object rows otherwise.
  const designFolds = (
    <>
      <ThreadPlan />
      <ReferencePicture />
    </>
  );
 return (
  <>
    <div className={"layout"}>
      <aside className={phoneSheet === 'layers' ? "panel sheet-open" : "panel"} id={"layersSheet"} aria-label={t('Objects')}>
        <ObjectListHead />
        <label className={"sides-row"} hidden={true}>
          {"Sides / star points "}
          <input id={"sides"} type={"number"} min={"3"} max={"12"} defaultValue={"5"} />
        </label>
        <ObjectList />
      </aside>
      {/* A portrait tablet keeps Layers and Properties in one right-hand column, as the desktop does; the panels are always both open. */}
      <main className={view === 'design' ? 'design-view' : undefined}>
        {/* A tablet's view switch sits in a strip above the canvas, not over the design. */}
        {tabletChrome ? (
          <div className={"tablet-view-strip"}>
            <ViewSwitch />
          </div>
        ) : null}
        <div className={canvasClass}>
          {phone ? null : landscapePhone ? <LandscapeRail /> : tabletChrome ? <TabletToolRail onTrace={() => setTraceDialogOpen(true)} /> : toolRail}
          {/* The canvas-top slot: the 2D / Stitches / 3D switch sits over the canvas at every width that shows the canvas, as it does
              on the desktop, and the 3D camera presets share its row or sit under it. A tablet has the strip above instead. */}
          <div className={"canvas-top"}>
            {tabletChrome ? null : (
            <div className={"canvas-views"}>
              <ViewSwitch />
            </div>
            )}
            <PreviewViews />
          </div>
          <canvas id={"rulerTop"} aria-hidden={"true"}>
          </canvas>
          <canvas id={"rulerLeft"} aria-hidden={"true"}>
          </canvas>
          <div className={"ruler-corner"} aria-hidden={"true"}>
          </div>
          <canvas id={"preview3d"} hidden={true} aria-label={"3D thread preview. Drag to orbit, scroll to zoom, double-click to reset."}>
          </canvas>
          <CanvasHint />
          <PullLegend />
          {phoneChrome || tabletChrome ? null : <ZoomBar />}
          {phone || landscapePhone || tabletChrome ? null : floatingBar}
          <svg id={"art"} viewBox={"-60 -60 120 120"} tabIndex={0} role={"application"} aria-label={designName(canvasDoc.doc.objects ?? [], canvasCounts)} {...referenceCanvasHandlers}>
            <defs>
              <pattern id={"linen"} width={"2.6"} height={"2.6"} patternUnits={"userSpaceOnUse"}>
                <path d={"M0 0H2.6M0 0V2.6"} stroke={"#a9a397"} strokeOpacity={".11"} strokeWidth={".18"} />
              </pattern>
            </defs>
            <rect id={"hoopOuter"} className={"hoop-outer"} x={"-58"} y={"-58"} width={"116"} height={"116"} rx={"7"} />
            <rect id={"hoopRing"} className={"hoop"} x={"-54"} y={"-54"} width={"108"} height={"108"} rx={"4"} />
            <rect id={"hoopLinen"} className={"linen"} x={"-52.8"} y={"-52.8"} width={"105.6"} height={"105.6"} rx={"3"} />
            <ReferenceLayer />
            <g id={"shapes"}>
            </g>
            <g id={"controls"}>
            </g>
            <g id={"guides"}>
            </g>
            <g id={"overlay"}>
            </g>
            <g id={"stitches"}>
            </g>
          </svg>
          <CanvasTextEditor />
        </div>
        {/* Phones and tablets have one bar under the canvas: the context bar, or the playback bar in Stitches and 3D views. The dock is the row under it. */}
        {phoneChrome || tabletChrome ? (view === 'design' ? <ContextBar tablet={tabletChrome} /> : (
          <div className={"phone-playback"} role={"toolbar"} aria-label={t('Playback')}>
            <div className={"view-foot"}><div className={"view-foot-row"}><PlaybackBar />{view === 'preview' ? <PreviewTiles /> : null}</div></div>
          </div>
        )) : null}
        {phone ? <PhoneDock /> : null}
        {phoneChrome ? <ToastStack /> : (
        <footer>
          <ToastStack />
          {tabletChrome ? null : (
          <div className={"view-foot"}>
            <div className={"view-foot-row"}>
              <PlaybackBar />
              {view === 'preview' ? <PreviewTiles /> : null}
            </div>
          </div>
          )}
          <StatusRun />
        </footer>
        )}
      </main>
      <aside className={[inspectorOpen || tablet ? "panel" : "panel inspector-collapsed", phoneSheet === 'properties' && 'sheet-open'].filter(Boolean).join(' ')} id={"inspector"} aria-label={t('Properties')}>
        <div className={"sheet-head"}>
          <h2 className={"section-heading sheet-title"} tabIndex={-1}>{t('Properties')}</h2>
          <CloseButton onClick={closePhoneSheet} />
        </div>
        <SelectionHeading />
        <TipCard />
        <SelectionHint />
        {/* One Document section. With nothing selected it holds the design's settings in order: fabric, the object defaults, the advanced
            stitch settings, the thread plan and the reference image. With an object selected it sits at the end of the panel instead.
            On a phone or tablet the Document form is the nothing-selected view only, so it is a form section there; the design summary
            stays at the end of object Properties, where the selected object's own notes read. */}
        {selectionLabels.hintHidden ? null : (
          <section id={"secDocument"} data-sec={""} className={"scope-document"} aria-labelledby={"secDocumentHeading"}>
            <h4 id={"secDocumentHeading"} className={"section-heading scope-heading"}>
              {t('Document')}
            </h4>
            <HoopFields />
            <FabricSection />
            <DesignSummary />
            <DocumentStitchDefaults />
            <DocumentSettings />
            {designFolds}
          </section>
        )}
        {/* Properties shows the selection or the document, never both: the object panels leave when nothing is selected. */}
        {/* Hidden rather than unmounted: the panels' controls are wired once at startup, so they stay in the page. */}
        <div hidden={!selectionLabels.hintHidden}>
          <SourceInfo />
          <TransformPanel />
          {selectionLabels.hintHidden ? stitchSection : null}
          <LetteringPanel />
          <PathPanel />
          <ArrayPanel />
          <SewingOrder />
        </div>
        {selectionLabels.hintHidden && !stacked ? designFolds : null}
        {selectionLabels.hintHidden && !stacked ? (
          <div className={"scope-document"}>
            <h3 className={"section-heading scope-heading"}>
              {t('Document')}
            </h3>
            <DesignSummary />
            <FabricSection />
            <DocumentSettings />
          </div>
        ) : null}
        {selectionLabels.hintHidden && stacked ? <DesignSummary /> : null}
      </aside>
    </div>
  </>
 );
}
