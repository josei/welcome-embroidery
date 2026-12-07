import {useSyncExternalStore} from 'react';

// Where the tool palette sits: along the bottom of the canvas on a phone (the same width the CSS uses to move the rail), and on the left
// everywhere wider. Text that names the tools' place ("on the left", "below") follows this, so it never points at the wrong edge.
const TOOLS_BELOW_QUERY = '(max-width: 600px)';

function subscribe(onChange: () => void) {
 const query = window.matchMedia(TOOLS_BELOW_QUERY);
 query.addEventListener('change', onChange);
 return () => query.removeEventListener('change', onChange);
}

/** Whether the tools run along the bottom of the canvas right now (true) or down its left side (false). */
export function useToolsBelow(): boolean {
 return useSyncExternalStore(subscribe, () => window.matchMedia(TOOLS_BELOW_QUERY).matches);
}
