const assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),fs=require('node:fs');
require('./build.cjs');
const html=fs.readFileSync('build/playground/index.html','utf8');
const outer=new JSDOM(html,{runScripts:'dangerously',url:'https://example.org/#en'}).window;
assert.equal(outer.document.documentElement.lang,'en');
const src=outer.document.querySelector('iframe').srcdoc;
const w=new JSDOM(src,{runScripts:'dangerously',beforeParse(w){w.scrollTo=()=>{}}}).window;
const doc=w.document;
assert.match(doc.body.innerText||doc.querySelector('#root').textContent,/140,000/);
const original=w.Phone.load();
for(const t of [1,5,4,6]){
 w.tab(t);
 for(const el of doc.querySelectorAll('#segments button')){
  el.click();assert.equal(el.getAttribute('aria-pressed'),'true');
  assert.equal(doc.querySelectorAll('#segments [aria-pressed=true]').length,1)
 }
}
w.tab(0);doc.querySelector('.flowEntry').click();
assert.ok(doc.querySelector('#flowSvg'));assert.equal(doc.querySelector('#flowSum').textContent,'¥81,600');
w.Phone.save('[]');assert.notEqual(w.Phone.load(),original);assert.equal(outer.document.querySelector('iframe').srcdoc,src);
console.log('PASS browser demo, sample totals, filter states, chart');
