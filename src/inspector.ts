// The inspector side of a render: the transform fields, the status run's text and the design summary, plus the transform
// and pivot commands. TransformPanel.tsx, StatusRun.tsx and InspectorText.tsx render from the stores this writes.
// app.js supplies the editor commands through configureInspector and calls syncInspector once per render.
import {documentNow} from './documentState.js';
import {selState} from './selectionState.js';
import {setInspectorText} from './inspectorTextState.js';
import type {SourceInfo, SummaryFact} from './inspectorTextState.js';
import {setTransformFields, transformActions} from './transformState.js';
import {setLetteringFields} from './letteringFieldsState.js';
import {pivotActions, pivotState} from './pivotState.js';
import {setStatus} from './statusState.js';
import {designCountGlyph, designCountState, issueCount, listedSewingTips} from './statusCount.js';
import {syncTextInspector} from './letteringFonts.js';
import {sewTime, tipKey} from './appHelpers.js';
import {sewingSeconds} from './sewingTime.js';
import {sewingCountsState} from './sewingCountsState.js';
import {ignoredTips} from './storedPrefs.js';
import {t, lang} from './i18n.js';
import {fieldText, formatCount, formatNumber} from './decimalText.js';
import {viewMode} from './viewMode.js';
import type {ThreadTotals} from './threadTotalsState.js';

/** One object of the engine's document, typed with the fields the inspector reads. */
interface InspectorObject {
  id: string;
  kind: string;
  name?: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  along?: {points: Array<[number, number]>; closed?: boolean; offset?: number};
  source?: {
    format: string;
    metadata?: {name?: string; author?: string};
    fileName: string;
    size: number;
    bounds: number[];
    warnings: string[];
  };
  stitches?: unknown[];
  threads?: unknown[];
}

/** The count with its label: an imported layer's count is the export's (or the planned count when no stitch export applies). */
function countLabel(plan: PlanInfo, n: number): string {
  if (plan.exportFormat) return t('{n} stitches in the {f} export', {n, f: plan.exportFormat});
  return t(plan.planned ? '{n} planned stitches' : '{n} stitches', {n});
}

/** The compiled plan fields the status run and the summary show. */
export interface PlanInfo {
  count: number;
  /** True when the count is the planned one (the plan holds an imported layer), not what every export writes. */
  planned?: boolean;
  /** The export format the count is for, when the count is what that export decodes to (an imported layer). */
  exportFormat?: string;
  errors: string[];
  issues: Array<{id: string; message: string; overrunMm?: number}>;
  /** The thread totals of the plan: colours sewn, colour changes and thread length, the same figures the other views show. */
  threads: ThreadTotals;
  colors: string[];
}

/** A sewing tip, as the status run counts them. */
interface SewingTip {
  id: string;
  message: string;
  category: string;
  fix?: unknown;
}

/** What the inspector needs from the editor, supplied by app.js. */
export interface InspectorApi {
  /** Runs one undoable command through the document store. */
  edit(operations: unknown[], after?: () => void): boolean;
  /** Redraws the editor, after the pivot changed. */
  render(): void;
  /** Redraws the canvas after leaving pivot-picking mode. */
  refreshCanvas(): void;
}

let api: InspectorApi | null = null;
// The last count the design showed, kept while a recompile is in progress (see the status figure below).
let lastCountValue = '';
/** The issues of the last finished compile: the badge keeps them while the next compile runs. */
let lastIssues: Array<{id: string; message: string}> = [];

/** The wired editor commands. app.js calls configureInspector before the first render. */
function wired(): InspectorApi {
  if (!api) throw Error('The inspector is not wired.');
  return api;
}

/** The selected object, typed with the fields the inspector reads. */
function selectedObject(): InspectorObject | undefined {
  const objects = documentNow().doc.objects as InspectorObject[];
  return objects.find(o => o.id === selState().selected);
}

/** The stitch layer's source file as the inspector shows it, or null when the selection is not a stitch layer. */
function sourceInfo(o: InspectorObject | undefined): SourceInfo | null {
  if (!o || o.kind !== 'stitch_layer' || !o.source) return null;
  const s = o.source;
  return {
    format: t('{fmt} stitch layer', {fmt: s.format.toUpperCase()}),
    meta: s.metadata
      ? [s.metadata.name, s.metadata.author ? t('by {author}', {author: s.metadata.author}) : '']
          .filter(Boolean)
          .join(' · ')
      : '',
    details: [
      `${formatCount(o.stitches?.length ?? 0, lang)} commands · ${o.threads?.length} source threads`,
      `${s.fileName} · ${formatNumber(s.size / 1024, lang, 1)} KiB`,
      `Source bounds ${s.bounds.map(v => formatNumber(v, lang, 1)).join(' × ')} mm`,
    ],
    warnings: s.warnings,
  };
}

