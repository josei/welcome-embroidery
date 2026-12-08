import {documentNow} from './documentState.js';
import {selectedObject} from './selectionCommands.js';
import {exportFormatState, exportKind} from './exportFormatState.js';
import {EMPTY_EXPORT_REASON, exportDialogState, setExportDialog} from './exportDialogState.js';
import {download, designExportStem, designLabel, exportStem, forWorker} from './appHelpers.js';
import {exportAppliqueTemplates, exportPrintTemplate, exportSvg, jefWarnings, sewingWorksheet} from './engine.js';
import type {WrittenStitchCount} from './exportStitchCount.js';
import {exportDxf} from './dxf.js';
import {exportBatchPerHoop, exportBatchPerName} from './batchExport.js';
import {t} from './i18n.js';

/** The compiled plan, as the worksheet and the simulation read it. */
type ExportPlan = Parameters<typeof sewingWorksheet>[1];

/** The formats that are a stitch plan for a machine, and so the ones the worksheet box applies to. */
export const MACHINE_FORMATS = ['jef', 'vp3', 'dst', 'exp', 'pec', 'pes', 'pes6', 'sew', 'u01', 'xxx', 'tbf'];

/** What the export dialog needs from the editor, supplied by app.js. */
export interface ExportApi {
  /** Sends one export job to the stitch worker. */
  request<T = {bytes: BlobPart; plan: ExportPlan}>(data: Record<string, unknown>): Promise<T>;
  /** Loads the fonts the export needs before it runs. */
  ensureFonts(): Promise<void>;
  toast(message: string, kind?: 'status' | 'error'): void;
  render(): void;
  /** Makes the compiled plan the one the simulation and the worksheet use. */
  setPlan(plan: ExportPlan): void;
  /** Waits for a compile that is queued or running, so the export sees the latest edit. Resolves at once when none is pending. */
  settleCompile(): Promise<void>;
}

let api: ExportApi | null = null;

/** The wired editor commands. app.js calls configureExportCommands before the Export button can export. */
function wired(): ExportApi {
  if (!api) throw Error('The export commands are not wired.');
  return api;
}

/** Wires the export commands, once. */
export function configureExportCommands(next: ExportApi) {
  api = next;
}

/** Opens the export dialog; the worksheet row follows the format it reads from the store. */
export function openExportDialog() {
  setExportDialog({open: true, fileStem: ''});
}

/**
 * The file name stem an export gets when the user has not typed one. A document the user named keeps that name; an
 * unnamed one takes its lettering, so "WE" gives WE; with neither, Untitled design.
 */
export function defaultExportStem(): string {
  return designExportStem(documentNow().doc);
}

/** The file name stem an export is built on: the name typed in the export dialog, else the document's. */
function exportBase(): string {
  const typed = exportDialogState.get().fileStem.trim();
  return typed ? exportStem(typed) : defaultExportStem();
}

/** The file name an export of this format downloads as, so the dialog can show it before the download. */
export function exportFileName(format: string): string {
  const base = exportBase();
  if (format === 'dxf') return `${base}.dxf`;
  if (format === 'applique-print') return `${base}-applique-templates.svg`;
  if (format === 'print') return `${base}-template.svg`;
  if (format === 'svg') return `${base}.svg`;
  return `${base}.${format === 'pes6' ? 'pes' : format}`;
}

/**
 * The stitch count the chosen machine format's file holds, from its writer, with the preview's count for comparison.
 * Null for a format that is not a stitch file, or when the writer cannot be read back. Nothing is downloaded.
 */
export async function writtenStitchCount(format: string): Promise<WrittenStitchCount | null> {
  if (!MACHINE_FORMATS.includes(format)) return null;
  const doc = documentNow().doc;
  try {
    const result = await wired().request<WrittenStitchCount>({
      type: 'writtenCount',
      document: forWorker(doc),
      format,
      color: selectedObject()?.thread || '#527461',
      label: designLabel(doc),
    });
    return {revision: result.revision, written: result.written, preview: result.preview};
  } catch {
    return null;
  }
}

/** How long one export may take, from the click to the download, before the dialog reports that it did not finish. */
export const EXPORT_TIMEOUT_MS = 10_000;

/**
 * Exports the document in the chosen format, from the dialog's Download button. The dialog stays open on any failure
 * and says why in its own text (the toast sits beneath the modal dialog, so it is not the place for it). A success closes
 * the dialog. Every attempt ends, with a file or a named error, within EXPORT_TIMEOUT_MS.
 */
