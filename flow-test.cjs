const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const unit=(id,name,role)=>({t:4,id,name,role,files:[]});
const project=(id,org,date)=>({t:6,id,org,date,name:id,phase:'进行中',files:[]});
const buy=(id,org,amount)=>({t:1,id,org,amount,name:id,side:'采购',date:'2022-01-01',files:[]});
const link=(id,contract,project,amount)=>({t:7,id,contract,project,amount,files:[]});
const rows=[unit('supplier1','供应一','供应商'),unit('supplier2','<img src=x>','供应商'),unit('customer1','客户一','客户'),unit('customer2','客户二','客户'),
project('project01','customer1','2026-01-01'),project('project02','customer2','2026-03-01'),project('project03','customer2','2026-01-01'),
buy('contract1','supplier1',5000000),buy('contract2','supplier1',1000000),buy('contract3','supplier2',200001),buy('contract4','supplier2',99999),
link('sharing01','contract1','project01',3500000),link('sharing02','contract1','project02',1500000),link('sharing03','contract2','project03',500000),link('sharing04','contract3','project01',1),
{...buy('sale00001','customer1',12000000),side:'销售'},link('sharing05','sale00001','project01',12000000),
{t:5,id:'invoice01',contract:'contract1',name:'inv1',date:'2026-01-01',amount:5000000,files:[]},
{t:3,id:'payment01',contract:'contract1',date:'2026-01-01',amount:4000000,files:[]},
{t:10,id:'expense01',project:'project01',name:'差旅',amount:50000,category:'差旅',date:'2026-02-01',files:[]}];
const db=JSON.stringify(rows),docSource=fs.readFileSync('assets/index.html','utf8');
const w=new JSDOM(docSource,{runScripts:'dangerously',url:'file:///android_asset/index.html'}).window;
let writes=0;
w.Phone={load:()=>db,save:()=>{writes++;return false}};w.scrollTo=()=>{};
const doc=w.document,$=id=>doc.getElementById(id),sc=doc.createElement('script');
sc.textContent=['panels','projects','flows','safety','assistant','app'].map(n=>fs.readFileSync('assets/'+n+'.js','utf8')).join(';\n');
doc.body.appendChild(sc);
function audit(data,range,expected,unallocated){
 const model=w.flowModel(data,range);
 const items=[],drawing=w.flowDrawing(model,items);
 assert.equal(model.total,expected);assert.equal(model.free,unallocated);
 assert.doesNotMatch(drawing.svg,/NaN|Infinity|<img/);
 const sum=a=>a.reduce((s,r)=>s+r.amount,0);
 for(const [side,groups] of [['a',model.suppliers],['b',model.customers]]){
  assert.equal(sum(groups),expected);
  let previous=0;
  for(const group of groups){
   assert.ok(group.top>=previous-1e-6);
   assert.equal(sum([...group.nodes.values()]),group.amount);
   for(const n of group.nodes.values()){
    assert.equal(sum(n.edges),n.amount);
    let y=n.start;
    for(const e of n.edges){
     assert.ok(Math.abs(y-e[side+'y'])<.000001);y+=e.h;
     assert.equal(e.color,e.a.group.color)
    }
    assert.ok(Math.abs(y-n.start-n.h)<.000001);
    previous=n.y+n.slot;assert.ok(previous<=drawing.height)
   }
  }
 }
 assert.equal(new Set(model.suppliers.map(g=>g.color)).size,model.suppliers.length);
 return model
}
const m=audit(rows,{},6300000,799999);
assert.equal(m.suppliers[0].nodes.size,2);
assert.equal(m.customers.find(g=>g.key==='customer1').amount,3500001);
assert.equal(m.customers.find(g=>g.key==='customer2').nodes.size,2);
const filtered=audit(rows,{from:'2026-01-01',to:'2026-01-01'},4000001,0);
assert.equal(filtered.edges.length,3);assert.equal(filtered.suppliers[0].color,m.suppliers[0].color);
assert.equal(w.flowModel(rows,{from:'2030-01-01'}).total,0);
const big=rows.slice();
for(let i=0;i<150;i++){
 big.push(unit('moreunit'+i,'公司'+i,'供应商'),buy('purchase'+i,'moreunit'+i,100000),link('allocation'+i,'purchase'+i,'project01',50000))
}
audit(big,{},21300000,8299999);
assert.equal(JSON.stringify(rows),db);
assert.equal(m.sale,12000000);
assert.equal(m.saleStatus.remaining,12000000);
assert.equal(m.buyStatus.remaining,m.total-4000000);
assert.equal(w.flowScope(rows,{},'客户一 contract3').count,1);
assert.equal(w.flowScope(rows,{},'客户二 sale00001').count,0);
const month={from:'2026-01-01',to:'2026-01-31'};
const picked=w.flowModel(rows,month,w.flowScope(rows,month,'sale00001'));
assert.equal(picked.total,3500001);assert.equal(picked.sale,12000000);
const salesOnly=rows.filter(x=>x.t!==7||x.contract==='sale00001');
const pure=w.flowModel(salesOnly,month,w.flowScope(salesOnly,month));
assert.equal(pure.total,0);assert.equal(pure.sale,12000000);assert.match(w.flowDrawing(pure,[]).svg,/120,000/);
const many=[rows[0],rows[2],buy('bulk','supplier1',100000)];
for(let i=0;i<1000;i++)many.push(project('p'+i,'customer1','2026-01-02'),link('l'+i,'bulk','p'+i,100));
const page2=w.flowScope(many,month,'',1);
assert.equal(page2.pages,125);assert.equal(page2.ids.size,8);assert.equal(w.flowModel(many,month,page2).total,800);
assert.equal(w.flowScope(many,month,'p998').count,1);
const plans=rows.concat({t:8,source:'payment01',part:'sharing01',amount:2000000},
 {t:9,id:'jan',part:'sharing01',amount:2000000,date:'2026-01-10'},
 {t:9,id:'feb',part:'sharing01',amount:1500000,date:'2026-02-10'});
