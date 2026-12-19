const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict')
let db='[]',snapshot,reads=0;
const w=new JSDOM(fs.readFileSync('assets/index.html','utf8'),{runScripts:"dangerously",url:"file:///android_asset/index.html"}).window;
w.Phone={load:()=>db,save:v=>{db=v;return true},restored:()=>snapshot,remind:()=>reads++};w.confirm=()=>true;w.scrollTo=()=>{};
const sc=w.document.createElement('script');sc.textContent=['panels','projects','flows','safety','assistant','app'].map(file=>fs.readFileSync('assets/'+file+'.js','utf8')).join(';');w.document.body.appendChild(sc)
const doc=w.document,$=id=>doc.getElementById(id),current=()=>JSON.parse(db),text=()=>$('root').textContent
function add(t,obj,negative=false){w.edit(t);for(let k in obj)$('f_'+k).value=obj[k];let n=current().length;doc.querySelector('footer .primary').click();if(negative){assert.equal(n,current().length);w.goBack(true);return}assert.ok(current().length>n,$('toast').textContent);return current()[0].id}
w.Phone.finishRestore=ok=>{if(ok)db=snapshot;return true};
const o=add(4,{name:'客户甲',limit:60000}),s=add(4,{name:'供应商乙',role:'供应商'}),dual=add(4,{name:'华南',role:'客户及供应商'});
const v=id=>current().find(x=>x.id===id);
let c=add(1,{name:'信息化改造合同',org:o,amount:100000}),b=add(1,{name:'设备采购',org:s,side:'采购',amount:50000}),b2=add(1,{name:'技术服务采购',org:dual,side:'采购',amount:10000});
// Legacy payments predate appointments and can be split between projects.
function legacyPayment({contract,amount}){
 const id=w.uid();w.commit([{id,t:3,contract,amount:amount*100,date:'2026-01-01',files:[]},...current()]);return id
}
const pay=legacyPayment({contract:b,amount:30000}),input=add(5,{contract:b,name:'INV-001',amount:45000}),out=add(5,{contract:c,name:'INV-002',amount:100000}),receipt=legacyPayment({contract:c,amount:50000});
w.tab(6);let p=add(6,{name:'机房改造一期',org:o,code:'P-101',date:'2024-01-01'});assert.equal(doc.querySelector('.subnav .active').textContent,'汇总');w.tab(6);let p2=add(6,{name:'二期',org:o,date:'2024-01-02'});
function create(t,pre,values={},negative=false){
 w.edit(t,'',pre);for(let k in values)$('f_'+k).value=values[k];
 let n=current().length;doc.querySelector('footer .primary').click();
 if(negative){assert.equal(n,current().length);w.goBack(true);return}
 assert.ok(current().length>n,$('toast').textContent);return current()[0].id
}
const other=add(1,{name:'别家销售',org:dual,amount:10});
w.tab(6);w.detail(p);w.attach(v(p),'销售');
assert.equal(doc.querySelectorAll('[data-deal]').length,1);assert.equal(doc.querySelector('[data-deal]').dataset.deal,c);
$('newDeal').click();assert.equal($('f_side').value,'销售');assert.equal($('f_org').value,o);
assert.equal($('f_org').type,'hidden');assert.equal($('f_side').type,'hidden');w.goBack();
w.commit(current().filter(r=>r.id!==other));
w.attach(v(p),'销售');doc.querySelector('[data-deal]').click();doc.querySelector('footer .primary').click();let sales=current()[0].id;assert.ok(text().includes('50,000'));assert.ok(!current().some(x=>x.source===out));
w.sectionTo(0);doc.querySelector('.linkcard').click();assert.match(text(),/合同详情/);w.goBack();
w.sectionTo(1);assert.match(text(),/绑定新供应商/);
w.addVendor();assert.ok(!doc.querySelector('[data-vendor="'+o+'"]'));doc.querySelector('[data-vendor="'+s+'"]').click();
w.addVendor();assert.ok(!doc.querySelector('[data-vendor="'+s+'"]'));w.goBack();
doc.querySelector('.vendor .pill').click();
assert.equal(doc.querySelectorAll('[data-deal]').length,1);assert.equal(doc.querySelector('[data-deal]').dataset.deal,b);
$('newDeal').click();assert.equal($('f_side').value,'采购');assert.equal($('f_org').value,s);assert.equal($('f_org').type,'hidden');w.goBack();
w.attach(v(p),'采购',s);doc.querySelector('[data-deal="'+b+'"]').click();
$('f_amount').value='35000';w.previewAllocation();assert.match($('allocationPreview').textContent,/15,000/);$('useAll').click();

