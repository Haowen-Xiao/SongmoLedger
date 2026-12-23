const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const client='client001',vendor='vendor001',dual='dual00001',project='project01';
const records=[
 {t:4,id:client,name:'客户甲',role:'客户'},{t:4,id:vendor,name:'供应商乙',role:'供应商'},
 {t:4,id:dual,name:'丙公司',role:'客户及供应商'},
 {t:6,id:project,name:'工程一期',org:client,phase:'进行中',date:'2026-12-01'}
].map(x=>({...x,files:[]}));
let db=JSON.stringify(records);
const w=new JSDOM(fs.readFileSync('build/static/index.html','utf8'),{runScripts:'dangerously',beforeParse(w){
 w.scrollTo=()=>{};w.Phone={load:()=>db,save:value=>{db=value;return true}};
}}).window;
const d=w.document,q=s=>d.querySelector(s),click=s=>{assert(q(s),s);q(s).click()},save=()=>click('footer .primary');
function pick(field,label){
 click('#open_f_'+field);const button=Array.from(d.querySelectorAll('#choices button')).find(b=>b.textContent.startsWith(label));
 assert(button,label);button.click()
}
w.tab(1);w.edit(1);pick('side','采购');pick('org','供应商乙');
q('#f_name').value='既有采购合同';q('#f_code').value='CG-998';q('#f_amount').value='8000';save();
const purchase=w.list(1)[0];assert.equal(purchase.side,'采购');assert.equal(purchase.org,vendor);
w.tab(6);w.edit(6);pick('org','客户甲');q('#f_name').value='新建项目';save();
const created=w.list(6)[0];assert.equal(created.name,'新建项目');
click('.subnav button:nth-child(3)');click('#area h2 .pill');
q('#findVendor').value='cg-998';q('#findVendor').oninput();
assert.equal(d.querySelectorAll('[data-vendor]').length,1);assert.match(q('#vendorList').textContent,/既有采购合同/);
click('[data-vendor="'+vendor+'"]');
console.log('明确选择采购后新建项目，选供应商后可见采购合同',d.querySelectorAll('[data-deal]').length);
assert.equal(q('[data-deal]')?.dataset.deal,purchase.id);
assert.equal(w.projectStats(created).cost,0);w.hidePanel();
assert.match(q('.vendor').textContent,/既有采购合同/);click('.vendor [data-existing]');save();
assert.equal(w.projectStats(created).cost,800000);
w.tab(1);w.edit(1);q('#f_name').value='预先录入的合同';q('#f_amount').value='20000';pick('org','供应商乙');save();
const c=w.list(1)[0];
w.tab(6);w.detail(project);w.sectionTo(1);w.addVendor();click('[data-vendor="'+vendor+'"]');
console.log('独立新建合同方向',c.side,'项目可选采购合同',d.querySelectorAll('[data-deal]').length);
assert.equal(c.side,'采购');assert.equal(q('[data-deal]').dataset.deal,c.id);
click('[data-deal]');q('#f_amount').value='12000';save();
assert.equal(w.projectStats(w.get(project)).cost,1200000);
click('.vendor .pill');assert.match(q('#deals').textContent,/本项目已绑定/);assert.match(q('#deals').textContent,/8,000/);w.goBack();
const old={t:1,id:'olddeal01',org:vendor,name:'旧合同',side:'销售',amount:610000,files:[],code:'FIX-001'};
const other={...old,id:'outside01',org:dual,side:'采购'};
const locked={...old,id:'locked001',code:'FIX-002'};
const receipt={t:3,id:'pay00001',date:'2026-01-01',amount:1000,contract:locked.id,files:[]};
w.commit([old,other,locked,receipt,...JSON.parse(db)]);
click('.vendor .pill');assert(!q('[data-deal="outside01"]'));assert(!q('[data-deal="olddeal01"]'));
const before=db;
click('[data-review-sale="locked001"]');assert(!q('#editForm'));assert.equal(db,before);w.goBack();
click('.vendor .pill');q('#findDeal').value='fix-001';q('#findDeal').oninput();
assert(q('.checkSales').open);click('[data-review-sale="olddeal01"]');
assert.equal(q('#f_side').value,'销售');w.goBack();assert.equal(db,before);
click('.vendor .pill');click('[data-review-sale="olddeal01"]');pick('side','采购');save();
assert.equal(w.get(old.id).side,'采购');assert.equal(w.list(1).length,5);
assert.equal(q('[data-deal]').dataset.deal,old.id);
click('[data-deal]');save();assert.equal(w.projectStats(w.get(project)).cost,1810000);
w.tab(1);w.edit(1);pick('org','供应商乙');assert.equal(q('#f_side').value,'采购');pick('org','客户甲');assert.equal(q('#f_side').value,'销售');
pick('org','丙公司');assert.equal(q('#f_side').value,'');q('#f_name').value='双方合同';q('#f_amount').value='1000';const snapshot=db;save();assert.equal(db,snapshot);
pick('side','采购');save();assert.equal(w.list(1)[0].side,'采购');
w.tab(1);w.edit(1);pick('side','销售');pick('org','供应商乙');q('#f_name').value='手选方向';q('#f_amount').value='20';const original=db;save();assert(q('#accept'));w.goBack();assert.equal(db,original);
console.log('PASS partial allocation, legacy sale review, linked records, manual direction and dual roles');
w.close()
