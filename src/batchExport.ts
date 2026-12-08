import {documentNow} from './documentState.js';
import {selState} from './selectionState.js';
import {batchDocuments, batchPlan} from './engine.js';
import {arrayState} from './arrayState.js';
import {batchNames, batchState, setBatchFields} from './batchState.js';
import {download, designLabel, exportStem, forWorker} from './appHelpers.js';
import {t} from './i18n.js';

/** What the batch export needs from the editor, supplied by app.js. */
export interface BatchApi {
  /** Compiles one hooped document to the chosen machine format in the stitch worker. */
  request(data: Record<string, unknown>): Promise<{bytes: BlobPart}>;
  /** Loads the fonts the export needs before it runs. */
  ensureFonts(): Promise<void>;
  /** Shows a short message to the user. */
  toast(message: string, kind?: 'status' | 'error'): void;
}

/** A document object, typed with the one field the batch exports read. */
interface ExportObject {
  id: string;
  thread?: string;
}

let api: BatchApi | null = null;

/** Wires the editor commands the batch export needs, once. */
export function configureBatchExport(next: BatchApi) {
  api = next;
}

/** The wired editor commands. app.js calls configureBatchExport before the button can export. */
function wired(): BatchApi {
  if (!api) throw Error('The batch export is not wired.');
  return api;
}

/** How many copies the batch holds: one per name, or the array panel's copies count when there are no names. */
function copiesFor(names: string[]): number {
  return names.length || Math.max(1, Math.round(Number(arrayState.get().count)) || 1);
}

/**
 * Records how many copies fit one hoop for the current document and how many hoops they need. Both are zero when the
 * design does not fit in one hoop.
 */
export function syncBatchInfo() {
  const copies = copiesFor(batchNames());
  const p = batchPlan(documentNow().doc as Parameters<typeof batchPlan>[0], {copies});
  const next = {perHoop: p?.perHoop ?? 0, hoops: p?.hoopsNeeded ?? 0};
  const cur = batchState.get();
  // Only changed counts go to the store, so a render that does not move them leaves the sheet alone.
  if (next.perHoop !== cur.perHoop || next.hoops !== cur.hoops) setBatchFields(next);
}

/**
 * Exports one machine file per name (or per copy, when the names box is empty) in the given format, in the selected
 * object's thread colour. Each name's file is the design with that name in its name-drop lettering. Returns how many files it wrote.
 */
export async function exportBatchPerName(format: string): Promise<number> {
  const names = batchNames();
  const groups: Array<string[] | null> = names.length ? names.map(name => [name]) : Array.from({length: copiesFor(names)}, () => null);
  const base = exportStem(documentNow().doc.name);
  // The engine stores objects as plain records; these are the fields this export reads.
  const objects = documentNow().doc.objects as ExportObject[];
  const color = objects.find(o => o.id === selState().selected)?.thread || '#527461';
  const ext = format === 'pes6' ? 'pes' : format;
  const docs = groups.map(group => {
    const planned = batchDocuments(documentNow().doc as Parameters<typeof batchDocuments>[0], {copies: 1, names: group});
    if (!planned.length) throw Error(t('The design does not fit in one hoop.'));
    return {name: group?.[0], doc: planned[0]};
  });
  await wired().ensureFonts().catch(() => {});
  for (const [i, {name, doc}] of docs.entries()) {
    const result = await wired().request({type: 'export', document: forWorker(doc), format, color, label: designLabel(doc)});
    const stem = name ? exportStem(name) : `${base}-${i + 1}`;
    download(result.bytes, `${stem}.${ext}`, 'application/octet-stream');
  }
  return docs.length;
}

/**
 * Exports one machine file per hoop: the batch names, or plain copies of the whole design, in the given format and the
 * selected object's thread colour, named `<base>-hoop<N>.<ext>`. Returns how many files it wrote.
 */
export async function exportBatchPerHoop(format: string): Promise<number> {
  const names = batchNames();
  const copies = copiesFor(names);
  const docs = batchDocuments(documentNow().doc as Parameters<typeof batchDocuments>[0], {
    copies,
    names: names.length ? names : null,
  });
  if (!docs.length) throw Error(t('The design does not fit in one hoop.'));
  await wired().ensureFonts().catch(() => {});
  const base = exportStem(documentNow().doc.name);
  // The engine stores objects as plain records; these are the fields this export reads.
  const objects = documentNow().doc.objects as ExportObject[];
  const color = objects.find(o => o.id === selState().selected)?.thread || '#527461';
  for (const [i, d] of docs.entries()) {
    const result = await wired().request({type: 'export', document: forWorker(d), format, color, label: designLabel(d)});
    download(result.bytes, `${base}-hoop${i + 1}.${format === 'pes6' ? 'pes' : format}`, 'application/octet-stream');
  }
  return docs.length;
}
