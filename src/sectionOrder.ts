/**
 * The sections of Properties for one selected object, in the order its kind sets. Properties renders the same list at
 * every size: the phone sheet, the tablet column and the desktop column. With nothing selected it shows the document
 * instead, and these sections are not drawn.
 */
export type ObjectSection = 'text' | 'transform' | 'stitch' | 'path' | 'array' | 'order';

/** The kinds the order table distinguishes. Every other selection (a shape, a path, several objects) uses 'shape'. */
export type SelectionKind = 'text' | 'shape';

const ORDER: Record<SelectionKind, ObjectSection[]> = {
  // Lettering leads with its text, then the transform, the stitches, and the rest.
  text: ['text', 'transform', 'stitch', 'path', 'array', 'order'],
  // Shapes and paths lead with the transform and the stitches; the shape tools, array and sewing order follow.
  shape: ['transform', 'stitch', 'path', 'array', 'order'],
};

/** The object sections in display order for a selection of this kind. */
export function objectSectionOrder(kind: SelectionKind): readonly ObjectSection[] {
  return ORDER[kind];
}

/** The kind the order table reads for an object: lettering is 'text', anything else is 'shape'. */
export function selectionKindOf(objectKind: string | undefined): SelectionKind {
  return objectKind === 'text' ? 'text' : 'shape';
}
