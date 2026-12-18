const fs=require('fs'),{JSDOM}=require('jsdom'),assert=require('node:assert/strict');
const app=fs.readFileSync('build/static/index.html','utf8').replace('<script>',()=>'<script>'+fs.readFileSync('playground/demo.js','utf8')+'</script><script>');
const w=new JSDOM(app,{runScripts:'dangerously',beforeParse(w){w.scrollTo=()=>{}}}).window;
const d=w.document,$=id=>d.getElementById(id),phone=w.Phone;
const initial=phone.load(),rows=JSON.parse(initial);
let writes=0,requests=[],closed=0;
Object.assign(phone,{agentInfo:()=>JSON.stringify({url:'https://example.invalid/v1/chat/completions',model:'mock'}),
 plan:(...a)=>requests.push(a),save:()=>{writes++;return true},restored:()=>initial,finishRestore:ok=>{assert.equal(ok,false);closed++}});
w.go({agent:true});
function query(text,expected){
 $('question').value=text;$('askLocal').click();assert.match($('answer').textContent,expected);
}
$('question').value='不存在的公司还有多少待回款';$('askLocal').click();
assert.ok($('accept'));assert.doesNotMatch($('answer').textContent,/38,000/);w.hidePanel();
query('「不存在的公司」还有多少待回款',/没有匹配/);
query('谁还没回款？',/¥38,000/);
query('还有多少待付？',/¥20,600/);
query('哪些款到期了？',/待回 ¥14,000 · 待付 ¥15,000/);
query('今年哪个客户利润最高？',/青溪书院.*¥34,600.*合计 ¥56,000/);
query('书院网络升级增加成本 2 万，毛利还剩多少？',/¥14,600.*16.98%/);
query('山岚科技采购合同',/¥67,600/);
query('已付款但没收齐发票',/没有匹配/);
query('书院网络升级还有多少待回款',/¥24,000/);
query('青溪书院的合同',/¥86,000/);
query('查采购合同',/¥81,600/);
query('帮我检查账本',/到期未结.*已付未足额收票.*项目毛利/);
query('删除所有合同',/只读助手/);
query('书院网络升级还有多少待回款',/¥24,000/);
assert.equal(requests.length,0);
w.runAgent(true);w.hidePanel();assert.equal(requests.length,0);
w.runAgent(true);$('accept').click();
const [url,model,rules,input,id]=requests[0];assert.equal(input,$('question').value);
assert.doesNotMatch(rules,/山岚科技|青溪书院|contract101/);
w.agentReply(id,JSON.stringify({tool:'ar',keyword:'书院网络升级'}));assert.match($('answer').textContent,/24,000/);
for(const bad of [{tool:'del'},{tool:'ap',keyword:'山岚科技'},{tool:'ar',execute:'delete'},null,{tool:'constructor'},{tool:'<img>'}]){
 w.agentReply(id,JSON.stringify(bad));assert.doesNotMatch($('answer').textContent,/¥/);assert.ok(!$('answer').querySelector('img'));
}
w.sampleAsk(3);w.agentReply(id,'{"tool":"ar"}');assert.match($('answer').textContent,/20,600/);
w.tab(0);w.trialReady();assert.match(d.querySelector('.trial').textContent,/内容不同 0/);
$('trialQ').value='青溪书院';$('trialQ').oninput();assert.match($('trialRows').textContent,/青溪书院/);w.hidePanel();
assert.equal(closed,1);assert.equal(writes,0);
const pay=rows.find(x=>x.t===3);
w.edit(3,'',{contract:pay.contract});$('f_amount').value=String(pay.amount/100);$('f_date').value=pay.date;
d.querySelector('footer .primary').click();assert.ok($('saveAnyway'));w.hidePanel();assert.equal(writes,0);
const expense=rows.find(x=>x.t===10);
assert.ok(w.duplicateCheck({...expense,id:'anotherexpense'}));w.hidePanel();
const duplicate=rows.find(x=>x.t===5);
w.edit(5,'',{contract:duplicate.contract});assert.ok(w.duplicateCheck({...duplicate,id:'anotherinvoice'}));assert.ok(!$('saveAnyway'));w.hidePanel();
const copy=rows.find(x=>x.t===1);w.edit(1);assert.ok(w.duplicateCheck({...copy,id:'anothercontract'}));w.hidePanel();
assert.equal(writes,0);
const less=rows.filter(x=>x.id!=='invoicecontract201');phone.load=()=>JSON.stringify(less);w.loadLedger();w.go({agent:true});
query('已付款但没收齐发票',/¥35,000/);
w.tab(0);const repeat=rows.find(x=>x.t===3&&x.amount===1200000);
w.edit(3,'',{contract:repeat.contract});$('f_amount').value='12000';$('f_date').value=repeat.date;
d.querySelector('footer .primary').click();$('saveAnyway').click();assert.equal(writes,0,'existing overpayment guard must still apply');
const eligible=rows.map(x=>x.id===repeat.id||x.source===repeat.id?{...x,amount:50000}:x);
phone.load=()=>JSON.stringify(eligible);w.loadLedger();w.edit(3,'',{contract:repeat.contract});$('f_amount').value='500';$('f_date').value=repeat.date;
d.querySelector('footer .primary').click();$('saveAnyway').click();assert.equal(writes,1);
console.log('PASS local tools, cloud confirmation, invalid plans, read-only trial, duplicate guards and allowed repeat payments');
w.close()
