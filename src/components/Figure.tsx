// A figure shown as an icon and its number on a phone or tablet, where a sentence would not fit. The icon comes from the
// desktop's icon set, or a glyph drawn in its style where the desktop has none. The full sentence is the figure's
// accessible name and its tooltip, so a screen reader and a hover still get the words.
// A word, when given, sits between the glyph and the number for a reader who cannot tell the glyph's meaning at a glance.
export function Figure({icon, word, value, label}: {icon: string; word?: string; value: string; label: string}) {
 return (
  <span className="figure" role="img" aria-label={label} title={label}>
   <svg className="icon" aria-hidden="true" focusable="false"><use href={`#${icon}`} /></svg>
   {word && <span aria-hidden="true">{word}</span>}
   <span aria-hidden="true">{value}</span>
  </span>
 );
}
