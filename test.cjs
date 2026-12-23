const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict')
let db='[]',snapshot,reads=0;
const w=new JSDOM(fs.readFileSync('assets/index.html','utf8'),{runScripts:"dangerously",url:"file:///android_asset/index.html"}).window;
w.Phone={load:()=>db,save:v=>{db=v;return true},restored:()=>snapshot,remind:()=>reads++};w.confirm=()=>true;w.scrollTo=()=>{};
const sc=w.document.createElement('script');sc.textContent=['panels','projects','flows','safety','assistant','app'].map(file=>fs.readFileSync('assets/'+file+'.js','utf8')).join(';');w.document.body.appendChild(sc)
const doc=w.document,$=id=>doc.getElementById(id),current=()=>JSON.parse(db),text=()=>$('root').textContent
function add(t,obj,negative=false){if(t===3&&obj.contract===c)w.finishPlan(w.list(9).find(x=>x.part===c).id);else w.edit(t);for(let k in obj)$('f_'+k).value=obj[k];let n=current().length;doc.querySelector('footer .primary').click();if(negative){assert.equal(n,current().length);w.goBack(true);return}assert.ok(current().length>n,$('toast').textContent);return current()[0].id}
w.Phone.finishRestore=ok=>{if(ok)db=snapshot;return true};
const o=add(4,{name:'客户甲',limit:60000}),s=add(4,{name:'供应商乙',role:'供应商'}),dual=add(4,{name:'华南',role:'客户及供应商'});
const b=add(1,{name:'采购01',side:'采购',org:s,amount:'32000.05',date:'2026-03-01'}),c=add(1,{name:'销售01',side:'销售',org:o,amount:45000,date:'2026-04-01'});
w.edit(9,'',{part:c,date:'2027-03-21',amount:4500000});doc.querySelector('footer .primary').click();
add(3,{contract:c,amount:10000});add(3,{contract:c,amount:20000});add(3,{contract:b,amount:'27000.05'});add(3,{contract:c,amount:16000},true);
let inv=add(5,{name:'123',contract:c,amount:12000}),in2=add(5,{name:'456',contract:b,amount:100});
w.tab(0);assert.match(text(),/15,000/);assert.match(text(),/5,000/);w.cal(0);assert.equal(reads,1);
assert.equal(w.settlementDays('2028-03-01','2028-02-28'),'还剩 2 天');
assert.equal(w.settlementDays('2028-03-01','2028-03-01'),'今天结款');
assert.equal(w.settlementDays('2028-02-28','2028-03-01'),'已逾期 2 天');
assert.ok(!doc.querySelector('.dueEntry'));
for(const group of doc.querySelectorAll('.dueGroup')){group.open=true;w.toggleReminders(group)}
assert.ok(doc.querySelector('.dueEntry .dealTags .chip'));
w.tab(4);assert.equal(doc.querySelectorAll('.companyRow .missingFile').length,3);
w.tab(5);assert.match(doc.querySelector('.invoiceDay').textContent,/开票日 [0-9]{4}-[0-9]{2}-[0-9]{2}/);
assert.equal(doc.querySelectorAll('.missingFile').length,2);
w.detail(c);assert.match(doc.querySelector('.settleLine').textContent,/约定结款日 2027-03-21/);
w.detail(b);assert.match(doc.querySelector('.settleLine').textContent,/暂无付款计划/);
const balances=()=>Array.from(doc.querySelectorAll('.contractBalances span'),el=>el.textContent);
assert.deepEqual(balances(),['待付款 ¥5,000','待收票 ¥31,900.05']);
w.detail(c);assert.deepEqual(balances(),['待回款 ¥15,000','待开票 ¥33,000']);
const beforeInvoices=current();
w.commit([...beforeInvoices,{...w.get(inv),id:'invoice02',name:'987',amount:3300000}]);
w.detail(c);assert.deepEqual(balances(),['待回款 ¥15,000','已全部开票']);
w.commit([...beforeInvoices,{...w.get(in2),id:"invoice03",name:"988",amount:3190005}]);w.detail(b);assert.deepEqual(balances(),["待付款 ¥5,000","已全部收票"]);
w.commit([...beforeInvoices.filter(x=>x.id!==in2),{t:3,id:'payment02',contract:b,amount:500000,date:'2026-04-01',files:[]}]);
w.detail(b);assert.deepEqual(balances(),['已结清','待收票 ¥32,000.05']);
w.commit(beforeInvoices);
const rows=()=>$('rows').textContent,first=()=>doc.querySelector('#rows .row').textContent
for(let [t,one,two] of [[1,'采购01','销售01'],[4,'供应商乙','客户甲'],[5,'456','123']]){
 w.tab(t);assert.ok(!text().includes('设备'));assert.equal(doc.querySelector('nav').textContent,'总览项目合同发票单位');
 $('sort').click();const keys=Array.from(doc.querySelectorAll('[data-sort]'),b=>b.dataset.sort);assert.ok(!keys.includes("end"));assert.equal(keys.length,t===1?11:8);w.goBack();
 for(let k of keys){$('sort').click();doc.querySelector('[data-sort="'+k+'"]').click();assert.ok(!doc.querySelector('.veil'));assert.ok(rows().includes(one)&&rows().includes(two))}
 w.changeSort(t===4?'ar':'high');assert.ok(first().includes(two));
 w.segment(t,1);assert.ok(rows().includes(one)&&!rows().includes(two));if(t===4)assert.ok(rows().includes('华南'));
 w.segment(t,2);assert.ok(rows().includes(two)&&!rows().includes(one));if(t===4)assert.ok(rows().includes('华南'));
 $('q').value='客户甲';$('q').dispatchEvent(new w.Event('input'));assert.ok(rows().includes(two));assert.equal(doc.querySelectorAll('#rows .row').length,1);
 doc.querySelector('#rows .row').click();assert.ok(!text().includes('设备'));w.goBack();assert.equal($('q').value,'客户甲');assert.ok(rows().includes(two));
}
w.tab(4);w.detail(o);assert.match(text(),/15,000/);
assert.doesNotMatch(text(),/关联合同|关联发票|关联收付款|新建项目/);
const legacy=current();const org=legacy.find(x=>x.id===o);delete org.contacts;org.person='张三';org.tel='010-12345678';w.commit(legacy);
w.tab(4);w.detail(o);assert.match(text(),/张三/);w.edit(4,o);
assert.ok(!doc.querySelector('.contactPhone'));w.goBack();
doc.querySelector('.contactInfo').click();assert.equal(doc.querySelector('.contactPhone').value,'010-12345678');
w.goBack();assert.ok(!doc.querySelector('.veil'));
doc.querySelector('.contactInfo').click();doc.querySelector('.contactTag').value='商务';$('saveContact').click();
$('addContact').click();$('saveContact').click();assert.ok($('contactError').textContent);w.goBack();assert.ok(!$('accept'));
$('addContact').click();const more=doc.querySelector('.contactEdit');
more.querySelector('.contactName').value='李四';more.querySelector('.contactPhone').value='138 0000 0000';more.querySelector('.contactTag').value='财务';
w.goBack();assert.ok($('accept'));w.goBack();assert.equal(doc.querySelector('.contactTag').value,'财务');$('saveContact').click();
assert.match(text(),/李四/);assert.equal(doc.querySelectorAll('.contactInfo').length,2);
const saved=current().find(x=>x.id===o);assert.equal(saved.contacts[0].phone,'010-12345678');assert.equal(saved.contacts[1].tag,'财务');
w.edit(4,o);assert.ok(!doc.querySelector('.contactEdit'));$('f_note').value='测试';doc.querySelector('footer .primary').click();assert.deepEqual(current().find(x=>x.id===o).contacts,saved.contacts);
doc.querySelector('.contactInfo').click();$('removeContact').click();w.goBack();w.goBack();assert.equal(doc.querySelectorAll('.contactInfo').length,2);
doc.querySelector('.contactInfo').click();$('removeContact').click();$('accept').click();assert.equal(doc.querySelectorAll('.contactInfo').length,1);assert.match(text(),/李四/);
console.log('PASS direct contact add/edit/remove, cancel, legacy phone, preserve contacts on organization save');
w.tab(4);for(const q of ['李四','财务','13800000000']){$('q').value=q;w.results();assert.equal(doc.querySelectorAll('.companyRow').length,1);assert.match(rows(),/客户甲/)}
$('q').value='';w.results();
w.tab(1);w.detail(c);assert.match(text(),/33,000/);
w.edit(1,c);w.addFile({name:'<img src=q>.pdf',id:'a'.repeat(36),type:'application/pdf'});doc.querySelector('footer .primary').click();assert.equal(doc.querySelectorAll('img').length,0);
let a=current();a.push({t:2,id:'legacy123',name:'旧设备',sn:'abc',buy:b,sell:c,state:'在库',files:[]});a.find(x=>x.id===inv).device='legacy123';w.commit(a);
w.tab(5);w.detail(inv);w.edit(5,inv);assert.equal($('f_device'),null);$('f_detail').value='test';doc.querySelector('footer .primary').click();assert.equal(current()[0].device,'legacy123');
w.tab(0);w.go({search:true});$('q').value='旧设备';w.results();assert.ok(!rows().includes('旧设备'));
snapshot=db;w.commit([]);w.restoreReady();w.goBack();assert.equal(db,'[]');w.restoreReady();$("accept").click();assert.equal(db,snapshot);snapshot='[{}]';w.restoreReady();assert.equal(current().length,13);
w.tab(4);w.detail(dual);w.del();w.goBack();assert.equal(current().length,13);w.del();$("accept").click();assert.equal(current().length,12)
w.tab(1);w.edit(1);$('open_f_side').click();doc.querySelectorAll('#choices button')[1].click();assert.equal($('f_side').value,'采购');
$('open_f_date').click();$('next').click();doc.querySelector('#days button').click();assert.ok($('f_date').value.endsWith('-01'));$('open_f_date').click();$('clearDate').click();assert.equal($('f_date').value,'');
w.goBack();w.goBack();assert.ok($('editForm'));w.goBack();$('accept').click();assert.ok(!$('editForm'));
let n=null;w.Phone.pick=i=>n=i;w.pick(2);w.goBack();assert.equal(n,null);w.pick(2);$('accept').click();assert.equal(n,2);w.busy(false);
console.log('PASS forms, contract payments, dual role, sorting, filters, search, navigation, legacy attachments, invoice edit, delete and restore');w.close()
