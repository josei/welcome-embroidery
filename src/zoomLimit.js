// @ts-check
// The 3D view's zoom limit, set from the width of the thread it looks at.

// The view is this many thread diameters tall at the zoom limit: close enough that one stitch fills it, far enough that the
// thread's edges still read as a ribbon rather than a blur.
export const LIMIT_DIAMETERS = 3;

/**
 * The view's height in millimetres at a zoom. The camera sits at framedRadius / zoom from the design's centre, and a lens
 * with a half-height of one unit per unit of distance shows framedRadius / zoom on each half of the view: 2 * r / zoom.
 * @param {number} framedRadius the distance at zoom 1, in millimetres
 * @param {number} zoom
 */
export function viewHeightMm(framedRadius, zoom) {
  return (2 * framedRadius) / zoom;
}

/**
 * The largest zoom the 3D view allows for a thread of the given width. The thread's diameter is its width (a flat ribbon),
 * and the view height at the limit is LIMIT_DIAMETERS of them.
 *
 * This is only meant for the plain 0.5 mm thread. Satin ribbons are wider, and at this cap they fill the view with fewer
 * than LIMIT_DIAMETERS widths, so satin is outside the 3-diameter rule. Satin needs its own cap, decided separately.
 * @param {number} framedRadius the distance at zoom 1, in millimetres
 * @param {number} width the thread's width, in millimetres
 */
export function maxZoom(framedRadius, width) {
  return (2 * framedRadius) / (LIMIT_DIAMETERS * width);
}
