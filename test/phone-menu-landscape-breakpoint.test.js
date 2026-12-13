// The phone Menu and the short-landscape top bar switch at the same width. Large landscape phones (932x430, 915x412)
// are short and wider than 900 px, so the Menu must cover every width the landscape phone query covers.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const phoneSheet = readFileSync(new URL('../src/phoneSheetState.ts', import.meta.url), 'utf8');
const tabletLayout = readFileSync(new URL('../src/tabletLayoutState.ts', import.meta.url), 'utf8');

function constant(source, name) {
 const match = source.match(new RegExp(`const ${name} = '([^']+)';`));
 assert.ok(match, `${name} is defined`);
 return match[1];
}

// The widest width named by a `(max-width: N px)` in a media query, for the landscape-short clause.
function landscapeShortWidth(query) {
 const clause = query.match(/\(max-height: 500px\) and \(max-width: (\d+)px\)/);
 assert.ok(clause, 'the query has a short-landscape clause');
 return Number(clause[1]);
}

test('the phone Menu covers every short-landscape width the top bar covers', () => {
 const menu = constant(phoneSheet, 'PHONE_MENU_QUERY');
 const landscape = constant(tabletLayout, 'LANDSCAPE_PHONE_QUERY');
 assert.equal(landscapeShortWidth(menu), landscapeShortWidth(landscape));
});

test('a 932x430 and a 915x412 landscape phone get the phone Menu', () => {
 const menu = constant(phoneSheet, 'PHONE_MENU_QUERY');
 const width = landscapeShortWidth(menu);
 for (const w of [915, 932]) assert.ok(w <= width, `${w} px wide is inside the phone Menu query`);
});