/**
 * The selected object's own figures: its stitches in the last compiled plan and the share of the sewing time they take.
 * Null while there is no selection, no compiled plan, or the object has no stitches. A hoop error elsewhere in the design does not hide it.
 * When this object itself reaches past the hoop, its overrun is the second row, as a short figure; the full sentence is the compile's message.
 */
function objectFacts(o: {id: string} | undefined, plan: PlanInfo | null, compiled: boolean): SummaryFact[] | null {
  if (!o || !plan || !compiled || !plan.count) return null;
  const count = sewingCountsState.get()[o.id];
  if (count === undefined) return null;
  const seconds = sewingSeconds(plan as unknown as Parameters<typeof sewingSeconds>[0]) * count / plan.count;
  const m = Math.max(1, Math.round(seconds / 60));
  const time = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
  const facts: SummaryFact[] = [{name: t('This object'), value: t('{n} stitches · {t}', {n: formatCount(count, lang), t: time})}];
  const overrun = plan.issues?.find(i => i.id === o.id);
  if (overrun?.overrunMm !== undefined) facts.push({name: t('Hoop'), value: t('{n} mm outside', {n: formatNumber(overrun.overrunMm, lang, 1)})});
  return facts;
}

/**
 * Writes everything the inspector shows for this render: the selected object's transform and lettering fields, a stitch
 * layer's source details, and the status run's count, issues and design summary.
 */
