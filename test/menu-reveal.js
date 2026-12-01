// The phone Menu starts most groups folded, so a row is not in the DOM until its group heading is tapped. This taps folded headings
// one at a time until the row is listed, and returns its locator.
export async function revealMenuRow(list,id){
 const row=list.locator(`#${id}`);
 for(;;){
  if(await row.count()) return row;
  const folded=list.locator('.menu-section[aria-expanded="false"]').first();
  if(!(await folded.count())) return row;
  await folded.click();
 }
}

// The group names of the given headings. A group's name is its heading text; the File heading also carries the save status
// (a glyph and one word), which is not part of the name. Passed to evaluateAll, so it uses nothing outside its own body.
export function headingNames(headings){
 return headings.map(el=>{
  const copy=el.cloneNode(true);
  copy.querySelectorAll('.menu-status').forEach(n=>n.remove());
  return copy.textContent.trim();
 });
}
