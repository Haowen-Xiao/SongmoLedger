const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
let db=JSON.stringify([{t:4,id:'customer01',name:'客户',role:'客户',files:[]}]);
const w=new JSDOM(fs.readFileSync('build/static/index.html','utf8'),{runScripts:'dangerously',beforeParse(w){
 w.scrollTo=()=>{};w.Phone={load:()=>db,save:s=>{db=s;return true}}
}}).window;
const d=w.document,$=id=>d.getElementById(id);
w.edit(1);
const f=$('f_amount'),hint=$('reading-f_amount');
function type(data,inputType='insertText'){
 const send=name=>f.dispatchEvent(new w.InputEvent(name,{data,inputType,bubbles:true}));
 send('beforeinput');
 f.setRangeText(data||'',f.selectionStart,f.selectionEnd,'end');send('input')
}
f.focus();
for(const c of '123456.78')type(c);
assert.equal(f.value,'123,456.78');assert.equal(hint.textContent,'12 万 3,456.78 元');
f.setSelectionRange(4,4);type(null,'deleteContentBackward');
assert.equal(f.value,'12,456.78');assert.equal(f.selectionStart,2);
type('3');assert.equal(f.value,'123,456.78');assert.equal(f.selectionStart,3);
type(null,'deleteContentForward');assert.equal(f.value,'12,356.78');
f.select();type('1，000，000.05','insertFromPaste');assert.equal(hint.textContent,'100 万 0.05 元');
f.select();type('10,00','insertFromPaste');assert.ok(hint.classList.contains('invalid'));assert.throws(()=>w.money(f.value));
f.select();type('100000','insertFromPaste');assert.equal(hint.textContent,'10 万元');
f.select();type('9999999999.99','insertFromPaste');assert.equal(f.value,'9,999,999,999.99');
assert.equal(w.money(f.value),999999999999);
$('f_org').value='customer01';$('f_name').value='测试合同';d.querySelector('footer .primary').click();
const c=w.list(1)[0];assert.equal(c.amount,999999999999);w.edit(1,c.id);
assert.equal($('f_amount').value,'9,999,999,999.99');w.goBack();assert(!d.querySelector('.veil'));
w.edit(9,'',{part:c.id,amount:1000000});assert.equal($('reading-f_amount').textContent,'1 万元');assert(!$('reading-f_percent'));
w.goBack(true);w.edit(4);assert($('reading-f_limit'));
w.goBack(true);w.edit(10);assert($('reading-feeRemaining'));assert($('reading-f_amount'));
for(let i=0;i<10000;i++){
 const n=Math.floor(Math.random()*1e12);assert.equal(w.money(w.groupedAmount((n/100).toFixed(2))),n)
}
w.close();console.log('PASS separators, cursor, paste, units, cents, reload, 10,000 round trips')
