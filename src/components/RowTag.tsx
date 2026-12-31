import type {ReactNode} from 'react';

// The summary line both kinds of row show: an optional kind (the stitch type, or a group's member count), then the stitch count
// with its needle figure. The count is its own box and never shrinks, so a long kind cannot cut the number.
export function RowTag({kind, count, countLabel}: {kind: ReactNode | undefined; count: number | undefined; countLabel: string}) {
 const countParts = count !== undefined ? countLabel.match(/^(\S+) (.+)$/) : null;
 return (
  <span className="row-tag">
   {kind}
   {kind && countLabel && <span className="row-sep"> · </span>}
   {countLabel && (
    <span className="row-count" title={countLabel}>
     {countParts ? (
      <>
       <svg className="icon row-count-icon" aria-hidden="true"><use href="#i-needle" /></svg>
       <span className="row-count-num">{countParts[1]}</span>
       <span className="row-count-unit"> {countParts[2]}</span>
      </>
     ) : countLabel}
    </span>
   )}
  </span>
 );
}
