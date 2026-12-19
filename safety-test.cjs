const fs=require('fs'),{JSDOM}=require('jsdom'),assert=require('node:assert/strict');
const app=fs.readFileSync('build/static/index.html','utf8').replace('<script>',()=>'<script>'+fs.readFileSync('playground/demo.js','utf8')+'</script><script>');
const w=new JSDOM(app,{runScripts:'dangerously',beforeParse(w){w.scrollTo=()=>{}}}).window;
const d=w.document,$=id=>d.getElementById(id),phone=w.Phone;
const initial=phone.load(),rows=JSON.parse(initial);
let writes=0,requests=[],closed=0;
for(const [t,kind,pre] of [
 [1,'合同'],[4,'单位资料'],[5,'发票'],[6,'其他附件'],[3,'收付款凭证'],
 [7,'合同关联资料',{contract:'contract201',project:'project01'}],
 [8,'分配凭证',{part:'contract101project01',source:'paycontract101project01'}],
 [9,'预约凭证',{part:'contract101project01'}],[10,'杂费凭证',{project:'project01'}],
 [11,'供应商资料',{project:'project01'}]
]){
 w.tab(0);w.edit(t,'',pre);
 assert.equal($('addOriginal').textContent,'＋ 添加'+kind);
 $('addOriginal').click();assert.equal($('panelTitle').textContent,'从哪里添加'+kind+'？');w.hidePanel();
 if(t===3)for(const [id,label] of [['contract101','回款凭证'],['contract201','付款凭证']]){
  $('f_contract').value=id;$('f_contract').onchange();assert.equal($('fileHeading').textContent,label);
  assert.equal($('addOriginal').textContent,'＋ 添加'+label)
 }
}
w.tab(0);w.go({agent:true});assert.equal($('askLocal').textContent,'关键词查账');assert.ok(!$('askAI'));
phone.configure=()=>true;w.render();assert.equal($('askAI').textContent,'配置 AI 接口');w.tab(0);
Object.assign(phone,{agentInfo:()=>JSON.stringify({url:'https://example.invalid/v1/chat/completions',model:'mock'}),
 plan:(...a)=>requests.push(a),save:()=>{writes++;return true},restored:()=>initial,finishRestore:ok=>{assert.equal(ok,false);closed++}});
w.go({agent:true});
assert.equal($('askAI').textContent,'问 AI');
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
w.finishPlan('plancontract202project02');$('f_amount').value='12000';$('f_date').value=repeat.date;
d.querySelector('footer .primary').click();$('saveAnyway').click();assert.equal(writes,0,'existing overpayment guard must still apply');
const eligible=rows.map(x=>x.id===repeat.id||x.source===repeat.id?{...x,amount:50000}:x);
phone.load=()=>JSON.stringify(eligible);w.loadLedger();w.finishPlan('plancontract202project02');$('f_amount').value='500';$('f_date').value=repeat.date;
d.querySelector('footer .primary').click();$('saveAnyway').click();assert.equal(writes,1);
console.log('PASS local tools, cloud confirmation, invalid plans, read-only trial, duplicate guards and allowed repeat payments');
w.close()
