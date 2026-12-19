// @ts-check
// What the status run's design count and issues chip show for a compile. Kept apart from the editor so a unit test can
// check the state without a browser.

/**
 * The design count's state, in every view. `figure` is whether a compile that did not fail gives a count, which a phone or
 * tablet shows as an icon and its number. `error` is whether the design has an error (a compile failure, or an object past
 * the hoop), which the bar shows in the warning colour.
 * @param {{plan: {errors?: unknown[]} | null | undefined, compileError: string | null | undefined}} input
 */
export function designCountState({plan, compileError}) {
  return {
    figure: Boolean(plan && !compileError),
    error: Boolean(compileError) || Boolean(plan?.errors?.length),
  };
}

/**
 * The objects the issues chip points at, each once and in the order they were reported. A past-the-hoop issue and a
 * sewing tip about the same object share its id, so the chip counts and cycles through that object once.
 * @param {{issues?: {id: string}[], tips?: {id: string}[]}} lists
 * @returns {string[]}
 */
export function issueObjectIds({issues = [], tips = []}) {
  return [...new Set([...issues, ...tips].map(item => item.id))];
}

/**
 * The sewing tips the issues list shows. A hoop tip about an object that the compile already reports past the hoop is left out:
 * the compile's issue gives the overrun, so the tip would say the same thing twice. The tip stays on the object's card.
 * @template {{id: string, category?: string}} T
 * @param {{issues?: {id: string}[], tips?: T[]}} lists
 * @returns {T[]}
 */
export function listedSewingTips({issues = [], tips = []}) {
  return tips.filter(tip => !(tip.category === 'hoop' && issues.some(issue => issue.id === tip.id)));
}

/**
 * How many objects the issues chip counts: each object that has an issue or a sewing tip, counted once.
 * @param {{issues?: {id: string}[], tips?: {id: string}[]}} lists
 */
export function issueCount(lists) {
  return issueObjectIds(lists).length;
}

/**
 * Which glyph the phone or tablet count shows: `ready` when the design compiled with nothing outside the hoop, `working`
 * while a compile is pending, `idle` when there is nothing to sew yet, and `error` when the compile failed or an object is
 * past the hoop.
 * @param {{plan: {errors?: unknown[]} | null | undefined, compileError: string | null | undefined, hasObjects: boolean}} input
 * @returns {'ready' | 'working' | 'idle' | 'error'}
 */
export function designCountGlyph({plan, compileError, hasObjects}) {
  if (compileError) return 'error';
  if (!hasObjects) return 'idle';
  if (!plan) return 'working';
  return plan.errors?.length ? 'error' : 'ready';
}
