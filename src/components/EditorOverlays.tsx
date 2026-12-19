import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {useModalDialog} from './useModalDialog';
import {KeysDialog} from './KeysDialog';
import {CommandPalette} from './CommandPalette';
import {MessagesDialog} from './ToastStack';
import {IssuesSheet} from './StatusRun';
import {RestoreDialog} from './RestoreDialog';
import {DiscardDialog} from './DiscardDialog';
import {SaveAsDialog} from './SaveAsDialog';
import {TraceDialog} from './TraceDialog';
import {agentLinkState} from '../agentLinkState.js';
import {agentDialogState, copyAgentLink, revokeAgentLink, setAgentDialogOpen} from '../agentDialog.js';
import {EXPORT_FORMAT_GROUPS, EXPORT_FORMATS, MACHINE_BRANDS, exportFormatState, exportKind, formatsForBrand, setExportBrand, setExportFormat, setExportShowAll} from '../exportFormatState.js';
import {t} from '../i18n.js';
import {exportDialogState, setExportDialog} from '../exportDialogState.js';
import {defaultExportStem, exportCurrent, exportFileName, MACHINE_FORMATS, writtenStitchCount} from '../exportCommands.js';
import {differingStitchCount, type WrittenStitchCount} from '../exportStitchCount.js';
import {documentNow, documentState} from '../documentState.js';
import {bundledFontUsage, customFontUsage} from '../engine.js';
import {getFont} from '../fonts.js';
import {fontsDialogState, setFontsDialogOpen} from '../fontsDialogState.js';
import {removeUnusedFonts} from '../fontsDialogCommands.js';
import {SettingsDialog} from './SettingsDialog';
import {CloseButton} from './CloseButton';
import {FormGroup, FormRow, FormSection, FormToggle} from './FormControls';
import {ThreadPopover} from './ThreadPopover';
import {agentReachNote, pageBindScope} from '../agentReach.js';
// The stitch count the chosen format's file holds, when it differs from the preview's. Shown only while the export dialog is open.
function ExportStitchNote({format, open}: {format: string; open: boolean}) {
 const revision = useSyncExternalStore(documentState.subscribe, () => documentNow().doc.revision);
 const [count, setCount] = useState<WrittenStitchCount | null>(null);
 useEffect(() => {
  let current = true;
  setCount(null);
  if (open) void writtenStitchCount(format).then(next => { if (current) setCount(next); });
  return () => { current = false; };
 }, [format, open, revision]);
 const differs = count && count.revision === revision ? differingStitchCount(count) : null;
 if (!differs) return null;
 return (
  <p id={"exportStitchNote"} className={"form-hint"}>
   {t('{fmt}: {n} stitches (the preview shows {p})', {fmt: exportKind(format), n: differs.written, p: differs.preview})}
  </p>
 );
}
// Enter on a select only changes its value. Inside a dialog form, Enter would otherwise submit the form and press the
// default button (Download), so the export format select would start a download as soon as it was chosen.
function keepEnterOnSelect(e: React.KeyboardEvent<HTMLSelectElement>) {
 if (e.key === 'Enter') e.preventDefault();
}
// The dialogs and overlays that sit above the layout. Rendered by React; ids match the markup it replaced, because tests
// and the commands address them.
export function EditorOverlays() {
 const agent = useSyncExternalStore(agentLinkState.subscribe, agentLinkState.get);
 const agentOpen = useSyncExternalStore(agentDialogState.subscribe, agentDialogState.get);
 const exportFormat = useSyncExternalStore(exportFormatState.subscribe, exportFormatState.get);
 const exportDialog = useSyncExternalStore(exportDialogState.subscribe, exportDialogState.get);
 const machineFormats = formatsForBrand(exportFormat.brand);
 // Why the export cannot run: the design's refusal (such as an object past the hoop) first, else the last export's failure.
 const exportProblem = exportDialog.refusal || exportDialog.error;
 const {doc} = useSyncExternalStore(documentState.subscribe, documentState.get);
 const fontsOpen = useSyncExternalStore(fontsDialogState.subscribe, fontsDialogState.get);
 const documentReady = Array.isArray(doc.objects) && fontsOpen; // the store starts empty; the lists are worked out when the dialog opens
 const customFonts = documentReady ? customFontUsage(doc) : [], bundledFonts = documentReady ? bundledFontUsage(doc) : [];
 const agentDialog = useRef<HTMLDialogElement>(null);
 const fontsDialog = useRef<HTMLDialogElement>(null);
 const exportElement = useRef<HTMLDialogElement>(null);
 const agentUrl = useRef<HTMLInputElement>(null);
 // Each dialog is opened with showModal, which React cannot render; the store says whether it should be open.
 useModalDialog(agentDialog, agentOpen);
 useModalDialog(fontsDialog, fontsOpen);
 useModalDialog(exportElement, exportDialog.open);
 return (
  <>
    <dialog id={"agentDialog"} ref={agentDialog} onClose={() => setAgentDialogOpen(false)}>
      <form method={"dialog"}>
        <div className={"dialog-head"}>
          <h2>
            {"Connect an AI agent"}
          </h2>
          <CloseButton type={"submit"} />
        </div>
        <p className={"agent-help"}>
          {"About the agent link: the design you share goes from your own computer (the desktop app) or the self-hosted server you run, to an outside AI service, the one your agent uses. Files the agent exports stay on that computer or server for 7 days."}
        </p>
        <p id={"agentStatus"} role={"status"} aria-live={"polite"}>
          {agent.statusText}
        </p>
        <label className={"agent-field"}>
          {"MCP endpoint (private link)"}
          <input id={"agentUrl"} ref={agentUrl} readOnly={true} spellCheck={"false"} value={agent.url} onFocus={e => e.target.select()} />
        </label>
        <div className={"agent-actions"}>
          <button
            type={"button"}
            id={"agentCopy"}
            disabled={!agent.ready}
            onClick={async () => { if (!(await copyAgentLink())) agentUrl.current?.select(); }}
          >
            {"Copy URL"}
          </button>
          <button type={"button"} id={"agentRevoke"} disabled={!agent.ready} onClick={() => void revokeAgentLink()}>
            {"Revoke & make new link"}
          </button>
        </div>
        <p className={"agent-help"}>
          {"Anyone holding this link can read and edit the design open in this tab, so share it only with your agent. The server only relays the agent's requests while this tab is open. Closing the tab ends the link. "}
          {agentReachNote(pageBindScope())}
          {" In the agent, use "}
          <code>
            {"documentId: \"live\""}
          </code>
          {", for example: “Use the Welcome MCP to draw a leaf badge with BLOOM text on the live document, then export JEF.”"}
        </p>
      </form>
    </dialog>
    {" "}
    <div id={"fontPanel"} className={"font-panel"} role={"dialog"} aria-label={"Choose a font"} hidden={true}>
      <div className={"sheet-head font-head"}>
        <span className={"font-caption"}>{t('Font')}</span>
        <CloseButton id={"fontClose"} />
      </div>
      <div className={"font-tools"}>
        <input id={"fontSearch"} type={"search"} placeholder={"Search 195 fonts…"} aria-label={"Search fonts"} />
        <div className={"font-filter"}>
          <span>{t('Show')}</span>
          <div id={"fontFilter"} className={"font-show"}></div>
        </div>
      </div>
      <div id={"fontList"} className={"font-list"} role={"listbox"} aria-label={"Fonts"}>
      </div>
      <div className={"font-foot"}>
        <button type={"button"} id={"fontLoadFile"}>
          {t('Load TrueType')}
        </button>
        <input id={"fontFile"} type={"file"} accept={".ttf,font/ttf,application/x-font-ttf"} hidden={true} />
        <button type={"button"} id={"organizeFonts"} title={t('List the custom fonts in this document and remove the ones no lettering uses')}
          onClick={() => setFontsDialogOpen(true)}>
          {t('Organize')}
        </button>
      </div>
    </div>
    {" "}
    <dialog id={"fontsDialog"} ref={fontsDialog} aria-labelledby={"fontsTitle"} onClose={() => setFontsDialogOpen(false)}>
      <form method={"dialog"}>
        <div className={"dialog-head"}>
          <h2 id={"fontsTitle"}>
            {"Organize fonts"}
          </h2>
          <CloseButton type={"submit"} />
        </div>
        <ul id={"fontsList"}>
          {customFonts.map(f =>
            <li key={"c" +
              f.id}>{`${f.name}: ${f.uses.length === 1 ? t('used by 1 text object') : t('used by {n} text objects', {n: f.uses.length})}` +
              `${f.uses.length ? ' (' + f.uses.join(', ') + ')' : ''}`}</li>)}
          {bundledFonts.map(f =>
            <li key={"b" +
              f.id}>{`${getFont(f.id)?.name || f.id} ${t('(bundled, not removed)')}: ${f.uses.length === 1 ? t('used by 1 text object') : t('used by {n} text objects', {n: f.uses.length})} ` +
              `(${f.uses.join(', ')})`}</li>)}
        </ul>
        <p id={"fontsEmpty"} className={"sel-hint"} hidden={customFonts.length + bundledFonts.length > 0}>
          {"This document has no custom fonts. Load a .ttf from the font picker to add one."}
        </p>
        <p className={"dlg-note"}>
          {t('Fonts used by text objects are kept. Removing a font that a text object uses is not offered.')}
        </p>
        <button type={"button"} id={"removeUnusedFonts"} disabled={!customFontUsage(doc).some(f => !f.uses.length)} onClick={() => removeUnusedFonts()}>
          {"Remove unused fonts"}
        </button>
      </form>
    </dialog>
    <TraceDialog />
    <KeysDialog />
    <CommandPalette />
    <SettingsDialog />
    <RestoreDialog />
    <DiscardDialog />
    <SaveAsDialog />
    <ThreadPopover />
    <dialog id={"exportDialog"} ref={exportElement} onClose={() => setExportDialog({open: false})}>
      <form method={"dialog"}>
        <div className={"dialog-head"}>
          <h2>
            {t('Export')}
          </h2>
          <CloseButton type={"submit"} />
        </div>
        <FormRow htmlFor={"machine"} label={t("Your machine")}
          note={<span className={"form-caption"}>{t("Check hoop and thread for your machine")}</span>}
          control={
          <select className={"form-field form-select"} id={"machine"} value={exportFormat.brand} onChange={e => setExportBrand(e.target.value)} onKeyDown={keepEnterOnSelect}>
            {MACHINE_BRANDS.map(b => <option key={b.value} value={b.value}>{t(b.label)}</option>)}
          </select>
        } />
        <FormRow htmlFor={"format"} label={t("File format")}
          control={
          <select className={"form-field form-select"} id={"format"} value={exportFormat.format} onChange={e => setExportFormat(e.target.value)} onKeyDown={keepEnterOnSelect}>
            {EXPORT_FORMAT_GROUPS.map(g => (
              <optgroup key={g.group} label={t(g.label)}>
                {EXPORT_FORMATS.filter(f => f.group === g.group && (f.group === 'print' || exportFormat.showAll || machineFormats.includes(f.value)))
                  .map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </optgroup>
            ))}
          </select>
        } />
        <ExportStitchNote format={exportFormat.format} open={exportDialog.open} />
        <FormToggle id={"allFormats"} label={t("Show every format")} checked={exportFormat.showAll} onChange={setExportShowAll} />
        <FormRow htmlFor={"exportFileStem"} label={t("File name")}
          note={<p id={"exportFile"} className={"form-hint"}>
            {t("Output file:")}{" "}
            <code id={"exportFileName"}>
              {exportFileName(exportFormat.format)}
            </code>
          </p>}
          control={
          <input
            id={"exportFileStem"}
            className={"form-field"}
            type={"text"}
            value={exportDialog.fileStem}
            placeholder={defaultExportStem()}
            onChange={e => setExportDialog({fileStem: e.target.value})}
            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
          />
        } />
        <div id={"perFileSection"} hidden={!MACHINE_FORMATS.includes(exportFormat.format)}>
          <FormSection>
            <FormGroup title={t("One file")}>
            <FormToggle id={"perName"} label={t("By name")} checked={exportDialog.perName}
              title={t("Writes one file for each name in the Array sheet's names box, or one per copy when that box is empty")}
              onChange={checked => setExportDialog({perName: checked})} />
            <FormToggle id={"perHoop"} label={t("By hoop")} checked={exportDialog.perHoop}
              title={t("Writes one file for each hoop the batch needs")}
              onChange={checked => setExportDialog({perHoop: checked})} />
            </FormGroup>
          </FormSection>
        </div>
        <div id={"worksheetRow"} hidden={!MACHINE_FORMATS.includes(exportFormat.format)}>
          <FormSection>
            <FormGroup title={t("Sewing sheet")}>
            <FormToggle id={"withWorksheet"} label={t("Include")} checked={exportDialog.withWorksheet}
              onChange={checked => setExportDialog({withWorksheet: checked})} />
            <FormRow htmlFor={"withWorksheetFormat"} label={t("Format")} control={
              <select className={"form-field form-select"} id={"withWorksheetFormat"} disabled={!exportDialog.withWorksheet}
                onKeyDown={keepEnterOnSelect}
                value={exportDialog.worksheetFormat}
                onChange={e => setExportDialog({worksheetFormat: e.target.value === 'svg' ? 'svg' : 'text'})}
              >
                <option value={"text"}>
                  {"Text (.txt)"}
                </option>
                <option value={"svg"}>
                  {"SVG (printable)"}
                </option>
              </select>
            } />
            </FormGroup>
          </FormSection>
        </div>
        {exportProblem ? (
          <p id={"exportError"} role={"alert"} className={"export-error"}>
            {exportProblem}
          </p>
        ) : null}
        {/* Full-width caption: the exported file is not yet sewn on a machine, so the dialog says so before any download. */}
        <p id={"sewnCaveat"} className={"form-hint"}>{"Not sewn on a real machine yet."}</p>
        <div className={"dialog-actions form-row"}>
          {/* A note in the label column, at the caption size: it is not a field's label, so it may wrap. */}
          <span className={"form-action-note"}>{"Export does not save your project. Not yet sewn."}</span>
          <div className={"form-control"}>
            <button
              id={"download"}
              className={"dialog-primary"}
              disabled={exportDialog.busy || Boolean(exportDialog.refusal)}
              aria-busy={exportDialog.busy}
              onClick={e => { e.preventDefault(); void exportCurrent(); }}
            >
              {exportDialog.busy ? t("Downloading…") : t('Download {fmt} file', {fmt: exportKind(exportFormat.format)})}
            </button>
          </div>
        </div>
      </form>
    </dialog>
    <MessagesDialog />
    <IssuesSheet />
    <div id={"openElsewhere"} role={"status"} hidden={true}>
      {"This document is open in another tab. Each tab keeps its own edits and autosave copy."}
    </div>
  </>
 );
}
