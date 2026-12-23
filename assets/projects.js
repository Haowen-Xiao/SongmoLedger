// Project contracts, source allocations, installments, expenses, optional suppliers.
const belongs=(p,t)=>rel('project',t,p.id);
const parts=(b,t)=>rel('part',t,b.id);
const useOf=(b,t)=>parts(b,8).filter(x=>get(x.source).t===t);
const used=(b,t)=>sum(useOf(b,t));
const available=c=>c.amount-sum(linked(c.id,7));
const unassigned=x=>x.amount-sum(rel('source',8,x.id));
const projectOf=x=>get(x.project||get(x.part)?.project);
const projectRole=x=>x.role!=='供应商',vendorRole=x=>x.role!=='客户';
const moneyText=v=>(v/100).toFixed(2);
const groupLabel=c=>c.side==='销售'?'回款':'付款';
function projectCheck(a,map,fail,legacy){
 const uniques=new Set(),buckets=new Map();
 function unique(key){if(uniques.has(key))fail('已有关联，请在原记录中修改金额');uniques.add(key)}
 function cap(key,v,limit,msg){let n=(buckets.get(key)||0)+v;if(n>limit)fail(msg+'，最多还可分配 '+yuan(limit-(n-v)));buckets.set(key,n)}
 const splits=new Map(a.filter(x=>x.t===8).map(x=>[x.source,x]));
 for(const x of a){
  if(x.t===3&&'plan' in x){
   const plan=map.get(x.plan),b=map.get(plan?.part),split=splits.get(x.id);
   if(plan?.t!==9||!b||(b.t===1?b.id:b.contract)!==x.contract)fail('收付款与计划所属合同不符');
   if(b.t===7?split?.part!==b.id||split.amount!==x.amount:split)fail('收付款分配须与计划一致');
   cap('paid:'+plan.id,x.amount,plan.amount,'已收付款超过计划金额')
  }
  if(x.t<6)continue;
  for(let [k,,ty=''] of fields[x.t])if(ty.startsWith('date')&&x[k]&&(!Number.isFinite(Date.parse(x[k]))||new Date(x[k]).toISOString().slice(0,10)!==x[k]))fail('请核对日期');
  if(x.t===6){
   if(!x.phase)fail('请填写项目状态');
   if(!projectRole(map.get(x.org)))fail('项目客户请选择客户或双重身份单位');
   if(x.code)unique('code:'+x.code);
  }
  if(x.t===11){
   if(!vendorRole(map.get(x.org)))fail('请选择供应商或双重身份单位');
   unique('supplier:'+x.project+':'+x.org)
  }
  if(x.t===7){
   const c=map.get(x.contract),p=map.get(x.project);
   if(c.side==='销售'&&c.org!==p.org)fail('销售合同与项目客户不匹配');
   if(c.side==='采购'&&!vendorRole(map.get(c.org)))fail('请将采购单位设为供应商或双重身份');
   unique('part:'+p.id+':'+c.id);
   cap('contract:'+c.id,x.amount,c.amount,'合同分摊超额')
  }
  if(x.t===8){
   const b=map.get(x.part),s=map.get(x.source);
   if(s.t!==3&&!(legacy&&s.t===5)||s.contract!==b.contract)fail('请核对收付款所属合同');
   unique('split:'+x.part+':'+s.id);
   cap('source:'+s.id,x.amount,s.amount,'单据分配超额');
   cap('link:'+b.id+':'+s.t,x.amount,b.amount,'超过本项目合同份额')
  }
  if(x.t===9){
   if(!!x.date===!!x.when?.trim())fail('请指定预约日期或时间说明');
   if(x.percent||x.basis){if(!x.percent||!x.basis||percentAmount(x.basis,x.percent)!==x.amount)fail('预约比例与金额不符')}
   const b=map.get(x.part);
   if(b.t===1)cap('contract:'+b.id,x.amount,b.amount,'合同未分配部分已有预约，请先调整预约或分摊金额');
   else cap('plan:'+x.part,x.amount,b.amount,'预约总额超过本项目份额')
  }
  if(x.t===10){
   if((x.settled||0)>x.amount)fail('已付不能超过该笔费用');

  }
 }
}
function projectStats(p){
 const links=belongs(p,7),expenses=belongs(p,10),sales=links.filter(b=>direction(b)==='销售'),buys=links.filter(b=>direction(b)==='采购');
 const income=sum(sales),cost=sum(buys),extra=sum(expenses),profit=income-cost-extra;
 const got=sales.reduce((v,b)=>v+used(b,3),0),sent=buys.reduce((v,b)=>v+used(b,3),0),otherPaid=sum(expenses,'settled');
 const ar=income-got,ap=cost-sent,owing=extra-otherPaid;
 const vendors=new Set([...buys.map(b=>get(b.contract).org),...belongs(p,11).map(x=>x.org)]);
 return {p,links,expenses,sales,buys,income,cost,extra,profit,got,sent,otherPaid,ar,ap,owing,vendors,rate:income?(100*profit/income).toFixed(2)+'%':'—'}
}
function planContract(b){return b.t===1?b:get(b.contract)}
function planBase(b){return b.t===1?available(b):b.amount}
function planCompare(x,y){
 return (x.date||'9999-12-31').localeCompare(y.date||'9999-12-31')||x.id.localeCompare(y.id)
}
// Cache only the derived reminder balances. Never change project cash allocations.
// A direct payment made before an appointment is not a payment on that appointment.
function planTotals(rows){
 const totals=new Map();
 for(const r of rows)if(r.t===3&&r.plan)totals.set(r.plan,(totals.get(r.plan)||0)+r.amount);
 return totals
}
function applyPlanPayments(plans,paidAmount,directed=new Map()){
 for(const x of plans)paidAmount-=directed.get(x.id)||0;
 const credit=paidAmount?[{start:0,end:paidAmount}]:[];
 return plans.sort(planCompare).map(x=>{
  let remaining=x.amount-(directed.get(x.id)||0);
  for(let i=0;i<credit.length&&remaining;i++){
   const range=credit[i],from=Math.max(range.start,x.prior||0);
   if(from>=range.end)continue;
   const take=Math.min(remaining,range.end-from);
   remaining-=take;
   if(from>range.start)credit.splice(i++,0,{start:range.start,end:from});
   range.start=from+take;
   if(range.start===range.end)credit.splice(i--,1)
  }
  return {x,d:x.date||'',remaining}
 })
}
function scopePaid(b){
 return b.t===7?used(b,3):Math.min(available(b),paid(b)-linked(b.id,7).reduce((v,r)=>v+used(r,3),0))
}
function appointmentLimit(b,x=null){
 const c=planContract(b),scopes=[c,...linked(c.id,7)];
 const outstanding=scopes.reduce((v,r)=>v+sum(installments(r),'remaining'),0);
 const global=left(c)-outstanding,local=planBase(b)-scopePaid(b)-sum(installments(b),'remaining');
 return Math.max(0,Math.min(local,global,planBase(b)-sum(parts(b,9))))+(x?.id?x.amount:0)
}
let planLedger,planBalances;
function installments(b){
 if(planLedger!==data){planLedger=data;planBalances=new Map()}
 if(planBalances.has(b.id))return planBalances.get(b.id);
 const c=planContract(b),links=linked(c.id,7),pending=[],directed=planTotals(linked(c.id,3));
 let assigned=0;
 for(const scope of [...links,c]){
  let credit=scope===c?Math.min(available(c),paid(c)-assigned):used(scope,3);
  assigned+=credit;
  const rows=applyPlanPayments(parts(scope,9),credit,directed);
  for(const row of rows)if(row.remaining)pending.push(row);
  planBalances.set(scope.id,rows)
 }
 // Unallocated payments can leave more scheduled than the contract still owes.
 // Cap reminders at the actual outstanding amount, earliest appointments first.
 let excess=sum(pending,'remaining')-left(c);
 if(excess>0)for(const r of pending.sort((a,b)=>planCompare(a.x,b.x))){
  const offset=Math.min(excess,r.remaining);
  r.remaining-=offset;r.estimated=offset;excess-=offset;
  if(!excess)break
 }
 return planBalances.get(b.id)
}
function planDates(b){
 const c=planContract(b),p=get(b.project);
 if(!left(c))return [];
 return installments(b).filter(r=>r.remaining).map(r=>({x:b,amount:r.remaining,planId:r.x.id,d:r.d,
  s:'待'+groupLabel(c)+' '+yuan(r.remaining),caption:[p?.name,title(get(c.org)),c.name,r.x.name].filter(Boolean).join(' · ')}))
}
function projectDates(){
 const ds=[];
 for(const b of list(7))if(parts(b,9).length)ds.push(...planDates(b));
 return ds
}
function percentAmount(base,text){
 if(!/^\d{1,3}(\.\d{1,2})?$/.test(text)||money(text)>10000||!money(text))throw Error('比例需大于 0 且不超过 100%，最多两位小数');
 const rate=money(text);
 return Math.floor(base/10000)*rate+Math.round((base%10000)*rate/10000)
}
function legacyPaid(b){
 return Math.max(0,scopePaid(b)-sum(linked(planContract(b).id,3).filter(r=>r.plan&&get(r.plan).part===b.id)))
}
function cashVerb(c){return c.side==='销售'?'收款':'付款'}
function toggleDone(done){
 const date=$('dateMode'),buttons=date.previousElementSibling;
 buttons.hidden=done;
 date.hidden=!done&&buttons.lastElementChild.getAttribute('aria-pressed')==='true';
 $('dateOther').hidden=done||!date.hidden;
 date.querySelector('label').textContent=done?'实际'+cashVerb(planContract(get(draft.part)))+'日期 *':'预约日期 *';
 $('planAlarm').parentElement.hidden=done;
 const input=$('f_date');
 if(done){input.dataset.booked=input.value;input.value=today()}else input.value=input.dataset.booked;
 $('editForm').querySelector('footer .primary').textContent=done?'保存并结清':'保存记录'
}
function planEditor(x){
 const b=get(x.part),c=planContract(b),scope=b.t===7?get(b.project).name:linked(c.id,7).length?'未分配部分':'合同总额';
 const toggle=(id,a,b,second)=>'<div class="apptToggle">'+[a,b].map((s,i)=>'<button type="button" aria-pressed="'+(!!i===second)+'" onclick="switchAppointment(this,\''+id+'\','+i+')">'+s+'</button>').join('')+'</div>';
 return '<section class="card planQuota"><b>'+esc(c.name)+'</b><small>合同总额 '+yuan(c.amount)+(b.t===7||linked(c.id,7).length?' · '+esc(scope)+' '+yuan(planBase(b)):'')+'</small><strong>本次最多可预约 '+yuan(appointmentLimit(b,x))+'</strong></section>'+
 (!x.id?'<label class="planAlarm doneOption"><input id="planDone" type="checkbox" onchange="toggleDone(this.checked)">已'+cashVerb(c)+'，保存时一并结清</label>':'')+
 toggle('date','具体日期','时间说明',!!x.when)+
 '<div id="dateMode" '+(x.when?'hidden':'')+'><label for="f_date">预约日期 *</label><input type="date" id="f_date" value="'+esc(x.date||'')+'"><label class="planAlarm"><input id="planAlarm" type="checkbox">保存后添加系统日历提醒</label></div>'+
 '<div id="dateOther" '+(x.when?'':'hidden')+'><label for="f_when">什么时候'+groupLabel(c)+' *</label><input id="f_when" maxlength="120" placeholder="如验收后 7 天" value="'+esc(x.when||'')+'"><small>列在总览的「待定日期」中，确定日期后可添加日历提醒。</small></div>'+
 toggle('amount','按金额','按比例',!!x.percent)+
 '<div id="amountMode" '+(x.percent?'hidden':'')+'><label for="f_amount">预约金额（元） *</label><input id="f_amount" inputmode="decimal" oninput="previewAppointment()" value="'+(x.amount?moneyText(x.amount):'')+'"></div>'+
 '<div id="amountOther" '+(x.percent?'':'hidden')+'><label for="f_percent">预约比例（%） *</label><input id="f_percent" inputmode="decimal" placeholder="如 30" oninput="previewAppointment()" value="'+esc(x.percent||'')+'"></div><small id="apptHint" aria-live="polite"></small>'
}
function switchAppointment(btn,key,index){
 $(key+'Mode').hidden=!!index;$(key+'Other').hidden=!index;
 for(const el of btn.parentNode.children)el.setAttribute('aria-pressed',el===btn);
 previewAppointment()
}
function readAppointment(x,preview=false){
 x.part=draft.part;
 if(!preview){
  if($('dateMode').hidden)x.when=$('f_when').value.trim();else x.date=$('f_date').value;
  if(!x.date&&!x.when)throw Error('请选择日期或填写时间说明')
 }
 const b=get(x.part),base=planBase(b),limit=appointmentLimit(b,draft);
 if(!preview){
  const prior=draft.id?draft.prior:legacyPaid(b);
  if(prior)x.prior=prior
 }
 if($('amountMode').hidden){
  x.percent=$('f_percent').value.trim();
  x.basis=draft.percent===x.percent?draft.basis:base;
  x.amount=percentAmount(x.basis,x.percent)
 }else x.amount=money($('f_amount').value.trim());
 if(!x.amount)throw Error('预约金额至少为 0.01 元');
 if(x.amount>limit)throw Error('超过可预约金额，最多 '+yuan(limit));
 return limit-x.amount
}
function previewAppointment(){
 const hint=$('apptHint'),x={};
 try{
  const rest=readAppointment(x,true);
  hint.className='';
  hint.textContent=(x.percent?yuan(x.basis)+' × '+x.percent+'% = '+yuan(x.amount)+' · ':'')+'还可预约 '+yuan(rest)
 }catch(e){hint.className='past';hint.textContent=e.message}
}
function pendingSources(b){
 return used(b,3)<b.amount?linked(b.contract,3).filter(x=>!x.plan&&unassigned(x)>0):[]
}
function chips(s){
 const tags=[[s.p.phase,s.p.phase==='已完结'?'done':'']];
 if(s.ar)tags.push([s.got?'回款未收齐':'客户未回款','warn']);
 if(s.ap)tags.push([s.sent?'供应商未付清':'供应商未付款','warn']);
 if(s.owing)tags.push(['杂费未付清','warn']);
 if(s.links.some(b=>pendingSources(b).length))tags.push(['有收付款待分配','warn']);
 if(s.income&&!s.ar&&!s.ap&&!s.owing)tags.push(['款项已结清','']);
 if(s.links.some(b=>installments(b).some(r=>r.remaining&&r.d&&r.d<today())))tags.push(['已逾期','late']);
 return '<div class="tags">'+tags.map(([name,cl])=>'<em class="'+cl+'">'+esc(name)+'</em>').join('')+'</div>'
}

