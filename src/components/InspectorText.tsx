import {Fragment, useSyncExternalStore} from 'react';
import {inspectorTextState} from '../inspectorTextState.js';
import {layoutState} from '../layoutState.js';
import {FormFacts} from './FormControls';
import {useHoopInProperties} from './HoopFields';
// The inspector heading, the design summary line and a stitch layer's source details, rendered by React. Ids match the
// markup they replaced, because app.js looked them up by id.
export function SelectionHeading() {
 const {heading} = useSyncExternalStore(inspectorTextState.subscribe, inspectorTextState.get);
 const layout = useSyncExternalStore(layoutState.subscribe, layoutState.get);
 return <h3 id="selected" hidden={layout.objectHeadingHidden}>{heading}</h3>;
}

// A compiled design shows its four figures as form rows, on every layout, the same rows as the stacked panel. Any other state
// keeps its one line of text.
export function DesignSummary() {
 const {summary, facts} = useSyncExternalStore(inspectorTextState.subscribe, inspectorTextState.get);
 const stacked = useHoopInProperties();
 if (facts) return <FormFacts id="stats" facts={facts} />;
 // While compiling, the phone form shows no status row; the top bar's stitch count carries the state.
 if (stacked && summary === 'Compiling…') return <p id="stats" hidden />;
 return <p id="stats">{summary}</p>;
}

// The selected object's own figures, the last row of its Properties. Nothing is drawn until the design has compiled.
export function ObjectSummary() {
 const {objectFacts} = useSyncExternalStore(inspectorTextState.subscribe, inspectorTextState.get);
 if (!objectFacts) return null;
 return <FormFacts id="objStats" facts={objectFacts} />;
}

export function SourceInfo() {
 const {source} = useSyncExternalStore(inspectorTextState.subscribe, inspectorTextState.get);
 return (
  <section id="sourceInfo" hidden={!source}>
   {source && <>
    <strong>{source.format}</strong>
    {source.meta && <><br />{source.meta}</>}
    {source.details.map((line, i) => <Fragment key={i}><br />{line}</Fragment>)}
    {source.warnings.length > 0 && <><br /><em>{source.warnings.map((line, i) => <Fragment key={i}>{i ? <br /> : null}{line}</Fragment>)}</em></>}
   </>}
  </section>
 );
}
