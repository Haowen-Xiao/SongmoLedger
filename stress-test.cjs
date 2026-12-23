const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('build/static/index.html','utf8');
let db='[]',writes=0,allow=false,rollbacks=0,restored='';
const phone={load:()=>db,save:s=>{if(!allow)return false;writes++;db=s;return true},backupStatus:()=>'{}',versions:()=>'[]',restored:()=>restored,finishRestore:ok=>{if(ok){db=restored;rollbacks++}return true}};
const w=new JSDOM(html,{runScripts:'dangerously',beforeParse(w){w.scrollTo=()=>{};w.Phone=phone}}).window;
const d=w.document,$=id=>d.getElementById(id);
assert.match($('root').textContent,/第一次使用/);
w.edit(4);$('f_name').value='测试客户';d.querySelector('footer .primary').click();
assert.equal($('f_name').value,'测试客户');assert.equal(db,'[]');
allow=true;d.querySelector('footer .primary').click();assert.equal(writes,1);
const seed=db;
for(const invalid of ['{','{}','null','[{}]',JSON.stringify(JSON.parse(seed).concat(JSON.parse(seed))),seed.replace('客户"','无效日期"').replace('"t":4','"t":5')]){
 restored=invalid;w.restoreReady();assert.equal(db,seed);assert.ok(!$('accept'))
}
restored='[]';w.restoreReady();$('accept').click();assert.equal(db,seed);w.goBack();assert.equal(rollbacks,0);
db='{';w.loadLedger();assert.match($('root').textContent,/暂停写入/);assert.equal(writes,1);
db=seed;w.loadLedger();
const rows=JSON.parse(seed),org=rows[0].id;
const n=2000;
for(let i=0;i<n;i++){
 const project='project'+i,contract='contract'+i,part='part0000'+i,source='payment0'+i;
 for(const r of [
  {t:6,id:project,org,phase:'进行中',name:'项目'+i},
  {t:1,id:contract,org,name:'合同'+i,amount:100000,side:'销售'},
  {t:7,id:part,project,contract,amount:100000},
  {t:3,id:source,contract,amount:40000},
  {t:8,id:'split000'+i,source,part,amount:40000}
 ])rows.push({...r,files:[],...(r.t===7||r.t===8?{}:{date:'2026-12-01'})})
}
w.commit(rows);
const stats=w.homeStats({from:'2026-12-01',to:'2026-12-31'});
assert.equal(stats.income,100000*n);assert.equal(stats.ar,60000*n);
const before=db;
for(let i=0;i<100;i++){
 const copy=rows.slice();copy[5]={...copy[5],amount:40001+i};assert.throws(()=>w.commit(copy));assert.equal(db,before)
}
for(const t of [4,5,1,6]){
 w.tab(t);
 if(t===1||t===6){
  assert.equal($('rows').children.length,61);$('moreRows').click();assert.equal($('rows').children.length,121);
  $('q').value=(t===1?'合同':'项目')+'1999';$('q').oninput();assert.match($('rows').textContent,/1999/)
 }
 $('q').value='无匹配项';$('q').oninput();
 const buttons=d.querySelectorAll('#segments button');
 for(let j=0;j<50;j++)buttons[j%buttons.length].click()
}
assert.equal(writes,2);assert.equal(db,before);
const plans=Array.from({length:n},(_,i)=>({id:'futureplan'+i,part:'part0000'+i,t:9,amount:100000,when:'验收时',files:[]}));
w.commit(rows.concat(plans));w.tab(0);
const group=d.querySelector('[data-period="undated"]');
assert.match(group.textContent,/2000 笔/);assert.equal(group.querySelectorAll('.dueEntry').length,0);
group.open=true;w.toggleReminders(group);assert.equal(group.querySelectorAll('.dueEntry').length,60);
group.querySelector('.moreReminders').click();assert.equal(group.querySelectorAll('.dueEntry').length,120);
group.open=false;w.toggleReminders(group);assert.equal(group.childElementCount,1);
console.log('PASS 2000 reminders are batched and released on collapse');
console.log('PASS failed save, invalid restores, empty restore guard, 10001 records, 100 invalid payments, 200 filter switches');
w.close()
