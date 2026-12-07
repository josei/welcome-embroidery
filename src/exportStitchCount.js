// @ts-check
/**
 * The stitch count a machine file holds, as its writer produces it, beside the count the preview shows. The preview
 * counts the plan as compiled; some writers keep long moves whole, so the two can differ.
 * @typedef {{revision: number, written: number, preview: number}} WrittenStitchCount
 * `revision` is the document revision the count was made for; `written` is the stitches in the file the chosen writer
 * produces; `preview` is the stitches the preview and playback count.
 */

/**
 * The two counts to show when the file holds a different number of stitches from the preview; null when they agree.
 * @param {WrittenStitchCount} count
 * @returns {{written: number, preview: number} | null}
 */
export function differingStitchCount(count) {
  return count.written === count.preview ? null : {written: count.written, preview: count.preview};
}

/**
 * The reader that reads back the file a writer produces. PES6 is written as a PES file, so it is read with the PES reader.
 * @param {string} format the export format the writer was given
 * @returns {string}
 */
export function readBackFormat(format) {
  return format === 'pes6' ? 'pes' : format;
}
