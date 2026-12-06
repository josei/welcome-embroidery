// @ts-check
// Moves keyboard focus to the Stitch type control of the selected object: the type button in its form row.
// Used by the I shortcut and by a keyboard add of a shape, so the next key works on the new object. Returns false when
// the control is hidden or disabled, and leaves focus where it is.
export function focusStitchType() {
  const target = document.querySelector('#typeChoice');
  if (!(target instanceof HTMLButtonElement) || target.offsetParent === null || target.disabled) return false;
  target.focus();
  return true;
}