export async function exportCurrent() {
  if (exportDialogState.get().busy) return;
  if (!(documentNow().doc.objects ?? []).length) { setExportDialog({error: EMPTY_EXPORT_REASON}); return; }
  const job = {abandoned: false};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      job.abandoned = true;
      reject(Error(`The export did not finish within ${EXPORT_TIMEOUT_MS / 1000} seconds. Try again, or simplify the design.`));
    }, EXPORT_TIMEOUT_MS);
  });
  setExportDialog({busy: true, error: ''});
  try {
    await Promise.race([runExport(job), timeout]);
  } catch (error) {
    if ((error as Error).name !== 'AbortError') setExportDialog({error: (error as Error).message});
  } finally {
    clearTimeout(timer);
    setExportDialog({busy: false});
  }
}

/** One export attempt. Throws on failure; `job.abandoned` is set when the timeout has already reported it. */
async function runExport(job: {abandoned: boolean}) {
  await wired().ensureFonts().catch(() => {});
  if (job.abandoned) return;
  await wired().settleCompile();
  if (job.abandoned) return;
  // The store types the document loosely; the engine validates it before any export reads it.
  const doc = documentNow().doc as Parameters<typeof exportDxf>[0];
  const format = exportFormatState.get().format;
  if ((exportDialogState.get().perName || exportDialogState.get().perHoop) && MACHINE_FORMATS.includes(format)) {
    const perName = exportDialogState.get().perName;
    const count = perName ? await exportBatchPerName(format) : await exportBatchPerHoop(format);
    setExportDialog({open: false});
    wired().toast(perName
      ? t('{n} {fmt} files exported, one per name.', {n: count, fmt: exportKind(format)})
      : t('{n} {fmt} files exported, one per hoop.', {n: count, fmt: exportKind(format)}));
    return;
  }
  if (format === 'dxf') {
    const result = exportDxf(doc);
    const skipped = Object.values(result.skipped as Record<string, number>).reduce((a, b) => a + b, 0);
    download(result.text, exportFileName('dxf'), 'application/dxf');
    setExportDialog({open: false});
    const skippedNote = !skipped ? '' : skipped === 1 ? ` ${t('1 stitch layer skipped (no outline).')}` : ` ${t('{n} stitch layers skipped (no outline).', {n: skipped})}`;
    wired().toast(t('DXF file downloaded ({file}).', {file: exportFileName('dxf')}) + skippedNote);
    return;
  }
  if (format === 'applique-print') {
    const svg = exportAppliqueTemplates(doc);
    download(svg, exportFileName('applique-print'), 'image/svg+xml');
    setExportDialog({open: false});
    wired().toast(t('Appliqué templates downloaded ({file}). Print at 100% and check the 10 mm bar before cutting fabric.', {file: exportFileName('applique-print')}));
    return;
  }
  if (format === 'print') {
    download(exportPrintTemplate(doc), exportFileName('print'), 'image/svg+xml');
    setExportDialog({open: false});
    wired().toast(t('Print template downloaded ({file}). Print it at 100% and check the 10 mm bar before placing fabric.', {file: exportFileName('print')}));
    return;
  }
  if (format === 'svg') {
    download(exportSvg(doc), exportFileName('svg'), 'image/svg+xml');
    setExportDialog({open: false});
    wired().toast(t('SVG file downloaded ({file}) (design only, not a stitch plan).', {file: exportFileName('svg')}));
    return;
  }
  const revision = documentNow().doc.revision;
  const result = await wired().request({
    type: 'export',
    document: forWorker(documentNow().doc),
    format,
    color: selectedObject()?.thread || '#527461',
    label: designLabel(documentNow().doc),
  });
  if (job.abandoned) return;
  if (result.plan.revision !== revision || revision !== documentNow().doc.revision) {
    throw Error(t('The document changed during export. Export the current revision again.'));
  }
  wired().setPlan(result.plan);
  const chosen = exportFormatState.get().format;
  download(result.bytes, exportFileName(chosen), 'application/octet-stream');
  const dialog = exportDialogState.get();
  const withSheet = MACHINE_FORMATS.includes(chosen) && dialog.withWorksheet;
  if (withSheet) {
    download(sewingWorksheet(doc, result.plan, dialog.worksheetFormat),
      `${exportBase()}-worksheet.${dialog.worksheetFormat === 'svg' ? 'svg' : 'txt'}`,
      dialog.worksheetFormat === 'svg' ? 'image/svg+xml' : 'text/plain');
  }
  wired().render();
  setExportDialog({open: false});
  wired().toast(t('{fmt} file downloaded ({file}).', {fmt: exportKind(chosen), file: exportFileName(chosen)})
    + (withSheet ? t(' The sewing worksheet is downloaded with it.') : '')
    + jefWarnings(result.plan as Parameters<typeof jefWarnings>[0], chosen).map(w => ' ' + t(w)).join(''));
}
