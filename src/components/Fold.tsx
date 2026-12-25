import type {ReactNode} from 'react';

// A collapsible section in the Properties panel. It is a native details element, so the browser keeps the open state
// and keyboard handling; the heading draws the same chevron as the Menu's rows instead of the platform's marker.
export function Fold({id, className, hidden, dataSec, dataScope, open, onToggle, summary, children}: {
 id?: string;
 /** The panel's own section class, kept so the existing section rules still apply. */
 className: string;
 hidden?: boolean;
 /** Marks the section for the panel's section list, which the layout and the tests walk. */
 dataSec?: boolean;
 /** Which part of Properties the section belongs to: the object under a selection, or the document. */
 dataScope?: 'object' | 'document';
 open?: boolean;
 onToggle?: (open: boolean) => void;
 summary: ReactNode;
 children: ReactNode;
}) {
 return (
  <details id={id} className={`fold ${className}`} hidden={hidden} data-sec={dataSec ? '' : undefined} data-scope={dataScope} open={open}
   onToggle={onToggle ? e => onToggle(e.currentTarget.open) : undefined}>
   <summary className="fold-summary">
    <svg className="icon fold-chevron" aria-hidden="true"><use href="#i-chevron-right" /></svg>
    <span>{summary}</span>
   </summary>
   {children}
  </details>
 );
}