assert.equal($('f_amount').value,'50,000.00');$('f_amount').value='35000';doc.querySelector('footer .primary').click();
const b1=current()[0].id;assert.equal(v(b1).amount,3500000);assert.match(text(),/项目详情/);
doc.querySelector('.linkcard').click();assert.match(text(),/合同详情/);assert.match(text(),/设备采购/);
doc.querySelector('.linkActions .soft').click();assert.equal($('f_amount').value,'35,000.00');w.goBack();w.goBack();
assert.equal(doc.querySelector('.subnav .active').textContent,'供应商');
w.tab(6);w.detail(p2);w.sectionTo(1);w.addVendor();doc.querySelector('[data-vendor="'+s+'"]').click();
w.attach(v(p2),'采购',s);assert.match($('deals').textContent,/剩余可分配 ¥15,000/);doc.querySelector('[data-deal]').click();
assert.equal($('f_amount').value,'15,000.00');assert.match($('useAll').textContent,/用完/);
$('f_amount').value='15000.01';doc.querySelector('footer .primary').click();assert.match($('allocationPreview').textContent,/不超过/);w.goBack(true);
console.log('PASS supplier binding, scoped purchases, whole/partial allocation, preview, overspend guard');
const b3=create(7,{project:p2,contract:b,amount:1500000});
assert.throws(()=>w.valid([...current(),{id:'split1234',t:8,part:b1,source:input,amount:3400000,files:[]}]));
w.tab(5);w.detail(input);
assert.doesNotMatch(text(),/关联项目/);
doc.querySelector('.pair button.link').click();assert.match(text(),/合同详情/);
w.tab(4);w.detail(o);assert.equal(doc.querySelectorAll('.orgProject').length,2);
w.tab(4);w.detail(s);assert.equal(doc.querySelectorAll('.orgProject').length,2);
assert.doesNotMatch(text(),/关联合同|关联发票|关联收付款/);
for(const name of ['机房改造一期','二期']){
 Array.from(doc.querySelectorAll('.orgProject')).find(el=>el.textContent.includes(name)).click();
 assert.match(text(),/项目详情/);assert.equal(doc.querySelector('.projectName').textContent,name);
 w.sectionTo(1);assert.match(text(),/INV-001/);w.goBack()
}
w.tab(6);$('q').value='INV-001';w.results();assert.equal(doc.querySelectorAll('.pr').length,2);
w.tab(5);$('q').value='二期';w.results();assert.equal(doc.querySelectorAll('#rows .row').length,1);
w.detail(b1);assert.match(text(),/关联进项发票/);assert.doesNotMatch(text(),/已分配发票/);

create(8,{part:b1,source:pay,amount:2000000});create(8,{part:b3,source:pay,amount:1000000});
// Existing ledger plans from before the direct-payment baseline was introduced.
w.commit([...current(),{id:'planold01',t:9,part:b1,date:'2026-01-01',amount:1000000,name:'首款',files:[]},
 {id:'planold02',t:9,part:b1,date:'2026-03-01',amount:2500000,name:'尾款',files:[]},
 {id:'planold03',t:9,part:sales,date:'2026-03-01',amount:10000000,files:[]}]);
