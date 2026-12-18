// Project contracts, source allocations, installments, expenses, optional suppliers.
const belongs=(p,t)=>list(t).filter(x=>x.project===p.id);
const parts=(b,t)=>list(t).filter(x=>x.part===b.id);
const useOf=(b,t)=>parts(b,8).filter(x=>get(x.source).t===t);
const used=(b,t)=>sum(useOf(b,t));
const available=c=>c.amount-sum(list(7).filter(b=>b.contract===c.id));
const unassigned=x=>x.amount-sum(list(8).filter(r=>r.source===x.id));
const projectOf=x=>get(x.project||get(x.part)?.project);
const projectRole=x=>x.role!=='供应商',vendorRole=x=>x.role!=='客户';
const moneyText=v=>(v/100).toFixed(2);
const groupLabel=c=>c.side==='销售'?'回款':'付款';
function projectCheck(a,map,fail,legacy){
 const uniques=new Set(),buckets=new Map();
 function unique(key){if(uniques.has(key))fail('已有关联，请在原记录中修改金额');uniques.add(key)}
 function cap(key,v,limit,msg){let n=(buckets.get(key)||0)+v;if(n>limit)fail(msg+'，最多还可分配 '+yuan(limit-(n-v)));buckets.set(key,n)}
 for(const x of a){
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
  if(x.t===9)cap('plan:'+x.part,x.amount,map.get(x.part).amount,'计划总额超过本项目份额');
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
function installments(b){
 let money=used(b,3);
 return parts(b,9).sort((x,y)=>x.date.localeCompare(y.date)||x.id.localeCompare(y.id)).map(x=>{
  const applied=Math.min(money,x.amount);money-=applied;return {x,d:x.date,remaining:x.amount-applied}
 })
}
function projectDates(){
 let ds=[];
 for(let b of list(7)){
  const c=get(b.contract),p=get(b.project);
  for(let r of installments(b))if(r.remaining)ds.push({x:b,planId:r.x.id,d:r.d,s:'待'+groupLabel(c)+' '+yuan(r.remaining),caption:p.name+' · '+title(get(c.org))+' · '+c.name+(r.x.name?' · '+r.x.name:'')})
 }
 return ds
}
function pendingSources(b){
 return used(b,3)<b.amount?linked(b.contract,3).filter(x=>unassigned(x)>0):[]
}
function chips(s){
 const tags=[[s.p.phase,s.p.phase==='已完结'?'done':'']];
 if(s.ar)tags.push([s.got?'回款未收齐':'客户未回款','warn']);
 if(s.ap)tags.push([s.sent?'供应商未付清':'供应商未付款','warn']);
 if(s.owing)tags.push(['杂费未付清','warn']);
 if(s.links.some(b=>pendingSources(b).length))tags.push(['有收付款待分配','warn']);
 if(s.income&&!s.ar&&!s.ap&&!s.owing)tags.push(['款项已结清','']);
 if(s.links.some(b=>installments(b).some(r=>r.remaining&&r.d<today())))tags.push(['已逾期','late']);
 return '<div class="tags">'+tags.map(([name,cl])=>'<em class="'+cl+'">'+esc(name)+'</em>').join('')+'</div>'
}

function fold(title,body,extra=''){
 return '<details class="fold '+extra+'"><summary>'+title+glyph('down')+'</summary><div class="inside">'+body+'</div></details>'
}
function phaseTags(s){
 const late=s.links.some(b=>installments(b).some(r=>r.remaining&&r.d<today()));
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
 $('rows').innerHTML=results.map(s=>projectRow(s.p,s)).join('')||'<div class="empty projectEmpty">'+icon(10)+'<h2>'+(list(6).length?'暂无匹配项目':'从一个客户开始')+'</h2><small>'+(list(6).length?'试试其他分类或关键词':'关联客户合同和采购合同，汇总项目收支')+'</small>'+(!list(6).length?'<button class="primary" onclick="edit(6)">＋ 新建项目</button>':'')+'</div>'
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
  let ds=projectDates().filter(e=>projectOf(e.x).id===id).sort((a,b)=>a.d.localeCompare(b.d));
  h+=fold('待结计划',ds.map(dueRow).join('')||'<small>暂无待结款项</small>','box')+removeButton('删除项目')
 }
 return h+'</div>'
}
function sectionTo(i){page.section=i;let y=scrollY;render();scrollTo(0,Math.min(y,document.querySelector('.subnav').offsetTop))}
function vendorLink(project,org){return {id:uid(),t:11,project,org,files:[]}}
function addVendor(){
 const p=get(page.id),bound=projectStats(p).vendors;
 const opts=list(4).filter(v=>vendorRole(v)&&!bound.has(v.id));
 panel('绑定新供应商','<div class="lookup"><input id="findVendor" placeholder="搜索供应商、联系人或电话"></div><div id="vendorList" class="panelBody choices"></div><div class="sheetFoot"><button id="newVendor">＋ 新建供应商并绑定</button></div>');
 function fill(){
  const q=$('findVendor').value.trim().toLowerCase();
  $('vendorList').innerHTML=opts.filter(v=>[v.name,...contactsOf(v).map(c=>[c.name,c.tag,c.phone].join(' '))].join(' ').toLowerCase().includes(q)).map(v=>'<button data-vendor="'+v.id+'"><span>'+esc(v.name)+'<small>'+esc(v.role)+'</small></span><span class="chip saleChip">绑定</span></button>').join('')||'<div class="empty">'+(q?'未找到匹配的供应商':'暂无可绑定的供应商')+'<small>已绑定的供应商不会重复显示</small></div>';
  $('vendorList').querySelectorAll('button').forEach(b=>b.onclick=()=>{
   try{commit([vendorLink(p.id,b.dataset.vendor),...data]);hidePanel(false);render();msg('已绑定供应商')}
   catch(e){hidePanel(false);msg(e.message)}
  })
 }
 $('findVendor').oninput=fill;fill();
 $('newVendor').onclick=()=>{hidePanel(false);edit(4,'',{role:'供应商',nextVendor:p.id})}
}
function vendorCard(s,org){
 const p=s.p,arr=s.buys.filter(b=>get(b.contract).org===org);
 const n=arr.reduce((v,b)=>v+used(b,3),0),binding=belongs(p,11).find(x=>x.org===org);
 let h='<div class="vendor" data-supplier="'+org+'"><div class="line">'+jump(org,get(org).name)+plus("attach(get(page.id),'采购','"+org+"')",'绑定合同')+'</div>';
 if(arr.length)h+=fold('结算明细',moneyPairs([['已付',n],['待付',sum(arr)-n]]))+arr.map(linkCard).join('');
 if(binding&&(binding.files.length||binding.note))h+=jump(binding.id,'供应商关联详情');
 if(!arr.length&&binding)h+='<div class="line emptySupplier"><small>未绑定采购合同</small><button class="unlinkVendor" onclick="unbindVendor(\''+binding.id+'\')">解绑供应商</button></div>';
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
function purchasePicker(p,org){
 if(!org||!projectStats(p).vendors.has(org))return msg('请先绑定供应商');
 const supplier=get(org),items=contracts('采购').filter(c=>c.org===org);
 const attached=new Set(belongs(p,7).map(b=>b.contract));
 panel('绑定采购合同','<div class="lookup"><small class="saleOwner">供应商　'+esc(supplier.name)+'</small><input id="findDeal" placeholder="搜索合同名称或编号"></div><div id="deals" class="panelBody choices"></div><div class="sheetFoot"><button id="newDeal">＋ 新建该供应商的采购合同</button></div>');
 function fill(){
  const q=$('findDeal').value.trim().toLowerCase();
  $('deals').innerHTML=items.filter(c=>[c.name,c.code].join(' ').toLowerCase().includes(q)).map(c=>{
   const left=available(c),reason=attached.has(c.id)?'本项目已绑定':!left?'已分配完':'';
   return '<button '+(reason?'disabled':'data-deal="'+c.id+'"')+'><span>'+esc(c.name)+'<small>合同总额 '+yuan(c.amount)+' · 已分配 '+yuan(c.amount-left)+'</small><small class="freeAmount">剩余可分配 '+yuan(left)+'</small></span>'+(reason?chip(reason):glyph('next'))+'</button>'
  }).join('')||'<div class="empty">'+(q?'没有匹配的合同':'该供应商还没有采购合同')+'</div>';
  $('deals').querySelectorAll('[data-deal]').forEach(el=>el.onclick=()=>{
   const c=get(el.dataset.deal);hidePanel(false);edit(7,'',{project:p.id,contract:c.id,amount:available(c)})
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
 $('f_amount').value=moneyText(allocationLimit(draft));previewAllocation()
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

function contractPlan(b){
 const c=get(b.contract),verb=groupLabel(c),plans=installments(b),unplanned=b.amount-sum(parts(b,9));
 let html='<div class="line entryTitle"><b>'+esc(get(b.project).name)+'</b>'+(unplanned?plus("edit(9,'',{part:'"+b.id+"',amount:"+unplanned+"})",'新增分期'):'')+'</div>';
 if(unplanned&&plans.length)html+='<small>未排期 '+yuan(unplanned)+'</small>';
 let done='',open='';
 for(let {x,d,remaining} of plans){
  const calendar=deadlines().findIndex(e=>e.planId===x.id);
  const when=x.name?esc(x.name):'分期'+verb;
  const label=remaining===0?'已结清':remaining<x.amount?'剩余':'待结';
  let line='<div class="plan"><button class="planrow" onclick="detail(\''+x.id+'\')"><span>'+when+'<small class="'+(remaining&&d<today()?'past':'')+'">约定结款日 '+d+(remaining?' · '+settlementDays(d):'')+'</small></span><span>'+label+' <b>'+yuan(remaining||x.amount)+'</b></span></button>'+(calendar>=0?'<button class="calAdd" aria-label="加入日历" onclick="cal('+calendar+')">'+glyph('date')+'</button>':'')+'</div>';
  if(remaining)open+=line;else done+=line
 }
 html+=open+(done?fold('已结清分期',done,'box'):'')+(!plans.length?'<small>暂未约定分期</small>':'');
 return html
}
function projectPayments(b){
 const c=get(b.contract),verb=groupLabel(c);
  const t=3,items=linked(c.id,t),rest=b.amount-used(b,t),canAdd=Math.min(rest,c.amount-sum(items)),label=verb+'流水';
  const add=canAdd?plus("addSource(3,'"+b.id+"')",'登记本项目'+verb):'';
  const rows=items.map(x=>{
   const r=parts(b,8).find(y=>y.source===x.id),free=unassigned(x);
   let meta=r?.amount===x.amount?'全额计入':r?'原单 '+yuan(x.amount):'未计入';
   if(free&&free!==x.amount)meta+=' · 可分配 '+yuan(free);
   return '<div class="source"><div class="line">'+jump(x.id,title(x))+'<b>'+yuan(r?.amount??x.amount)+'</b></div><small>'+x.date+' · '+meta+'</small><div class="line">'+(r?jump(r.id,'分配详情'):'<small>'+(free?'原单金额':'已分给其他项目')+'</small>')+(r||free&&rest?'<button class="soft pill" onclick="splitSource(get(\''+b.id+'\'),get(\''+x.id+'\'))">'+(r?'调整':'分配')+'</button>':'')+'</div></div>'
  }).join('');
  return rows||add?fold(label+'分配',rows+add):''
}
function addSource(t,id){
 const b=get(id);edit(t,'',{contract:b.contract,fromPart:b.id})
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
 if(t===9)return '<section class="card">'+esc(get(get(x.part).contract).name)+' · '+groupLabel(get(get(x.part).contract))+'计划<small>请填写本期应结金额，包含已支付的部分。</small></section>';
 if(t===3&&x.fromPart)return '<section class="card">本次金额将全部归入「'+esc(projectOf(get(x.fromPart)).name)+'」</section>';
 if(x.nextVendor)return '<section class="card">保存后直接绑定到「'+esc(get(x.nextVendor).name)+'」</section>';
 if(x.fromProject)return '<section class="card">'+chip(x.side+'合同',x.side==='销售'?'saleChip':'buyChip')+' '+esc(get(x.fromProject).name)+'<small>保存后填写本项目的分摊金额。</small></section>';
 return ''
}
function completeProjectSave(x){
 const adds=[x],replaced=new Set([x.id]);
 if(x.t===4&&draft.nextVendor)adds.push(vendorLink(draft.nextVendor,x.id));
 if(draft.id&&x.t===3&&x.amount!==draft.amount){
  const matches=list(8).filter(r=>r.source===x.id);
  if(matches.length===1&&matches[0].amount===draft.amount&&get(matches[0].part).amount===get(draft.contract).amount){
   adds.push({...matches[0],amount:x.amount});replaced.add(matches[0].id)
  }
 }
 const make=(b,s)=>({id:uid(),t:8,part:b.id,source:s.id,amount:s.amount,files:[]});
 if(x.t===7&&!draft.id&&x.amount===get(x.contract).amount){
  for(let s of linked(x.contract,3))adds.push(make(x,s))
 }
 if(x.t===3&&!draft.id){
  const b=draft.fromPart?get(draft.fromPart):list(7).find(r=>r.contract===x.contract&&r.amount===get(x.contract).amount);
  if(b)adds.push(make(b,x))
 }
 commit([...adds,...data.filter(a=>!replaced.has(a.id))]);
 const origin=draft.fromProject,wasNew=!draft.id,nextProject=draft.nextProject,nextVendor=draft.nextVendor;
 goBack(true);
 if(nextProject&&projectRole(x))edit(6,'',{org:x.id});

 if(wasNew&&x.t===6)detail(x.id);
 if(wasNew&&x.t===1&&origin)edit(7,'',{project:origin,contract:x.id,amount:x.amount});
 msg(nextVendor?'已新建并绑定供应商':adds.length>1?'已保存并分配 '+(adds.length-1)+' 笔原单':'已保存')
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
