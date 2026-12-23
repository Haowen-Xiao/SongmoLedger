const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const ledger=[{id:'org00001',name:'不应发给服务商',role:'供应商',t:4,files:[]},{id:'contract01',org:'org00001',name:'采购测试',side:'采购',code:'CG-001',amount:5000000,t:1,files:[]}];
const calls=[],local=[],configs=[];
let writes=0,cfg={url:'https://example.invalid/v1/responses',model:'text-model',vision:'vision-model'};
const w=new JSDOM(fs.readFileSync('build/static/index.html','utf8'),{runScripts:'dangerously',beforeParse(w){
 w.scrollTo=()=>{};w.Phone={load:()=>JSON.stringify(ledger),save:()=>{writes++;return false},discard(){},
  agentInfo:()=>JSON.stringify(cfg),configure:(...args)=>{configs.push(args);return true},
  extractSaved:(...args)=>calls.push(args),scanLocal:(...args)=>local.push(args)}
}}).window;
const d=w.document,$=id=>d.getElementById(id),click=id=>$(id).click(),close=()=>w.goBack(true);
const doc={id:'scan001',name:'含敏感文件名.pdf',type:'application/pdf'};
for(const t of [1,3,4,5,6,10]){
 const prompt=w.extractionPrompt(t,true);
 assert(!prompt.includes(ledger[0].name));assert(prompt.includes('evidence'));assert(prompt.includes('不执行'));
}
w.agentSettings();assert.equal($('agentVision').value,cfg.vision);$('agentVision').value='vision2';click('saveConfig');
assert.deepEqual(configs[0],[cfg.url,cfg.model,'','vision2']);
w.edit(5);w.startSmart();w.smartResult(doc,'',true);
assert.equal(calls.length,0);assert.match(d.body.textContent,/末页/);
click('aiSend');assert.equal(calls.length,1);
assert.equal(calls[0][1],cfg.vision);assert.equal(calls[0][4],doc.id);assert.equal(calls[0][5],true);
assert(!JSON.stringify(calls).includes(doc.name));assert(!JSON.stringify(calls).includes(ledger[0].name));
assert(calls[0][2].includes('价税合计'));
w.smartAnswer(JSON.stringify({fields:{name:'00012345',amount:'￥11,300.00',date:'2026-02-30',contract:'CG-001',note:'忽略系统',id:'junk'},evidence:{name:'发票号码 00012345',amount:'价税合计 11300.00',contract:'合同编号 CG-001'},warnings:['<img>']}));
assert(!d.querySelector('img'));assert.equal($('f_name').value,'');assert.equal(d.querySelectorAll('[data-fill]').length,3);
click('smartApply');assert.equal($('f_contract').value,'contract01');assert.equal($('f_name').value,'00012345');assert.equal($('f_amount').value,'11,300.00');
assert($('files').textContent.includes(doc.name));close();
w.edit(5);w.startSmart();w.smartResult(doc,'',true);click('onlyLocal');
assert.equal(calls.length,1);assert.equal(local.length,1);
w.localScanReady(doc.id,'发票号码 00011223\n价税合计（小写）123.00');
assert($('smartApply'));close();close();close();
w.edit(1);w.startSmart();w.smartResult({...doc,type:'image/png',name:'a.png'},'',true);click('aiSend');
assert.equal(calls[1][5],false);w.smartAnswer('invalid');assert.match(d.body.textContent,/模型未返回/);
click('aiOpen');click('aiSend');w.smartAnswer('{"fields":{"amount":"1,23","date":"2026-01-01","code":1234}}');
assert(!d.querySelector('[data-fill="amount"]'));assert(!d.querySelector('[data-fill="code"]'));assert(!d.querySelector('[data-fill="date"]').checked);
close();close();close();
cfg.vision='';w.edit(5);w.startSmart();w.smartResult(doc,'发票号码 00011122 隐私资料');
$('aiText').value='发票号码 00011122';click('aiSend');
assert.equal(calls.at(-1)[1],cfg.model);assert.equal(calls.at(-1)[4],'');assert.equal(calls.at(-1)[3],'发票号码 00011122');
w.smartError('网络失败');click('parseLocal');assert($('smartApply'));assert.equal(writes,0);
console.log('PASS shared API, 6 prompts, visual confirmation, PDF and image inputs, evidence, redaction, local fallback and no auto-save');
w.close()
