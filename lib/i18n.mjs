import {readFileSync} from 'node:fs';
const catalog=JSON.parse(readFileSync(new URL('../public/translations.json',import.meta.url),'utf8'));
export function translator(language){const lang=['fr','rw'].includes(language)?language:'en';return value=>catalog[value]?.[lang]||value}
export function translateSheets(sheets,language){
 const t=translator(language);
 return Object.fromEntries(Object.entries(sheets).map(([title,[headers,...rows]])=>[t(title),[headers.map(t),...rows.map(row=>row.map((cell,i)=>['Status','Acknowledgment','Role','Action','Type'].includes(headers[i])?t(cell):cell))]]));
}