function fold(title,body,extra=''){
 return '<details class="fold '+extra+'"><summary>'+title+glyph('down')+'</summary><div class="inside">'+body+'</div></details>'
}
function phaseTags(s){
 const late=s.links.some(b=>installments(b).some(r=>r.remaining&&r.d&&r.d<today()));
 return '<span class="tags"><em>'+esc(s.p.phase)+'</em>'+(late?'<em class="late">已逾期</em>':s.income&&!s.ar&&!s.ap&&!s.owing?'<em>款项已结清</em>':'')+'</span>'
}
function smallAmounts(ar,ap){
 return '<div class="smallAmounts"><span>待回款 <b>'+yuan(ar)+'</b></span><span>待付款 <b>'+yuan(ap)+'</b></span></div>'
}
function projectRow(p,s=projectStats(p)){
 const extra=page.sort==='income'?' · 销售额 '+yuan(s.income):'';
 return '<button class="row pr" onclick="detail(\''+p.id+'\')"><div class="line"><b>'+esc(p.name)+'</b>'+glyph('next')+'</div><div class="line identity"><small>客户名称　'+esc(get(p.org).name)+extra+'</small>'+phaseTags(s)+'</div><div class="rowProfit">项目毛利 <b>'+yuan(s.profit)+'</b></div>'+smallAmounts(s.ar,s.ap+s.owing)+'</button>'
}
function projectWords(p){
 let s=projectStats(p);
 return [p.name,p.code,p.phase,p.note,get(p.org).name,...Array.from(s.vendors,id=>title(get(id))),...s.expenses.map(x=>x.name),...s.links.map(b=>[get(b.contract).name,get(b.contract).code,...parts(b,8).map(r=>get(r.source)?.name),...linked(b.contract,5).map(x=>x.name)].join(' ')),...p.files.map(f=>f.name)].join(' ')
}
function projectResults(){
 const filter=page.filter||0,k=page.sort||'recent',q=$('q').value.trim().toLowerCase().split(/\s+/);
 let results=list(6).map(projectStats).filter(s=>[true,s.p.phase==='进行中',s.ar>0,s.ap+s.owing>0,s.p.phase==='已完结'][filter]&&q.every(w=>projectWords(s.p).toLowerCase().includes(w)));
 if(k==='old')results.reverse();
 if(k==='az'||k==='za')results.sort((a,b)=>a.p.name.localeCompare(b.p.name,'zh-CN')*(k==='az'?1:-1));
 if(['ar','ap','income','profit'].includes(k))results.sort((a,b)=>b[k]-a[k]+(k==='ap'?b.owing-a.owing:0));
 $('totals').textContent=results.length+' 个项目';
 $('rows').innerHTML=visibleRows(results,s=>projectRow(s.p,s))||'<div class="empty projectEmpty">'+icon(10)+'<h2>'+(list(6).length?'暂无匹配项目':'从一个客户开始')+'</h2><small>'+(list(6).length?'试试其他分类或关键词':'关联客户合同和采购合同，汇总项目收支')+'</small>'+(!list(6).length?'<button class="primary" onclick="edit(6)">＋ 新建项目</button>':'')+'</div>'
}
const jump=(id,text)=>'<button class="link" onclick="detail(\''+id+'\')">'+esc(text)+' ›</button>';
const plus=(action,label)=>'<button class="soft pill" onclick="'+action+'">＋ '+label+'</button>';
const pageHead=(x,label)=>head(label,'<button class="soft" onclick="edit('+x.t+',page.id)">编辑</button>');
const removeButton=label=>'<button class="wide danger" onclick="del()">'+label+'</button>';
function moneyPairs(arr){return arr.map(([k,v])=>pair(k,typeof v==='number'?yuan(v):v)).join('')}
function progress(n,m){return '<div class="track"><i style="width:'+(m?n*100/m:0)+'%"></i></div>'}