export function syncInspector({plan, compileError, tips, allTips = tips}: {plan: PlanInfo | null; compileError: string; tips: SewingTip[]; allTips?: SewingTip[]}) {
  const o = selectedObject();
  setInspectorText({source: sourceInfo(o)});
  if (o) {
    setTransformFields({
      posX: Number(o.x).toFixed(1),
      posY: Number(o.y).toFixed(1),
      sizeW: Number(o.w || 0).toFixed(1),
      sizeH: Number(o.h || 0).toFixed(1),
      rotation: String(Number(o.rotation || 0)),
    });
    setLetteringFields({alongOffset: String(o.along?.offset ?? 0)});
    syncTextInspector(o);
  } else syncTextInspector(null);

  // The status line shows one state. In the stitch and 3D views the simulation owns it (simulation.js), so this sets it
  // there only when there is no plan or a compile failed.
  const designView = viewMode.get() === 'design';
  // A document with no objects has nothing to sew, whatever the empty plan says: it shows the idle glyph and no number.
  const hasObjects = documentNow().doc.objects.length > 0;
  const countText = compileError
    ? t('⚠ Can\'t compile: {e}', {e: t(compileError)})
    : !hasObjects
      ? 'Nothing to sew yet'
      : !plan
        ? 'Compiling…'
        : plan.errors.length
          ? designView ? `${countLabel(plan, plan.count)} · ${t(plan.errors[0])}` : t(plan.errors[0])
          : designView ? `${countLabel(plan, plan.count)} · ${t('Ready to sew')}` : null;
  const countState = designCountState({plan, compileError});
  const glyph = designCountGlyph({plan, compileError, hasObjects});
  // The figure keeps the last count while the design compiles (no plan yet), dimmed beside the working glyph, so the number does not
  // vanish and come back. A design with nothing in it, or one that failed to compile, shows no number.
  if (plan && hasObjects) lastCountValue = formatCount(plan.count, lang);
  if (!hasObjects) lastCountValue = '';
  const countValue = hasObjects && (plan || !compileError) ? lastCountValue : '';
  if (countText !== null) setStatus({count: countText, countFigure: {text: countText, value: countValue, glyph}});
  setStatus({countError: countState.error});
  // A design past the hoop keeps its problem in the issues button, so the desktop count leaves the sentence out in both views.
  setStatus({countStitches: plan && hasObjects && !compileError && plan.errors.length ? countLabel(plan, plan.count) : ''});
  // While the design compiles there is no plan, so the last plan's issues stay on the badge until a finished compile replaces
  // them. A design with nothing in it has no issues to keep.
  if (plan) lastIssues = plan.issues || [];
  if (!hasObjects) lastIssues = [];
  // A hoop problem is one row whatever the compile is doing: its wording, icon and colour come from the live hoop tip, which
  // exists before the compile finishes, so the card does not change wording while a design compiles. A compile issue for the
  // same object is merged into that row; a compile issue with no live hoop tip keeps the compile's wording. An ignored hoop
  // tip hides its row, since the compile still reports the problem and the list is the only place to hide it.
  const ignored = ignoredTips();
  const hoopTips = allTips.filter(w => w.category === 'hoop' && !ignored.has(tipKey(w)));
  const hoopTipOf = (issue: {id: string}) => hoopTips.find(w => w.id === issue.id);
  const ignoredHoop = (issue: {id: string}) => allTips.some(w => w.id === issue.id && w.category === 'hoop' && ignored.has(tipKey(w)));
  const errs = lastIssues.filter(issue => !ignoredHoop(issue) && !hoopTipOf(issue));
  const hoopProblems = hoopTips.map(tip => ({id: tip.id, message: tip.message, tip}));
  const problems = [...hoopProblems, ...errs.map(issue => ({id: issue.id, message: issue.message, tip: undefined}))];
  const listedTips = listedSewingTips({issues: problems, tips});
  setStatus({
    issuesHidden: issueCount({issues: problems, tips: listedTips}) === 0,
    issuesCount: issueCount({issues: problems, tips: listedTips}),
    issuesWarning: problems.length > 0,
    issuesText: [
      problems.length ? t(problems.length === 1 ? '1 issue' : '{n} issues', {n: problems.length}) : '',
      listedTips.length ? t(listedTips.length === 1 ? '1 sewing tip' : '{n} sewing tips', {n: listedTips.length}) : '',
    ]
      .filter(Boolean)
      .join(' · '),
    issuesTitle: [...problems, ...listedTips].map(i => t(i.message)).join('\n'),
    // One row per problem. A hoop problem's row carries its tip's key, so Corregir and Ignorar act on it.
    issuesItems: [
      ...problems.map(problem => ({
        key: problem.tip ? tipKey(problem.tip) : null,
        id: problem.id,
        message: t(problem.message),
        canFix: Boolean(problem.tip?.fix),
        issue: true,
      })),
      ...listedTips.map(tip => ({key: tipKey(tip), id: tip.id, message: t(tip.message), canFix: Boolean(tip.fix), issue: false})),
    ],
  });
  // The figures show only for a compiled design with no errors; any other state shows the sentence in summary.
  const facts: SummaryFact[] | null = plan && hasObjects && !compileError && !plan.errors.length
    ? [
        {name: t('Stitches'), value: formatCount(plan.count, lang)},
        {name: t('Thread needed'), value: `${formatNumber(plan.threads.lengthMm / 1000, lang, 1)} m`},
        {name: t('Colors'), value: String(plan.threads.colours)},
        {name: t('Sewing time'), value: sewTime(plan)},
      ]
    : null;
  setInspectorText({
    facts,
    objectFacts: objectFacts(o, plan, hasObjects && !compileError),
    summary: plan
      ? countLabel(plan, plan.count) +
          ' · ' +
          t(lang === 'es' && plan.threads.colours === 1 ? '{m} m estimated thread · {c} color used' : '{m} m estimated thread · {c} colors used', {
            m: formatNumber(plan.threads.lengthMm / 1000, lang, 1),
            c: plan.threads.colours,
          }) +
        ' · ' +
        (lang === 'es' && sewTime(plan) === '1 min' ? t('about 1 min to sew') : t('about {t} to sew', {t: sewTime(plan)})) +
        (plan.errors.length ? ' · ' + plan.errors.map(e => t(e)).join(' ') : '')
      : compileError
        ? t('⚠ Can\'t compile: {e}', {e: t(compileError)})
        // While the design compiles the top bar's stitch count shows it; the Document panel says nothing rather than repeat it.
        : documentNow().doc.objects.length ? '' : 'No generated stitches.',
  });
}

/**
 * Wires the transform and pivot commands. With a pivot set, the rotation field turns the whole selection by the change
 * about the pivot; without one, each object's own rotation is set.
 */
export function configureInspector(next: InspectorApi) {
  api = next;
  transformActions.commit = (field, text) => {
    if (!selState().selected) return;
    if (field === 'rotation') {
      const v = Number(text);
      if (!Number.isFinite(v)) return;
      const pivot = pivotState.get().pivot;
      if (pivot) {
        const turn = ((v - (Number(selectedObject()?.rotation) || 0)) + 540) % 360 - 180;
        if (turn) {
          wired().edit([{op: 'rotate', ids: [...selState().multi], angle: turn, cx: pivot[0], cy: pivot[1]}]);
        }
        return;
      }
      wired().edit([{op: 'transform', id: selState().selected, rotation: v}]);
      return;
    }
    const key = {posX: 'x', posY: 'y', sizeW: 'width', sizeH: 'height'} as const;
    wired().edit([{op: 'transform', id: selState().selected, [key[field]]: Number(text)}]);
  };
  pivotActions.togglePick = () => {
    const cur = pivotState.get();
    pivotState.set({...cur, picking: !cur.picking});
  };
  pivotActions.reset = () => {
    pivotState.set({pivot: null, picking: false});
    wired().render();
    wired().refreshCanvas();
  };
}