create(9,{part:b1},{date:'2026-03-01',amount:1},true);
create(7,{project:p,contract:b2,amount:1000000});
w.edit(10,'',{project:p});assert.ok(!$('f_due')&&!$('f_paidOn')&&!$('f_settled'));
$('f_name').value='交通报销';$('f_amount').value='5000';$('feeRemaining').value='3000';doc.querySelector('footer .primary').click();
const fee=current()[0].id;assert.equal(v(fee).settled,200000);assert.ok(!v(fee).paidOn);
w.tab(6);w.detail(p);w.sectionTo(2);
const quick=()=>doc.querySelector('.feeQuick').click();
quick();$('feeRemaining').value='6000';$('saveFee').click();assert.match($('feeError').textContent,/不能超过/);
w.goBack();assert.ok($('accept'));w.goBack();assert.equal($('feeRemaining').value,'6,000');
doc.querySelectorAll('.feeToggle button')[1].click();$('saveFee').click();assert.equal(v(fee).settled,500000);assert.equal(w.projectStats(v(p)).owing,0);
assert.match(doc.querySelector('.feeQuick').textContent,/已付清/);
quick();doc.querySelector('.feeToggle button').click();$('feeRemaining').value='3000';$('saveFee').click();assert.equal(v(fee).settled,200000);
w.commit(current().map(r=>r.id===fee?{...r,due:'2026-02-01',paidOn:'2026-01-01'}:r));
w.detail(fee);assert.doesNotMatch(text(),/约定付款日|最近付款日/);
console.log('PASS customer sales restriction, expense status toggle and remaining amount, old dates ignored');
let stats=w.projectStats(v(p));assert.equal(stats.vendors.size,2);assert.equal(stats.profit,5000000);assert.equal(stats.rate,'50.00%');assert.equal(stats.ar,5000000);assert.equal(stats.ap,2500000);assert.equal(stats.owing,300000);assert.equal(w.installments(v(b1))[1].remaining,1500000);
w.tab(6);assert.ok(text().includes('客户甲'));w.detail(p);
assert.match(doc.querySelector('.customerName').textContent,/客户名称客户甲/);
assert.match(doc.querySelector('.projectTotals + .projectInfo').textContent,/P-101/);
assert.ok(!doc.querySelector('.projectFiles'));
assert.match(text(),/实收减实付¥28,000/);
const withFile={...v(p),files:[{id:'a'.repeat(36),name:'合同原件.pdf',type:'application/pdf'}]};
assert.match(w.projectDetail(withFile),/项目附件.*合同原件.pdf/);
assert.doesNotMatch(w.projectDetail({...withFile,files:[],date:'',code:'',note:''}),/projectInfo/);
assert.equal(doc.querySelector('.subnav').textContent,'汇总客户供应商杂费');
assert.equal(doc.querySelector('.subnav .active').textContent,'汇总');
for(let i=0;i<4;i++){
 doc.querySelectorAll('.subnav button')[(i+1)%4].click();
 assert.equal(doc.querySelector('.ledgerPair').textContent,'收入¥100,000支出¥50,000');
 if(i===2)assert.match(text(),/新增杂费/);
assert.equal(text().includes('50.00%'),i===3);assert.equal(doc.querySelector('.earnings strong').textContent,'¥50,000');assert.match(doc.querySelector('.smallAmounts').textContent,/待付款 ¥28,000/)}
w.tab(6);w.segment(6,2);assert.equal(doc.querySelectorAll('.pr').length,1);
w.tab(0);assert.equal(doc.querySelector('.earnings strong').textContent,'¥35,000');assert.ok(text().includes('33,000'));w.detail(b);assert.ok(text().includes('机房改造一期'));w.detail(input);assert.doesNotMatch(text(),/二期/);
w.tab(1);
assert.match(text(),/待付款 ¥20,000/);assert.match(text(),/待回款 ¥50,000/);
w.detail(b);
assert.match(doc.querySelector('.settleLine').textContent,/最早未结 · 约定结款日 2026-03-01/);assert.match(text(),/已付供应商款/);assert.match(doc.querySelector('.contractBalances').lastElementChild.textContent,/待收票 ¥/);
assert.doesNotMatch(text(),/关联记录|已结算|未收票/);
assert.match(text(),/关联进项发票/);assert.match(text(),/关联供应商付款/);
const group=doc.querySelector('.dealGroup');
assert.match(group.textContent,/本合同分摊 ¥35,000 · 70%/);
assert.match(group.textContent,/本合同分摊 ¥15,000 · 30%/);
assert.match(group.textContent,/¥100,000/);
w.detail(c);assert.match(text(),/已收客户款/);assert.match(text(),/关联销项发票/);assert.match(text(),/关联客户回款/);
assert.match(text(),/本合同分摊 ¥100,000 · 全额/);
// Check every form represented in the fixture, including hidden preset fields.
for(const x of current()){
 w.tab(0);w.edit(x.t,x.id);w.goBack();
 assert.ok(!$('editForm')&&!$('accept'),'unchanged type '+x.t);
 w.edit(x.t,x.id);const note=$('f_note'),original=note.value;
 note.value+='changed';w.goBack();assert.ok($('accept'));w.goBack();
 note.value=original;doc.querySelector('footer button').click();assert.ok(!$('editForm'));
}
w.tab(1);w.detail(b);
const groupPay=Array.from(doc.querySelectorAll('details')).find(x=>x.textContent.includes('关联供应商付款'));
groupPay.open=true;groupPay.querySelector('.dealLine').click();
assert.match(text(),/付款详情/);assert.match(text(),/暂无附件/);assert.doesNotMatch(text(),/关联合同|关联项目/);
w.edit(3,pay);$('f_amount').value='30000';w.goBack();assert.ok(!$('editForm'));
w.edit(3,pay);w.addFile({id:'e'.repeat(36),type:'text/plain',name:'a.txt'});w.goBack();assert.ok($('accept'));w.goBack();w.removeFile(0);w.goBack();assert.ok(!$('editForm'));
w.goBack();assert.match(doc.querySelector('details[open]').textContent,/关联供应商付款/);
w.detail(receipt);assert.match(text(),/回款详情/);assert.doesNotMatch(text(),/关联合同|关联项目/);
w.edit(3,'',{contract:c});w.goBack();assert.ok(!$('editForm'));
w.edit(3,receipt);$('f_date').value='';w.goBack();assert.ok($('accept'));$('accept').click();
w.edit(3,receipt);$('f_contract').value=b;w.goBack();assert.ok($('accept'));$('accept').click();
console.log('PASS payment detail, empty attachments, return state, unchanged and reverted forms, money, dates, choices, attachments');
const cohort=date=>w.homeStats({from:date,to:date});
const one=cohort('2024-01-01'),two=cohort('2024-01-02');
assert.deepEqual([one.income,one.out,one.profit,one.ar,one.ap],[10000000,5000000,5000000,5000000,2800000]);
assert.deepEqual([two.income,two.out,two.profit,two.ap],[0,1500000,-1500000,500000]);
assert.equal(one.due.length+one.future.length,2);
assert.equal(two.due.length+two.future.length,0);
assert.ok(cohort('2024-01-03').empty);
w.tab(0);w.rangeSheet({label:'自定义',from:'2024-01-02',to:'2024-01-01'});$('applyRange').click();
assert.match($('rangeHint').textContent,/不能早于/);w.hidePanel();
snapshot=db;w.commit([]);w.restoreReady();$('accept').click();assert.equal(db,snapshot);assert.equal(w.projectStats(v(p)).profit,5000000);
w.tab(6);w.edit(3,receipt);$('f_amount').value=75000;doc.querySelector('footer .primary').click();assert.equal(w.projectStats(v(p)).ar,2500000);
w.edit(6,p);$('f_phase').value='已完结';doc.querySelector('footer .primary').click();w.tab(6);w.segment(6,4);assert.match(text(),/待回款 25,000|待回款 ¥25,000/);
w.detail(b1);w.finishPlan('planold02');$('f_amount').value=5000;doc.querySelector('footer .primary').click();assert.equal(w.projectStats(v(p)).ap,2000000);
w.detachProject(b1);w.goBack();assert.ok(v(b1));w.detachProject(b1);$('accept').click();assert.ok(!v(b1));assert.ok(v(b)&&v(pay)&&v(input));assert.equal(w.projectStats(v(p2)).ap,500000);
db=snapshot;w.restoreReady();$('accept').click();assert.equal(w.projectStats(v(p)).ap,2500000);
const moreDeal=add(1,{name:'第二份采购',org:s,side:'采购',amount:1500});
const extraLink=create(7,{project:p,contract:moreDeal,amount:150000});
const bound=current().find(x=>x.t===11&&x.org===s&&x.project===p);
w.tab(6);w.detail(p);w.sectionTo(1);
const card=id=>doc.querySelector('[data-supplier="'+id+'"]');
const unlink=id=>doc.querySelector('[data-unlink="'+id+'"]').click();
assert.equal(card(s).querySelectorAll('.unlinkDeal').length,2);assert.ok(!card(s).querySelector('.unlinkVendor'));
w.unbindVendor(bound.id);assert.ok(!$('accept'));assert.ok(v(bound.id));
unlink(extraLink);w.goBack();assert.ok(v(extraLink));
unlink(extraLink);$('accept').click();assert.ok(!v(extraLink)&&v(moreDeal));assert.ok(!card(s).querySelector('.unlinkVendor'));
unlink(b1);assert.match(doc.querySelector('.dialog p').textContent,/35,000/);$('accept').click();
assert.ok(v(b3)&&v(input)&&v(b)&&v(pay)&&v(s));assert.ok(!current().some(x=>x.part===b1));
assert.equal(w.projectStats(v(p2)).ap,500000);
card(s).querySelector('.unlinkVendor').click();w.goBack();assert.ok(v(bound.id));
card(s).querySelector('.unlinkVendor').click();$('accept').click();assert.ok(!card(s)&&v(s)&&v(b3)&&v(moreDeal));
const oldLink=current().find(r=>r.t===7&&r.contract===b2);
assert.ok(!current().some(r=>r.t===11&&r.org===dual));
unlink(oldLink.id);$('accept').click();assert.ok(card(dual).querySelector('.unlinkVendor'));
card(dual).querySelector('.unlinkVendor').click();$('accept').click();assert.ok(!card(dual)&&v(dual)&&v(b2));
db=snapshot;w.restoreReady();$('accept').click();
console.log('PASS guarded unbinding, multi-contract vendor, cancel, legacy link, shared purchases');
const legacy=current().concat({id:'legacysplit1',t:8,part:b1,source:input,amount:3400000,files:[{id:'b'.repeat(36),type:'text/plain',name:'说明.txt'}],note:'旧资料'});
snapshot=JSON.stringify(legacy);w.restoreReady();$('accept').click();
w.tab(5);w.detail(input);assert.doesNotMatch(text(),/关联项目/);assert.match(text(),/旧资料/);assert.match(text(),/说明.txt/);
w.edit(5,input);$('f_amount').value=100;doc.querySelector('footer .primary').click();
assert.equal(v(input).amount,10000);assert.equal(v(input).files.length,1);assert.ok(!current().some(x=>x.source===input));
assert.equal(w.projectStats(v(p)).profit,5000000);assert.equal(w.projectStats(v(p)).ap,2500000);
w.tab(5);w.detail(input);w.del();$('accept').click();assert.ok(!v(input)&&v(b1)&&v(b3)&&v(pay));
w.tab(6);w.detail(p);w.sectionTo(1);w.addVendor();$('newVendor').click();$('f_name').value='新增供应商';doc.querySelector('footer .primary').click();assert.match(text(),/新增供应商/);assert.equal(current()[0].role,'供应商');assert.ok(w.projectStats(v(p)).vendors.has(current()[0].id));
const fresh=current()[0].id;
w.attach(v(p),'采购',fresh);$('newDeal').click();$('f_name').value='新采购';$('f_amount').value='3456.78';doc.querySelector('footer .primary').click();
assert.match(text(),/本项目分摊金额/);assert.equal($('f_amount').value,'3,456.78');assert.match($('useAll').textContent,/全额计入/);
$('f_amount').value='123.45';$('useAll').click();doc.querySelector('footer .primary').click();
const whole=current()[0];assert.equal(whole.t,7);assert.equal(whole.amount,345678);assert.equal(v(whole.contract).org,fresh);
w.attach(v(p2),'采购',s);assert.equal(doc.querySelectorAll('[data-deal]').length,0);assert.match($('deals').textContent,/本项目已绑定/);w.goBack();
console.log('PASS new vendor, new locked contract, full allocation and duplicate guard');
if(process.env.FIXTURE)fs.writeFileSync(process.env.FIXTURE,db)
console.log('PASS contract-linked invoices, direct project navigation, legacy conversion, split contracts and payments, installments, expense balance, profit, two suppliers, search and restore');w.close()
