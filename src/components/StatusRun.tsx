import {useRef, useSyncExternalStore} from 'react';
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
import {sewTipActions} from '../sewTipsState';

// The status run below the canvas. Its text and the issues button come from statusState. On a tablet the issues button shows its
// count with the warning triangle when the design has issues, or a lightbulb when it has only sewing tips; the full text stays as
// its accessible name and tooltip. On a tablet the design count is a glyph with its number, and over the hoop in Stitches view it
// stays empty, because the playback bar already names the stitch count there. On a phone and a portrait tablet both live in the top bar instead.
// The glyph the count shows for each design state. Each state has its own shape, so it reads without hover, and the error mark is
// not the triangle the issues button uses, so the two controls on one screen never share a glyph.
const COUNT_GLYPHS = {ready: '#i-count', working: '#i-working', idle: '#i-idle', error: '#i-error'} as const;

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
 return (
  <>
   <span id="cursorPosition">{s.cursor}</span>
   <MeasureReadout />
   {topBar ? null : hideOverHoop ? (
    <span id="count" className="error" />
   ) : figure ? (
    <CountFigure figure={figure} error={s.countError} onClick={() => statusActions.compile()} />
   ) : (
    <span id="count" className={s.countError ? 'error' : undefined} onClick={() => statusActions.compile()}>{s.count}</span>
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
 return (
  <dialog id={"issuesSheet"} ref={ref} aria-labelledby={"issuesSheetTitle"} onClose={() => issuesSheetState.set(false)}>
   <form method={"dialog"}>
    <div className={"dialog-head"}><h2 id={"issuesSheetTitle"}>{s.issuesText}</h2><CloseButton type={"submit"} /></div>
    <ul id={"issuesSheetList"} className={"issues-sheet-list"}>
     {open && s.issuesItems.map((item, i) => (
      <li key={item.key ?? i} className={"issue-item"}>
       <p>{item.message}</p>
       {item.key !== null && (
        <div className={"tip-actions"}>
         {item.canFix && <button type={"button"} className={"tip-fix"} onClick={() => sewTipActions.fix(item.key as string)}>{t('Fix tip')}</button>}
         <button type={"button"} className={"tip-ignore"} onClick={() => sewTipActions.ignore(item.key as string)}>{t('Ignore')}</button>
        </div>
       )}
      </li>
     ))}
    </ul>
   </form>
  </dialog>
 );
}
