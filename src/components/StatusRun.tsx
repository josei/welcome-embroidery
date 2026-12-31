import {useEffect, useRef, useSyncExternalStore} from 'react';
import {statusActions, statusState} from '../statusState.js';
import {viewMode} from '../viewMode.js';
import {issuesSheetState} from '../issuesSheetState';
import {useModalDialog} from './useModalDialog';
import {CloseButton} from './CloseButton';
import {useCompactLayout} from '../compactLayout';
import {usePhoneMenu} from '../phoneSheetState.js';
import {useTabletPortrait} from '../tabletLayoutState.js';
import {MeasureReadout} from './MeasureReadout';
import {t} from '../i18n.js';
import {IssueList} from './IssueList';

// The status run below the canvas. Its text and the issues button come from statusState. On a tablet the issues button shows its
// count with the warning triangle when the design has issues, or a lightbulb when it has only sewing tips; the full text stays as
// its accessible name and tooltip. On a tablet the design count is a glyph with its number, and over the hoop in Stitches view it
// stays empty, because the playback bar already names the stitch count there. On a phone and a portrait tablet both live in the top bar instead.
// The glyph the count shows for each design state. Each state has its own shape, so it reads without hover, and the error mark is
// not the triangle the issues button uses, so the two controls on one screen never share a glyph.
// The ready count is the needle, the same glyph the Layers rows and the playback bar use for a stitch count.
const COUNT_GLYPHS = {ready: '#i-needle', working: '#i-working', idle: '#i-idle', error: '#i-error'} as const;

// The stitch count as a glyph and its number. The tablet footer and the phone top bar both draw it. While the design compiles
// the number is the last count, dimmed beside the working glyph, so it does not vanish and come back.
export function CountFigure({figure, error, onClick}: {
 figure: {text: string; value: string; glyph: keyof typeof COUNT_GLYPHS};
 error?: boolean;
 onClick?: () => void;
}) {
 return (
  <span id="count" className={error ? 'count-figure error' : 'count-figure'} onClick={onClick}>
   <span className="figure" role="img" aria-label={figure.text} title={figure.text}>
    <svg className="icon" aria-hidden="true" focusable="false"><use href={COUNT_GLYPHS[figure.glyph]} /></svg>
    {figure.value ? <span aria-hidden="true" className={figure.glyph === 'working' ? 'figure-stale' : undefined}>{figure.value}</span> : null}
   </span>
  </span>
 );
}

export function StatusRun() {
 const s = useSyncExternalStore(statusState.subscribe, statusState.get);
 // On a tablet the design count is an icon and its number, in the warning colour when the design has an error; the full sentence
 // stays as the name and tooltip, and the issues button beside it counts the problems.
 const compact = useCompactLayout();
 // On a phone and a portrait tablet the count is in the top bar (TopStatusLine) and the issues are on the Menu badge and Avisos row,
 // so the footer leaves them out. Messages is an icon in the desktop top bar, and the Menu holds it on the other sizes.
 const phoneTop = usePhoneMenu();
 const tabletTop = useTabletPortrait();
 const topBar = phoneTop || tabletTop;
 const stitchView = useSyncExternalStore(viewMode.subscribe, viewMode.get) !== 'design';
 const figure = compact && s.countFigure && s.countFigure.text === s.count ? s.countFigure : null;
 const hideOverHoop = compact && stitchView && s.countError;
 // A problem the issues button already names is not repeated as a sentence in the count: the count is the stitch count alone.
 const desktopCount = s.issuesWarning && s.countError && s.countStitches ? s.countStitches : s.count;
 return (
  <>
   <span id="cursorPosition">{s.cursor}</span>
   <MeasureReadout />
   {topBar ? null : hideOverHoop ? (
    <span id="count" className="error" />
   ) : figure ? (
    <CountFigure figure={figure} error={s.countError} onClick={() => statusActions.compile()} />
   ) : (
    <span id="count" className={s.countError ? 'error' : undefined} onClick={() => statusActions.compile()}>{desktopCount}</span>
   )}
   {topBar ? null : compact ? (
    <button type="button" id="issuesBtn" className={s.issuesWarning ? 'issues-btn issues-indicator warning' : 'issues-btn issues-indicator'}
     hidden={s.issuesHidden} aria-label={s.issuesText} title={`${s.issuesText}\n${s.issuesTitle}`} onClick={() => statusActions.issues()}>
     <svg className="icon" aria-hidden="true" focusable="false"><use href={s.issuesWarning ? '#i-issues' : '#i-tip'} /></svg>
     <span aria-hidden="true">{s.issuesCount}</span>
    </button>
   ) : (
    <button type="button" id="issuesBtn" className="issues-btn" hidden={s.issuesHidden} title={s.issuesTitle} onClick={() =>
     statusActions.issues()}><svg className="icon" aria-hidden="true" focusable="false"><use href="#i-issues" /></svg>{s.issuesText}</button>
   )}
   <span id="playbackProgress" aria-live="polite">{s.playback}</span>
   <span id="needlePosition" aria-live="polite">{s.needle}</span>
  </>
 );
}

// The phone top bar's count: the second line of the design name field. It is an indicator, so it has no tap action of its own:
// a tap on it lands on the name input underneath and renames, like a tap on the name.
export function TopStatusLine() {
 const s = useSyncExternalStore(statusState.subscribe, statusState.get);
 const stitchView = useSyncExternalStore(viewMode.subscribe, viewMode.get) !== 'design';
 const figure = s.countFigure && s.countFigure.text === s.count ? s.countFigure : null;
 // Over the hoop in Stitches view an error count stays empty, because the playback bar names the stitch count there.
 const hideOverHoop = stitchView && s.countError;
 // A design past the hoop has one indicator on a phone: the Menu badge, which counts its issues. So its count is the plain number,
 // with no error mark beside it. A failed compile keeps the error mark.
 const hoopIssue = Boolean(figure && figure.glyph === 'error' && s.issuesWarning);
 return (
  <span className="name-count">
   {hideOverHoop ? <span id="count" className="error" /> : hoopIssue && figure ? (
    <span id="count" className="count-figure" title={figure.text}><span className="figure" role="img" aria-label={figure.text} title={figure.text}><span aria-hidden="true">{figure.value}</span></span></span>
   ) : figure ? <CountFigure figure={figure} error={s.countError} /> : (
    <span id="count" className={s.countError ? 'error' : undefined}>{s.count}</span>
   )}
  </span>
 );
}

// The issues sheet on a phone: the caption is the count ("1 issue · 2 sewing tips") and the body lists each warning and tip as
// its own line of text, so the words are visible without hover.
export function IssuesSheet() {
 const s = useSyncExternalStore(statusState.subscribe, statusState.get);
 const open = useSyncExternalStore(issuesSheetState.subscribe, issuesSheetState.get);
 const ref = useRef<HTMLDialogElement>(null);
 useModalDialog(ref, open);
 // Once the last issue or tip is cleared there is nothing to show, so the sheet closes itself rather than stay open and empty.
 useEffect(() => {
  if (open && s.issuesHidden) issuesSheetState.set(false);
 }, [open, s.issuesHidden]);
 return (
  <dialog id={"issuesSheet"} ref={ref} aria-labelledby={"issuesSheetTitle"} onClose={() => issuesSheetState.set(false)}>
   <form method={"dialog"}>
    <div className={"dialog-head"}><h2 id={"issuesSheetTitle"}>{s.issuesText}</h2><CloseButton type={"submit"} /></div>
    {open && <IssueList id={"issuesSheetList"} items={s.issuesItems} />}
   </form>
  </dialog>
 );
}
