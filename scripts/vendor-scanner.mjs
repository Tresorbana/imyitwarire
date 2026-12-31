import fs from 'node:fs/promises';
await fs.mkdir('public/vendor',{recursive:true});
await fs.copyFile('node_modules/@zxing/browser/umd/zxing-browser.min.js','public/vendor/zxing-browser.min.js');
const browser=await fs.readFile('node_modules/@zxing/browser/LICENSE','utf8'),library=await fs.readFile('node_modules/@zxing/library/LICENSE','utf8');
await fs.writeFile('public/vendor/zxing-LICENSE.txt','ZXing browser (MIT)\n\n'+browser+'\n\nZXing library (Apache-2.0)\n\n'+library);
console.log('Pinned scanner browser bundle and licenses copied.');
