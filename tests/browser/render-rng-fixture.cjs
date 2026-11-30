const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
// Combat tests force Math.random for catches, but Three material caches need unique IDs.
// The caller saves the original RNG as renderUuidRandom in its existing init script.
module.exports=async page=>page.route('**/vendor/three.core.js*',route=>{
 const src=fs.readFileSync(path.resolve(__dirname,'../../vendor/three.core.js'),'utf8'),start=src.indexOf('function generateUUID() {'),end=src.indexOf('\n}',start)+2;
 assert.ok(start>=0&&end>start);const fn=src.slice(start,end);assert.equal((fn.match(/Math\.random\(\)/g)||[]).length,4);
 route.fulfill({contentType:'text/javascript',body:src.slice(0,start)+fn.replaceAll('Math.random()','globalThis.renderUuidRandom()')+src.slice(end)});
});
