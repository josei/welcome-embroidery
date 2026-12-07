// A figure shown as a number with its word, or as an icon and its number on a phone or tablet, where a sentence would not fit.
// The icon, when given, comes from the desktop's icon set, or a glyph drawn in its style where the desktop has none. The full
// sentence is the figure's accessible name and its tooltip, so a screen reader and a hover still get the words.
// A word, when given, sits beside the number for a reader who cannot tell the icon's meaning at a glance. Its state, when given,
// is set as data-state so the styles can draw live, zero and pending values without relying on hover.
export function Figure({icon, word, value, label, state}: {icon?: string; word?: string; value: string; label: string; state?: string}) {
 return (
  <span className="figure" role="img" aria-label={label} title={label} data-state={state}>
   {icon && <svg className="icon" aria-hidden="true" focusable="false"><use href={`#${icon}`} /></svg>}
   {word && <span className="figure-word" aria-hidden="true">{word}</span>}
   <span className="figure-value" aria-hidden="true">{value}</span>
  </span>
 );
}
