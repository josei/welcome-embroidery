// @ts-check
// The toasts on screen and the message log, shared by the toast stack, the Messages dialog and editorChrome's toast().
// The clock and the timers live here; the rules live in toastQueue.js.
import {createToastQueue} from './toastQueue.js';

/** @typedef {import('./toastQueue.js').ToastKind} ToastKind */

const queue = createToastQueue();
let logOpen = false;
// True when a message was logged since the log was last opened. Only the top bar's Messages icon reads it.
let unread = false;
/** @type {ReturnType<typeof snapshot>} */
let current = snapshot();
/** @type {Set<() => void>} */
const listeners = new Set();
/** @type {ReturnType<typeof setTimeout> | null} */
let timer = null;

function snapshot() {
  return {visible: queue.visible(), log: queue.log(), logOpen, unread};
}

function emit() {
  current = snapshot();
  for (const listener of listeners) listener();
  arm();
}

/** Wakes up when the next confirmation ends, so it leaves the screen on time even if nothing else renders. */
function arm() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  const next = queue.nextExpiry();
  if (next === null) return;
  timer = setTimeout(() => {
    timer = null;
    if (queue.expire(Date.now()).length) emit(); else arm();
  }, Math.max(0, next - Date.now()));
}

export const toastState = {
  /** @param {() => void} listener */
  subscribe(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  get: () => current,
};

export const toastActions = {
  /**
   * @param {string} text
   * @param {ToastKind} [kind]
   * @param {import('./toastQueue.js').ToastAction | null} [action] a button on the toast, e.g. Undo
   * @param {boolean} [hint] a tool hint, which replaces any other tool hint on screen
   * @returns {number}
   */
  push(text, kind = 'status', action = null, hint = false) {
    const id = queue.push(text, kind, Date.now(), action, hint);
    if (!logOpen) unread = true;
    emit();
    return id;
  },
  /** Removes the confirmations and tool hints on screen, e.g. when the user types or selects. Errors stay. */
  dismissStatus() { queue.dismissStatus(); emit(); },
  /** Removes the tool hint on screen, e.g. when its step has ended. */
  clearHints() { queue.clearHints(); emit(); },
  /** @param {number} id */
  hold(id) { queue.pause(id, Date.now()); emit(); },
  /** @param {number} id */
  release(id) { queue.resume(id, Date.now()); emit(); },
  /** @param {number} id */
  dismiss(id) { queue.dismiss(id); emit(); },
  /** @param {boolean} open */
  setLogOpen(open) { logOpen = open; if (open) unread = false; emit(); },
};