function linkCard(b){
 const c=get(b.contract),n=used(b,3),dir=groupLabel(c),waiting=pendingSources(b).length;
 const status= n===b.amount?'已结清':n?'部分'+dir:'未'+dir;
 const main='<button class="row linkcard" onclick="detail(\''+c.id+'\')"><span class="line"><b>'+esc(c.name)+'</b>'+glyph('next')+'</span><span class="line subtle"><span>'+(b.amount===c.amount?'全额计入':'本项目金额')+' <b>'+yuan(b.amount)+'</b></span><em class="'+(n===b.amount?'':'warn')+'">'+status+'</em></span>'+(waiting?'<small>有收付款待分配</small>':'')+'</button>';
 const balance=c.side==='采购'?'<small class="freeAmount">合同剩余可分配 '+yuan(available(c))+'</small>':'';
 return '<div class="contractTile">'+main+'<div class="contractFoot">'+balance+'<button class="unlinkDeal" data-unlink="'+b.id+'" onclick="detachProject(\''+b.id+'\')">解绑合同</button></div></div>'
}
function focusCard(label,n,rows,caption,sub='',below=''){
 return '<section class="hero focus"><div class="focusTitle">'+label+'</div><div class="line"><strong>'+yuan(n)+'</strong>'+sub+'</div>'+below+fold(caption,moneyPairs(rows))+'</section>'
}
function focusProject(s,i){
 const sections=[
  ['销售与回款明细',[['销售额',s.income],['已回款',s.got]]],
  ['采购与付款明细',[['采购额',s.cost],['已付供应商',s.sent],['供应商待付',s.ap]]],
  ['杂费收支明细',[['杂费合计',s.extra],['杂费已付',s.otherPaid],['杂费待付',s.owing]]],
  ['查看毛利计算',[['销售额',s.income],['采购额',s.cost],['购销差额',s.income-s.cost],['杂费',s.extra]]]
 ];
 const [caption,rows]=sections[i];
 const income=yuan(s.income),expense=yuan(s.cost+s.extra);
 const size='min(26px,'+60/Math.max(income.length,expense.length)+'vw)';
 const metric=(label,value)=>'<div><small>'+label+'</small><b style="font-size:'+size+'">'+value+'</b></div>';
 return '<section class="hero focus earnings projectTotals"><div class="ledgerPair">'+metric('收入',income)+metric('支出',expense)+'</div>'+
  '<div class="line"><span class="grossValue">毛利 <strong>'+yuan(s.profit)+'</strong></span>'+(i===3?'<span class="rate">毛利率 '+s.rate+'</span>':'')+'</div>'+
  smallAmounts(s.ar,s.ap+s.owing)+fold(caption,moneyPairs(rows)+(i===3?'<small>毛利按销售额减采购额及杂费计算，不自动扣税。</small>':''))+'</section>'
}
function attach(p,side,org=''){
 if(side==='采购')return purchasePicker(p,org);
 const opts=contracts('销售').filter(c=>c.org===p.org&&available(c)>0&&!belongs(p,7).some(b=>b.contract===c.id));
 panel('关联销售合同','<div class="lookup"><small class="saleOwner">客户　'+esc(get(p.org).name)+'</small><input id="findDeal" placeholder="搜索合同、编号、单位"></div><div id="deals" class="panelBody choices"></div><div class="sheetFoot"><button id="newDeal">＋ 新建销售合同并关联</button></div>');
 function fill(){
  let q=$('findDeal').value.trim().toLowerCase();
  $('deals').innerHTML=opts.filter(c=>[c.name,c.code,get(c.org).name].join(' ').toLowerCase().includes(q)).map(c=>'<button data-deal="'+c.id+'"><span>'+esc(c.name)+'<small>'+esc([get(c.org).name,c.code].filter(Boolean).join(' · '))+'</small><small class="money">可分配 '+yuan(available(c))+'</small></span>'+glyph('next')+'</button>').join('')||'<div class="empty">暂无可关联的合同<small>已关联或已分完的合同不会重复出现</small></div>';
  $('deals').querySelectorAll('button').forEach(el=>el.onclick=()=>{let c=get(el.dataset.deal);hidePanel(false);edit(7,'',{project:p.id,contract:c.id,amount:available(c)})})
 }
 $('findDeal').oninput=fill;fill();
 $('newDeal').onclick=()=>{hidePanel(false);edit(1,'',{side:'销售',org:p.org,fromProject:p.id})}
}
function projectDetail(p){
 const s=projectStats(p),id=p.id,current=page.section??3;
 let h=pageHead(p,'项目详情')+'<div class="projectName">'+esc(p.name)+'</div><div class="line identity"><div class="customerName"><span>客户名称</span>'+jump(p.org,get(p.org).name)+'</div>'+phaseTags(s)+'</div>';
 h+='<div class="subnav">'+[[3,'汇总'],[0,'客户'],[1,'供应商'],[2,'杂费']].map(([i,k])=>'<button class="'+(current===i?'active':'')+'" onclick="sectionTo('+i+')">'+k+'</button>').join('')+'</div><div id="area">'+focusProject(s,current);
 if(current===0){
  h+='<h2 class="line">销售合同 '+plus("attach(get(page.id),'销售')",'关联合同')+'</h2>'+(s.sales.map(linkCard).join('')||'<div class="empty">选择已有销售合同或新建合同<small>仅显示这家客户的合同</small></div>');
 }
 if(current===1){
  h+='<h2 class="line">供应商 '+plus("addVendor()",'绑定新供应商')+'</h2>';
  for(const org of s.vendors)h+=vendorCard(s,org);
  if(!s.vendors.size)h+='<div class="empty">尚未绑定供应商<small>先绑定供应商，再为它选择采购合同</small></div>'
 }
 if(current===0||current===1)h+=contractInvoices(current===0?s.sales:s.buys);
 if(current===2){
  h+='<h2 class="line">杂费 '+plus("edit(10,'',{project:page.id})",'新增杂费')+'</h2>'+(s.expenses.map(x=>row(x)).join('')||'<div class="empty">暂未登记杂费</div>')+'<small>只登记采购合同以外的费用，避免重复计入。</small>'
 }
 if(current===3){
  const info=fields[6].filter(([k])=>p[k]&&!['org','phase','name'].includes(k)).map(([k,l])=>pair(l,esc(p[k]))).join('');
  if(info||p.files.length)h+='<section class="card projectInfo">'+(info?'<b>项目资料</b>'+info:'')+(p.files.length?'<div class="projectFiles"><b>项目附件</b>'+fileRows(p.files,false)+'</div>':'')+'</section>';
  h+=fold('资金往来',chips(s)+moneyPairs([['已收客户款',s.got],['已付供应商款',s.sent],['供应商待付',s.ap],['杂费已付',s.otherPaid],['杂费待付',s.owing],['实收减实付',s.got-s.sent-s.otherPaid]])+'<small>已收客户款 − 已付供应商款 − 已付杂费</small>','box');
  h+=contractInvoices(s.links);
  let ds=projectDates().filter(e=>projectOf(e.x).id===id).sort((a,b)=>(a.d||'9999-12-31').localeCompare(b.d||'9999-12-31'));
  h+=fold('收付款预约',ds.map(dueRow).join('')||'<small>暂无待结款项</small>','box')+removeButton('删除项目')
 }
 return h+'</div>'
}
function sectionTo(i){page.section=i;let y=scrollY;render();scrollTo(0,Math.min(y,document.querySelector('.subnav').offsetTop))}
function vendorLink(project,org){return {id:uid(),t:11,project,org,files:[]}}
function addVendor(){
 const p=get(page.id),bound=projectStats(p).vendors;
 const opts=list(4).filter(v=>vendorRole(v)&&!bound.has(v.id)).map(v=>{
  const deals=rel('org',1,v.id).filter(c=>c.side==='采购');
  const names=deals.map(c=>[c.name,c.code].filter(Boolean).join(' · '));
  const search=[v.name,...contactsOf(v).map(c=>[c.name,c.tag,c.phone].join(' ')),...names].join(' ').toLowerCase();
  return {v,names,search}
 });
 panel('绑定新供应商','<div class="lookup"><input id="findVendor" placeholder="搜索供应商、合同、编号或联系人"></div><div id="vendorList" class="panelBody choices"></div><div class="sheetFoot"><button id="newVendor">＋ 新建供应商并绑定</button></div>');
 function fill(){
  const q=$('findVendor').value.trim().toLowerCase();
  $('vendorList').innerHTML=opts.filter(o=>o.search.includes(q)).map(({v,names})=>{
   const example=names.find(n=>n.toLowerCase().includes(q))||names[0];
   const hint=names.length?names.length+' 份采购合同 · '+esc(example):'暂无采购合同';
   return '<button data-vendor="'+v.id+'"><span>'+esc(v.name)+'<small>'+hint+'</small></span><span class="chip saleChip">绑定</span></button>'
  }).join('')||'<div class="empty">'+(q?'未找到匹配的供应商':'暂无可绑定的供应商')+'<small>已绑定的供应商不会重复显示</small></div>';
  $('vendorList').querySelectorAll('button').forEach(b=>b.onclick=()=>{
   const org=b.dataset.vendor;
   try{commit([vendorLink(p.id,org),...data]);hidePanel(false);render()}
   catch(e){hidePanel(false);msg(e.message);return}
   if(rel('org',1,org).some(c=>c.side==='采购'))purchasePicker(p,org);
   else msg('已绑定供应商')
  })
 }
 $('findVendor').oninput=fill;fill();
 $('newVendor').onclick=()=>{hidePanel(false);edit(4,'',{role:'供应商',nextVendor:p.id})}
}
function vendorCard(s,org){
 const p=s.p,arr=s.buys.filter(b=>get(b.contract).org===org);
 const n=arr.reduce((v,b)=>v+used(b,3),0),binding=belongs(p,11).find(x=>x.org===org);
 const bound=new Set(arr.map(b=>b.contract));
 const remaining=rel('org',1,org).filter(c=>c.side==='采购'&&!bound.has(c.id));
 const free=remaining.filter(c=>available(c)>0),count=free.length;
 let h='<div class="vendor" data-supplier="'+org+'"><div class="line">'+jump(org,get(org).name)+plus("attach(get(page.id),'采购','"+org+"')",count?'绑定合同（'+count+'）':'绑定合同')+'</div>';
 if(arr.length)h+=fold('结算明细',moneyPairs([['已付',n],['待付',sum(arr)-n]]))+arr.map(linkCard).join('');
 if(remaining.length){
  h+='<div class="pendingDeals"><small>未绑定的采购合同 · '+count+' 份可分配</small>';
  for(const c of [...free,...remaining.filter(c=>!available(c))].slice(0,3)){
   const left=available(c);
   h+='<button data-existing="'+c.id+'" '+(left?'onclick="startPurchase(this.dataset.existing)"':'disabled')+'><span>'+esc(c.name)+'<small>'+esc(c.code?c.code+' · ':'')+(left?'可分配 '+yuan(left):'已分配完')+'</small></span>'+(left?chip('绑定'):'')+'</button>'
  }
  if(remaining.length>3)h+='<button onclick="purchasePicker(get(page.id),this.closest(&quot;[data-supplier]&quot;).dataset.supplier)">查看全部采购合同 '+glyph('next')+'</button>';
  h+='</div>'
 }
 if(binding&&(binding.files.length||binding.note))h+=jump(binding.id,'供应商关联详情');
 if(!arr.length&&binding)h+='<div class="line emptySupplier"><small>'+(remaining.length?'尚未计入项目成本':'未绑定采购合同')+'</small><button class="unlinkVendor" onclick="unbindVendor(\''+binding.id+'\')">解绑供应商</button></div>';
 return h+'</div>'
}
function vendorHasContracts(x){
 return belongs(get(x.project),7).some(b=>get(b.contract).org===x.org&&direction(b)==='采购')
}
function unbindVendor(id){
 const x=get(id);
 if(vendorHasContracts(x))return msg('请先解绑该供应商在本项目的全部采购合同');
 const body='从「'+get(x.project).name+'」解绑「'+get(x.org).name+'」。'+(x.files.length||x.note?'该绑定的备注与附件将一并移除。':'')+'供应商档案、联系人、原合同和其他项目不变。';
 ask('trash','解绑供应商？',body,'确认解绑',()=>{
  if(vendorHasContracts(x))return msg('请先解绑全部采购合同');
  commit(data.filter(r=>r.id!==id));
  stack=stack.filter(p=>p.id!==id);
  if(page.id===id){if(!goBack(true))tab(6)}
  else{const y=scrollY;render();scrollTo(0,y)}
  msg('供应商已从本项目解绑')
 })
}
function startPurchase(id){
 const c=get(id),p=get(page.id);
 if(!c||c.side!=='采购'||!projectStats(p).vendors.has(c.org)||available(c)<=0||belongs(p,7).some(b=>b.contract===id))return msg('该合同当前不可绑定');
 hidePanel(false);edit(7,'',{project:p.id,contract:c.id,amount:available(c)})
}
function purchasePicker(p,org){
 if(!org||!projectStats(p).vendors.has(org))return msg('请先绑定供应商');
 const supplier=get(org),all=rel('org',1,org);
 const items=all.filter(c=>c.side==='采购'),sales=all.filter(c=>c.side==='销售');
 const attached=new Set(belongs(p,7).map(b=>b.contract));
 panel('绑定采购合同','<div class="lookup"><small class="saleOwner">供应商　'+esc(supplier.name)+'</small><input id="findDeal" placeholder="搜索合同名称或编号"></div><div id="deals" class="panelBody choices"></div><div class="sheetFoot"><button id="newDeal">＋ 新建该供应商的采购合同</button></div>');
 function fill(){
  const q=$('findDeal').value.trim().toLowerCase();
  const matches=c=>[c.name,c.code].join(' ').toLowerCase().includes(q);
  const purchases=items.filter(matches),other=sales.filter(matches);
  $('deals').innerHTML=purchases.map(c=>{
   const left=available(c),reason=attached.has(c.id)?'本项目已绑定':!left?'已分配完':'';
   return '<button '+(reason?'disabled':'data-deal="'+c.id+'"')+'><span>'+esc(c.name)+(c.code?'<small>'+esc(c.code)+'</small>':'')+'<small>合同总额 '+yuan(c.amount)+' · 已分配 '+yuan(c.amount-left)+'</small><small class="freeAmount">剩余可分配 '+yuan(left)+'</small></span>'+(reason?chip(reason):glyph('next'))+'</button>'
  }).join('')||'<div class="empty">'+(q?'没有匹配的合同':'该供应商还没有采购合同')+'</div>';
  if(other.length){
   const check=document.createElement('details');check.className='checkSales';check.open=!purchases.length;
   check.innerHTML='<summary>该单位另有 '+other.length+' 份销售合同</summary><small>销售合同不能作为采购成本。若录入方向有误，可在原合同中核对修改。</small>'+
    other.map(c=>'<button data-review-sale="'+c.id+'"><span>'+esc(c.name)+'<small>'+esc([c.code,yuan(c.amount)].filter(Boolean).join(' · '))+'</small></span>'+chip('核对方向')+'</button>').join('');
   $('deals').appendChild(check);
   check.querySelectorAll('[data-review-sale]').forEach(el=>el.onclick=()=>{
    const c=get(el.dataset.reviewSale);hidePanel(false);
    if(linked(c.id,7).length||linked(c.id,3).length||parts(c,9).length||list(2).some(x=>x.sell===c.id)){
     detail(c.id);msg('该销售合同已有业务关联，请先核对原合同');return
    }
    edit(1,c.id);page.reviewVendor={project:p.id,org};
    $('contractSideHint').hidden=false;
    $('contractSideHint').textContent='核对原合同。若应为采购，请将上方业务方向改为采购并保存。'
   })
  }
  $('deals').querySelectorAll('[data-deal]').forEach(el=>el.onclick=()=>{
   startPurchase(el.dataset.deal)
  })
 }
 $('findDeal').oninput=fill;fill();
 $('newDeal').onclick=()=>{hidePanel(false);edit(1,'',{side:'采购',org,fromProject:p.id})}
}
function allocationLimit(x){
 return available(get(x.contract))+(x.id?get(x.id).amount:0)
}
function purchaseOverview(x,c){
 const free=available(c);
 return '<section class="card buyOverview">'+chip('采购','buyChip')+' <b>'+esc(c.name)+'</b><small>'+esc(get(c.org).name)+'</small>'+moneyPairs([['合同总额',c.amount],['已分配',c.amount-free],['剩余可分配',free]])+'</section>'
}
function allocationInput(x){
 const max=allocationLimit(x),c=get(x.contract);
 return '<div class="line allocHead"><label for="f_amount">本项目分摊金额 *</label><button id="useAll" type="button" class="soft pill" onclick="useAllAvailable()">'+(max===c.amount?'全额计入':'用完可分配金额')+'</button></div>'+
 '<input id="f_amount" inputmode="decimal" required value="'+moneyText(x.amount)+'" oninput="previewAllocation()"><small id="allocationPreview" aria-live="polite"></small>'
}
function useAllAvailable(){
 $('f_amount').value=moneyText(allocationLimit(draft));$('f_amount').dispatchEvent(new Event('input'))
}
function previewAllocation(){
 const box=$('allocationPreview');if(!box)return;
 const max=allocationLimit(draft);
 let amount=0;
 try{amount=money($('f_amount').value.trim())}catch(e){}
 const ok=amount>0&&amount<=max;
 box.classList.toggle('invalid',!ok);
 box.textContent=ok?'本次保存后，合同剩余可分配 '+yuan(max-amount):'请填写大于 0 且不超过 '+yuan(max)+' 的金额';
 return ok
}
function splitSource(b,s){
 if(s.t!==3)return;
 const prev=parts(b,8).find(x=>x.source===s.id),extra=prev?.amount||0,
 max=Math.min(unassigned(s)+extra,b.amount-used(b,s.t)+extra);
 if(!max)return msg('没有剩余可分配金额');
 edit(8,prev?.id||'',{source:s.id,part:b.id,amount:max})
}