const scheduled=w.flowModel(plans,month,w.flowScope(plans,month,'contract1'));
assert.equal(scheduled.buyStatus.due,'2026-02-10');assert.equal(scheduled.buyStatus.remaining,1500001);
doc.querySelector('.flowEntry').click();assert.match($('flowRange').textContent,/本月/);$('flowRange').click();doc.querySelector('[data-period="0"]').click();$('applyRange').click();assert.ok($('flowSvg'));assert.ok(!doc.querySelector('img'));
assert.equal($('saleSum').textContent,'¥120,000');
$('flowOptions').click();$('clearFields').click();$('setFields').click();
assert.ok(!$('saleSum'));assert.ok(!$('flowSum'));
$('flowOptions').click();$('allFields').click();$('setFields').click();
assert.match($('flowSvg').textContent,/70%/);assert.match($('flowSvg').textContent,/2026-01-01/);
$('flowFind').click();$('scopeWords').value='sale00001';$('scopeApply').click();
assert.equal($('flowSum').textContent,'¥35,000.01');
assert.match($('flowSvg').textContent,/份额待付/);
assert.deepEqual(Array.from(w.flowMeta({record:{t:1,amount:50000},amount:15000,remaining:0},true)),['份额已结清']);
$('clearWord').click();
function event(el,type,id,x,y){
 const e=new w.MouseEvent(type,{bubbles:true,clientX:x,clientY:y});Object.defineProperty(e,'pointerId',{value:id});el.dispatchEvent(e)
}
const stage=$('flowStage'),world=$('flowWorld'),orig=world.getAttribute('transform');
const first=doc.querySelector('[data-hit]');
event(first,'pointerdown',1,10,10);event(stage,'pointermove',1,20,20);event(stage,'pointerup',1,20,20);
assert.ok(!doc.querySelector('.panel'));assert.notEqual(orig,world.getAttribute('transform'));
event(first,'pointerdown',1,10,10);event(stage,'pointerdown',2,100,10);event(stage,'pointermove',2,190,10);event(stage,'pointerup',1,10,10);event(stage,'pointerup',2,190,10);
assert.ok(world.getAttribute('transform').includes('scale('+2*Number(orig.match(/scale\(([^)]+)/)[1])+')'));assert.ok(!doc.querySelector('.panel'));
$('flowFit').click();$('flowPlus').click();$('flowMinus').click();
for(const el of doc.querySelectorAll('[data-hit][role]')){
 event(el,'pointerdown',1,20,20);event(stage,'pointerup',1,20,20);
 assert.ok(doc.querySelector('.flowBody'));assert.ok(!doc.querySelector('img'));w.goBack()
}
$('flowList').click();$('flowQuery').value='客户一 contract1';$('flowQuery').oninput();
assert.equal(doc.querySelectorAll('.routeItem').length,1);doc.querySelector('.routeItem').click();
assert.equal(doc.querySelectorAll('.flowTarget').length,4);assert.match(doc.querySelector('.flowBody').textContent,/70%/);
const pos=world.getAttribute('transform');
doc.querySelectorAll('.flowTarget')[1].click();assert.match($('root').textContent,/合同详情/);w.goBack();
assert.equal($('flowWorld').getAttribute('transform'),pos);
w.goBack();assert.ok(doc.querySelector('.flowEntry'));assert.equal(writes,0);
w.rangeSheet({label:'自定义',from:'2030-01-01',to:''});$('applyRange').click();doc.querySelector('.flowEntry').click();
assert.match($('flowStage').textContent,/暂无采购流向/);assert.equal(writes,0);
console.log('PASS flow totals, cents, filters, remainder, 152 suppliers, all node and link hits, escaped labels, pan, pinch, zoom, drill-down, return, empty and zero writes');
w.close()