function planScopes(c){
 const links=linked(c.id,7);
 if(available(c)>0)links.push(c);
 return links
}
function planScopeName(b){
 return b.t===7?get(b.project).name:linked(b.id,7).length?'未分配部分':'本合同'
}
function planBalance(plan){
 const x=get(plan);
 return installments(get(x.part)).find(r=>r.x.id===plan).remaining
}
function finishPlan(plan){
 const b=get(get(plan).part),amount=planBalance(plan);
 if(amount)edit(3,'',{plan,contract:planContract(b).id,amount})
}
function addAppointment(){
 const c=get(page.id),choices=planScopes(c).map(b=>({b,limit:appointmentLimit(b)})).filter(r=>r.limit);
 const start=({b,limit})=>edit(9,'',{part:b.id,amount:limit});
 if(!choices.length)return msg(left(c)?'剩余款项已全部预约，可点选已有计划修改':'合同款项已结清');
 if(choices.length===1)return start(choices[0]);
 panel('选择预约范围','<div class="panelBody choices">'+choices.map(({b,limit},i)=>
  '<button data-scope="'+i+'"><span>'+esc(planScopeName(b))+'<small>最多可预约 '+yuan(limit)+'</small></span>'+glyph('next')+'</button>'
 ).join('')+'</div>');
 activePanel.layer.querySelectorAll('[data-scope]').forEach(btn=>btn.onclick=()=>{
  hidePanel(false);start(choices[Number(btn.dataset.scope)])
 })
}
function contractPlan(c){
 const verb=groupLabel(c),received=c.side==='销售'?'已收':'已付',scopes=planScopes(c),rows=[];
 for(const b of scopes)for(const r of installments(b))rows.push(r);
 rows.sort((a,b)=>planCompare(a.x,b.x));
 const free=Math.max(0,left(c)-sum(rows,'remaining'));
 const status=free?'可预约 '+yuan(free):left(c)?'已全部预约':'款项已结清';
 const header='<div class="line entryTitle"><b>'+verb+'计划</b><small class="planCapacity">'+status+'</small>'+(free?'<button class="addPlan" aria-label="新增'+verb+'预约" onclick="addAppointment()">＋</button>':'')+'</div>';
 const warn=scopes.some(b=>b.t===7)&&linked(c.id,3).some(r=>!r.plan&&unassigned(r)>0)?'<small class="past">有收付款尚未分配，请在关联项目中核对。暂计金额按最早预约抵扣。</small>':'';
 const items=rows.map(({x,d,remaining,estimated})=>{
  const calendar=d&&remaining?'<button class="calAdd" aria-label="添加日历提醒" onclick="planReminder(\''+x.id+'\')">'+glyph('date')+'</button>':'';
  const sub=[scopes.length>1||get(x.part).t===7?planScopeName(get(x.part)):'',x.name].filter(Boolean).join(' · ');
  const tag=!remaining?'已结清':d?settlementDays(d):'日期待定';
  return '<div class="plan"><button class="planrow" onclick="detail(\''+x.id+'\')">'+
   '<span class="planWhen">'+esc(d||x.when)+chip(tag,!remaining?'saleChip':d&&d<=today()?'lateChip':'')+'</span>'+
   (sub?'<small>'+esc(sub)+'</small>':'')+
   '<span class="planMoney"><span>预约'+(x.percent?' '+esc(x.percent)+'%':'')+' <b>'+yuan(x.amount)+'</b></span>'+
   '<span>'+(estimated?'暂计':'')+received+' <b>'+yuan(x.amount-remaining)+'</b></span></span></button>'+
   (remaining?'<div class="planTools">'+calendar+'<button class="finishPlan" onclick="finishPlan(\''+x.id+'\')">确认'+cashVerb(c)+'</button></div>':'')+'</div>'
 }).join('');
 return '<section class="card permanentPlan">'+header+warn+(items||'<small class="emptyPlan">暂时没有任何计划</small>')+'</section>'
}
function planReminder(id){
 const i=deadlines().findIndex(e=>e.planId===id);
 if(i>=0)cal(i);else msg('已结清的预约无需提醒')
}
function projectPayments(b){
 const c=get(b.contract),verb=groupLabel(c);
  const t=3,items=linked(c.id,t),rest=b.amount-used(b,t),label=verb+'流水';
  const rows=items.map(x=>{
   const r=parts(b,8).find(y=>y.source===x.id),free=unassigned(x);
   if(x.plan)return r?'<div class="source">'+jump(x.id,x.date+' · '+yuan(x.amount))+'<small>按计划计入</small></div>':'';
   let meta=r?.amount===x.amount?'全额计入':r?'原单 '+yuan(x.amount):'未计入';
   if(free&&free!==x.amount)meta+=' · 可分配 '+yuan(free);
   return '<div class="source"><div class="line">'+jump(x.id,title(x))+'<b>'+yuan(r?.amount??x.amount)+'</b></div><small>'+x.date+' · '+meta+'</small><div class="line">'+(r?jump(r.id,'分配详情'):'<small>'+(free?'原单金额':'已分给其他项目')+'</small>')+(r||free&&rest?'<button class="soft pill" onclick="splitSource(get(\''+b.id+'\'),get(\''+x.id+'\'))">'+(r?'调整':'分配')+'</button>':'')+'</div></div>'
  }).join('');
  return rows?fold(label+'分配',rows):''
}
function projectEditor(t){
 const x=draft;
 if(t===7){
  let c=get(x.contract),max=allocationLimit(x);
  if(c.side==='采购')return purchaseOverview(x,c);
  return '<section class="card"><b>'+esc(c.name)+'</b><small>'+esc(get(c.org).name)+'</small><small>项目 · '+esc(get(x.project).name)+'</small>'+moneyPairs([...(max===c.amount?[['合同全额可分配',max]]:[['合同总额',c.amount],['此处可分配',max]])])+'<small>发票随合同自动关联。整份合同首次关联时带入全部收付款，部分分摊时请在保存后分配收付款。</small></section>'
 }
 if(t===8){let r=get(x.source),b=get(x.part);
  return '<section class="card"><b>'+esc(title(r))+'</b>'+moneyPairs([['原始金额',r.amount],['可分配',Math.min(unassigned(r),b.amount-used(b,r.t))+(x.id?x.amount:0)]])+'</section>'}
 if(t===9)return planEditor(x);
 if(t===3&&x.plan){
  const p=get(x.plan);
  return '<section class="card"><b>'+esc(p.date||p.when)+' · 预约 '+yuan(p.amount)+'</b><small>本次最多可'+cashVerb(get(x.contract))+' '+yuan(planBalance(p.id)+(x.id?x.amount:0))+'，部分到账可修改金额。</small></section>'
 }
 if(t===3&&!x.id)return '<section class="card">保存时同步创建一条已结清计划。已有预约请从计划中确认收付款。</section>';
 if(x.nextVendor)return '<section class="card">保存后直接绑定到「'+esc(get(x.nextVendor).name)+'」</section>';
 if(x.fromProject)return '<section class="card">'+chip(x.side+'合同',x.side==='销售'?'saleChip':'buyChip')+' '+esc(get(x.fromProject).name)+'<small>保存后填写本项目的分摊金额。</small></section>';
 return ''
}
function completeProjectSave(x){
 const done=x.t===9&&!!$('planDone')?.checked;
 const alarm=!done&&x.t===9&&x.date&&$('planAlarm').checked;
 const adds=[x],replaced=new Set([x.id]);
 if(x.t===4&&draft.nextVendor)adds.push(vendorLink(draft.nextVendor,x.id));
 if(draft.id&&x.t===3&&x.amount!==draft.amount){
  const matches=rel('source',8,x.id);
  if(matches.length===1&&matches[0].amount===draft.amount&&(draft.plan||get(matches[0].part).amount===get(draft.contract).amount)){
   adds.push({...matches[0],amount:x.amount});replaced.add(matches[0].id)
  }
 }
 const make=(b,s)=>({id:uid(),t:8,part:b.id,source:s.id,amount:s.amount,files:[]});
 if(x.t===7&&x.amount===get(x.contract).amount){
  for(const plan of parts(get(x.contract),9)){adds.push({...plan,part:x.id});replaced.add(plan.id)}
 }
 if(x.t===7&&!draft.id&&x.amount===get(x.contract).amount){
  for(let s of linked(x.contract,3))adds.push(make(x,s))
 }
 if(x.t===3&&x.plan&&x.amount>planBalance(x.plan)+(draft.id?draft.amount:0))throw Error('不能超过本期剩余金额');
 if(done){
  const b=get(x.part);
  if(!x.date||x.date>today())throw Error('实际收付款日期不能晚于今天');
  const payment={id:uid(),t:3,contract:planContract(b).id,plan:x.id,date:x.date,amount:x.amount,files:[]};
  adds.push(payment);
  if(b.t===7)adds.push(make(b,payment))
 }
 if(x.t===3&&!draft.id){
  if(!x.date||x.date>today())throw Error('请填写不晚于今天的实际收付款日期');
  let b;
  if(x.plan)b=get(get(x.plan).part);
  else{
   const choices=planScopes(get(x.contract)).filter(scope=>appointmentLimit(scope)>=x.amount);
   if(choices.length!==1)throw Error('请从合同计划中选择对应款项或新增已结清计划');
   b=choices[0];
   x.plan=uid();
   adds.push({t:9,id:x.plan,part:b.id,amount:x.amount,date:x.date,prior:legacyPaid(b),files:[]})
  }
  if(b.t===7)adds.push(make(b,x))
 }
 commit([...adds,...data.filter(a=>!replaced.has(a.id))]);
 const review=page.reviewVendor;
 const origin=draft.fromProject,wasNew=!draft.id,nextProject=draft.nextProject,nextVendor=draft.nextVendor;
 goBack(true);
 if(review&&x.t===1&&x.side==='采购'&&x.org===review.org&&page.id===review.project){
  purchasePicker(get(review.project),review.org);msg('方向已更正，请选择合同绑定');return
 }
 if(alarm)planReminder(x.id);
 if(nextProject&&projectRole(x))edit(6,'',{org:x.id});

 if(wasNew&&x.t===6)detail(x.id);
 if(wasNew&&x.t===1&&origin)edit(7,'',{project:origin,contract:x.id,amount:x.amount});
 msg(done?'计划已结清':x.t===3&&x.plan?'已更新计划收付款':nextVendor?'已新建并绑定供应商':adds.length>1?'已保存并分配 '+(adds.length-1)+' 笔原单':'已保存')
}
function contractInvoices(links){
 const ids=new Set(links.map(b=>b.contract));
 const invoices=list(5).filter(x=>ids.has(x.contract));
 if(!invoices.length)return '';
 return fold('合同发票 · '+invoices.length+' 张','<small>显示合同下的原票金额。</small>'+invoices.map(invoiceRow).join(''),'box dealGroup')
}
// Convert old invoice splits only when reading an existing ledger or backup.
// Keep the actual documents and any files/notes attached to the old splits.
function readLedger(rows){
 valid(rows,true);
 const map=new Map(rows.map(x=>[x.id,x]));
 const next=rows.filter(x=>{
  if(x.t!==8||map.get(x.source).t!==5)return true;
  const invoice=map.get(x.source);
  if(x.note||x.files.length){
   const project=map.get(map.get(x.part).project);
   invoice.files.push(...x.files);
   invoice.note=[invoice.note,'原分摊资料 · '+project.name+' '+yuan(x.amount)+(x.note?' · '+x.note:'')].filter(Boolean).join('\n')
  }
  return false
 });
 return next
}
