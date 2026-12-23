'use strict';
const $=id=>document.getElementById(id), root=$('root'), esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const paths=['M3 10L12 3L21 10V21H15V14H9V21H3Z','M5 3H15L20 8V21H5ZM14 3V9H20M9 13H16M9 17H14','M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22','M4 8H21L16 3M20 16H3L8 21','M4 20V5H12V20M12 10H20V20M2 20H22M8 9V10M8 14V15M16 14V15','M5 3H19V22L15 19L12 22L9 19L5 22ZM9 8H15M9 13H15','M15 15L21 21M17 10A7 7 0 1 0 3 10A7 7 0 1 0 17 10','M16 4L8 12L16 20','M4 12H20M12 4V20','M4 4H20V9H4ZM5 9V21H19V9M10 13H14'];
paths[10]='M3 6H10L12 9H21V20H3ZM3 6V4H10L12 6H19V9';
const icon=i=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>';
const labels=['总览','合同','设备','收付款','单位','发票','项目'], kinds=['','合同','设备','收付款','往来单位','发票','项目','合同关联','单据分配','收付款预约','杂费','项目供应商'];
const fields={
 6:['name 项目名称 !','org 项目客户 org','code 项目编号','date 立项日期 date','phase 项目状态 进行中/已完结'],
 7:['project 所属项目 !','contract 关联合同 !','amount 本项目分摊金额 money!'],
 8:['part 合同关联 !','source 来源单据 !','amount 分给本项目的金额 money!'],
 9:['part 合同关联 !','date 预约日期 date','when 时间说明','amount 预约金额 money!','percent 预约比例','basis 计算基数 money','name 款项名称'],
 10:['project 所属项目 !','name 杂费名称 !','category 杂费类型 报销/运费/差旅/人工/服务费/其他','payee 收款人','amount 杂费总额 money!','settled 累计已付 money','paidOn 最近付款日 date','due 约定付款日 date','date 发生日期 date!'],
 11:['project 所属项目 !','org 供应商 org'],

 4:['name 单位名称 !','role 单位类型 客户/供应商/客户及供应商','person 联系人','tel 联系电话 tel','limit 信用额度 money'],
 1:['name 合同名称 !','code 合同编号','side 业务方向 销售/采购','org 往来单位 org','amount 合同金额 money!','date 签订日期 date'],
 2:['name 设备名称 !','sn 设备序列号 !','model 规格型号','buy 采购合同 buy','cost 单台进价 money','sell 销售合同 sell','price 单台售价 money','state 流转状态 在库/已交付/在途/已退回/维修中','date 状态日期 date'],
 3:['contract 关联合同 contract','amount 本次实收或实付 money!','date 实际发生日期 date!','name 收付款说明','ref 银行流水号'],
 5:['name 发票号码 !','contract 关联合同 contract','amount 发票金额 money!','date 开票日期 date!','device 关联设备 device','detail 发票内容']
};
for(let k in fields)fields[k]=fields[k].concat('note 备注 memo').map(x=>x.split(' '));
let data=[],stack=[],page={t:0},draft,files=[],timer;
// In-memory indexes belong to one successfully committed array. Do not mutate cached arrays.
let indexed,byId,groups;
function replaceLedger(next){
 data=next;
 indexed=byId=groups=planLedger=planBalances=null
}
function lookup(){
 if(indexed!==data){
  byId=new Map();groups=new Map();
  for(const row of data){
   byId.set(row.id,row);
   for(const key of ['t','project','contract','part','source','org']){
    if(!row[key])continue;
    const k=key==='t'?row.t:key+':'+row.t+':'+row[key];
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(row)
   }
  }
  indexed=data
 }
}
function rel(key,t,id){lookup();return (groups.get(key+':'+t+':'+id)||[]).slice()}
function list(t){lookup();return (groups.get(t)||[]).slice()}
function get(id){lookup();return byId.get(id)}
function noticeTime(time){return new Date(time).toLocaleString('zh-CN',{hour12:false})}
function storageError(){return Phone.errorMessage?.()||'保存失败，请检查手机空间'}
function backupInfo(){
 if(!Phone.backupStatus)return null;
 try{return JSON.parse(Phone.backupStatus())}catch(e){return {}}
}
function backupHint(){
 const info=backupInfo();
 const label=!info?'本机账本':!info.time?'还没有备份记录':info.current?'已备份最新内容':'有新改动未备份';
 const date=info?.time?'上次备份于 '+esc(noticeTime(info.time)):'';
 return '<div class="copySummary"><strong>'+label+'</strong><small>本机 '+data.length+' 条记录'+(date?' · '+date:'')+'</small></div>'
}
function refreshBackupStatus(){if($('backupState'))$('backupState').innerHTML=backupHint()}
function gettingStarted(){
 if(!data.length)return '<section class="card starter"><small>第一次使用</small><h2>先添加一家客户或供应商</h2><p>建好单位后，可以建项目、签合同，再登记发票和收付款。</p><button class="wide primary" onclick="edit(4)">＋ 添加第一家往来单位</button>'+(Phone.versions?'<button class="soft wide" onclick="go({backup:true})">已有账本？从备份或历史版本恢复</button>':'')+'</section>';
 if(!list(1).length&&!list(6).length)return '<section class="card starter"><b>下一步，记录第一笔业务</b><small>项目按客户归集收支。只有采购时，可以先建合同。</small><div class="line"><button class="soft wide" onclick="edit(6)">新建项目</button><button class="soft wide" onclick="edit(1)">新建合同</button></div></section>';
 return ''
}
function backupReminder(){
 if(!data.length)return '';
 const info=backupInfo();
 if(!info||info.current)return '';
 return '<button class="backupRemind" onclick="go({backup:true})">'+glyph('backup')+'<span>'+(info.time?'有改动尚未导出':'建议导出首份完整备份')+'</span>'+glyph('next')+'</button>'
}
function historyButton(){
 return Phone.versions?'<button class="wide soft" onclick="openHistory()">查看本机历史版本</button><small>保留最近 12 次保存前的账本，与当前账本共用附件。卸载、清除存储或丢失手机后无法通过本机历史找回。</small>':''
}
function openHistory(){
 let rows;
 try{rows=JSON.parse(Phone.versions())}catch(e){}
 if(!Array.isArray(rows))return msg('历史目录无法读取，请保留应用数据');
 panel('本机历史版本','<div class="panelBody choices"><small>历史版本与当前账本共用附件。先选择保存时间，确认后才会替换当前账本。</small>'+
 (rows.length?rows.map((r,i)=>'<button data-version="'+i+'"><span>'+esc(noticeTime(r.time))+'<small>'+r.count+' 条记录</small></span>'+glyph('next')+'</button>').join(''):'<p>暂无其他版本。下一次保存后可以在这里找回之前的记录。</p>')+'</div>');
 activePanel.layer.querySelectorAll('[data-version]').forEach(btn=>btn.onclick=()=>{
  const r=rows[btn.dataset.version];hidePanel(false);
  try{
   const raw=JSON.parse(Phone.inspect(r.id));
   if(!raw)throw Error(storageError());
   const a=readLedger(raw);
   confirmRecovery(a,'恢复本机历史版本？',()=>Phone.rollback(r.id),()=>{},noticeTime(r.time))
  }catch(e){msg('未恢复：'+e.message)}
 })
}
function recoveryScreen(){
 replaceLedger([]);page={recovery:true};stack=[];busy(false);
 root.innerHTML='<section class="card starter"><h2>账本暂时无法读取</h2><p>已暂停写入，避免用空账覆盖原记录。请勿卸载应用或清除存储。</p><button class="primary wide" onclick="loadLedger()">重新读取</button>'+historyButton()+'<button class="wide soft" onclick="pick(3)">从备份文件恢复</button></section>'
}
function loadLedger(){
 try{
  const raw=JSON.parse(Phone.load());
  if(!Array.isArray(raw))throw Error();
  replaceLedger(readLedger(raw));tab(0)
 }catch(e){recoveryScreen()}
}
function confirmRecovery(a,title,accept,cancel,when=''){
 const ids=new Set();
 for(const row of a)for(const file of row.files)ids.add(file.id);
 const summary=[6,1,5,4].map(t=>kinds[t]+' '+a.filter(x=>x.t===t).length).join(' · ');
 const empty=!a.length&&data.length;
 const note=(when?when+'\n':'')+a.length+' 条记录，'+ids.size+' 个附件\n'+summary+'\n'+
  (page.recovery?'恢复后会重新打开账本。':'将替换本机 '+data.length+' 条记录，不会合并。');
 const apply=()=>{
  if(!accept())throw Error(storageError());
  replaceLedger(a);for(let k in viewState)delete viewState[k];homeRange=periodOptions()[0];chartRange=null;
  tab(0);msg('已恢复 '+a.length+' 条记录、'+ids.size+' 个附件')
 };
 ask('restore',title,note,empty?'继续核对':'确认恢复',()=>{
  if(empty)ask('restore','这是一个空账本','继续会清空当前账本的所有记录。请先确认有另一份完整备份。','恢复为空账本',apply,cancel);
  else apply()
 },cancel)
}
const title=x=>x?.name|| (x?.t===3?(get(x.contract)?.side==='采购'?'付款':'收款')+' · '+get(x.contract)?.name:'未关联');
const today=()=>{let d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
// Reuse ICU formatters across rows, including repeated chart and list renders.
const currencyWhole=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const currencyCents=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const yuan=n=>'¥'+(n%100?currencyCents:currencyWhole).format(n/100),sum=(a,k='amount')=>a.reduce((v,r)=>v+(r[k]||0),0);
const linked=(id,t)=>rel('contract',t,id), paid=x=>sum(linked(x.id,3)),left=x=>x.amount-paid(x), contracts=s=>list(1).filter(x=>x.side===s),balance=s=>contracts(s).reduce((v,x)=>v+left(x),0);
const isMoney=k=>['amount','cost','price','limit','settled','basis'].includes(k),refs=['org','contract','buy','sell','device','project','part','source'];
function msg(s){clearTimeout(timer);$('toast').innerHTML=glyph(/已保存|已恢复|备份完成/.test(s)?'check':'info')+'<span>'+esc(s)+'</span>';$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,3200)}
function busy(v){$('mask').hidden=!v}
function go(p){
 const prev={...page,y:scrollY};
 if(get(page.id)?.t===1)prev.openGroups=Array.from(root.querySelectorAll('details[open]>summary'),el=>el.textContent);
 stack.push(prev);page=p;render()
}
function goBack(force=false){if(activePanel){hidePanel();return true}if(!$('mask').hidden)return true;if(!force&&page.form&&(formSnapshot()!==page.initial||page.smartText?.trim())){ask('leave','放弃本次编辑？','离开后，刚才填写但未保存的内容将丢失。','放弃编辑',()=>goBack(true));return true}if(!stack.length){if(page.t){tab(0);return true}return false;}if(page.importIds)for(const id of page.importIds)Phone.discard(id);page=stack.pop();render();scrollTo(0,page.y||0);return true}
function tab(t){page={t,...viewState[t]};stack=[];render()}
function detail(id){const x=get(id);go({id:x?.t===7?x.contract:id})}
function edit(t,id='',pre={}){
 if(t===6&&!list(4).some(projectRole)){msg('请先建立客户档案');return edit(4,'',{role:'客户',nextProject:true})}
 if(!id&&page.t===t&&page.filter){
  if(t===1&&!pre.side)pre.side=segmentNames[1][page.filter];
  if(t===4)pre.role=segmentNames[4][page.filter];
  if(t===5){let c=contracts(page.filter===1?'采购':'销售');if(c.length===1)pre.contract=c[0].id}
 }
 if(t===1&&!list(4).length){tab(4);return msg('请先添加客户或供应商')};if([3,5].includes(t)&&!list(1).length){tab(1);return msg('请先添加一份合同')};draft=get(id)||{t,date:today(),...pre};files=[...(draft.files||[])];go({form:t})}
function head(s,action='',back=true){return '<header><div class="line">'+(back?'<button onclick="goBack()">'+icon(7)+'</button>':'')+'<h1>'+esc(s)+'</h1></div>'+action+'</header>'}
function nav(t){return '<nav>'+[0,6,1,5,4].map(i=>'<button class="'+(i===t?'on':'')+'" onclick="tab('+i+')">'+icon(i===6?10:i)+labels[i]+'</button>').join('')+'</nav>'}
function deadlines(){return paymentDates().filter(e=>e.d)}
function settlementDays(date,now=today()){
 const days=(Date.parse(date)-Date.parse(now))/86400000;
 return days<0?'已逾期 '+(-days)+' 天':days>0?'还剩 '+days+' 天':'今天结款'
}
function settlementDate(c){
 if(!left(c))return '';
 const plans=[].concat(...[c,...linked(c.id,7)].map(b=>installments(b).filter(r=>r.remaining)));
 const dates=plans.map(r=>r.d).filter(Boolean);
 return dates.sort()[0]||''
}
function settlementLine(c){
 if(!left(c))return '';
 const date=settlementDate(c);
 if(!date)return '<div class="settleLine">'+([c,...linked(c.id,7)].some(b=>installments(b).some(r=>r.remaining))?'已约定时间，具体日期待定':'暂无'+groupLabel(c)+'计划')+'</div>';
 return '<div class="settleLine">最早未结 · 约定结款日 '+esc(date)+chip(settlementDays(date),date<=today()?'lateChip':'saleChip')+'</div>'
}
function dueRow({x,d,s,planId}){
 const c=x.t===7?get(x.contract):x.t===1?x:null,p=get(x.project),plan=get(planId);

 const tags=chip(p?.name,'projectChip')+chip(c?companyShort(c):x.category)+chip(c?.name||x.name)+chip(plan?.name)+chip(plan?.percent?plan.percent+'%':'')+attachmentChip(c||x);
 return '<button class="row dueEntry" onclick="detail(\''+(planId||x.id)+'\')"><span class="line"><span class="dueDate">'+(d?esc(d)+chip(settlementDays(d),d<=today()?'lateChip':'saleChip'):esc(plan?.when))+'</span><b>'+esc(s)+'</b></span><span class="dealTags">'+tags+'</span></button>'
}
let homeRange={label:'全部时间',from:'',to:''};
function periodOptions(){
 const [y,m]=today().split('-').map(Number);
 function month(label,year,n){
  const prefix=year+'-'+String(n).padStart(2,'0')+'-';
  return {label,from:prefix+'01',to:prefix+new Date(year,n,0).getDate()}
 }
 return [{label:'全部时间',from:'',to:''},month('本月',y,m),month('上月',m===1?y-1:y,m===1?12:m-1),{label:'今年',from:y+'-01-01',to:y+'-12-31'},{label:'去年',from:(y-1)+'-01-01',to:(y-1)+'-12-31'}]
}
function rangeSheet(draft={...homeRange}){
 const opts=periodOptions();
 panel('按项目立项日期筛选','<div class="panelBody"><div class="periods">'+opts.concat({label:'自定义'}).map((r,i)=>'<button class="'+(draft.label===r.label?'chosen':'')+'" data-period="'+i+'">'+r.label+'</button>').join('')+'</div><div class="rangeFields">'+['from','to'].map((key,i)=>'<button id="range'+key+'"><small>'+(i?'结束日期':'开始日期')+'</small>'+ (draft[key]||'不限')+glyph('date')+'</button>').join('')+'</div><small id="rangeHint">起止日均包含在内。指定日期只统计所选项目的金额，全部时间包含未分配的合同金额。</small><button class="primary wide" id="applyRange">应用筛选</button></div>');
 document.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{
  const preset=opts[b.dataset.period];
  hidePanel(false);rangeSheet(preset||{...draft,label:'自定义'})
 });
 for(const key of ['from','to'])$('range'+key).onclick=()=>{
  hidePanel(false);
  calendar({value:draft[key]||draft.from,onchange(){draft[key]=this.value;draft.label='自定义';setTimeout(()=>rangeSheet(draft),0)}},key==='from'?'开始日期':'结束日期');
  activePanel.cancel=()=>rangeSheet(draft)
 };
 $('applyRange').onclick=()=>{
  if(draft.from&&draft.to&&draft.from>draft.to){$('rangeHint').textContent='结束日期不能早于开始日期';$('rangeHint').style.color='#bd431c';return}
  const chosen=draft.from||draft.to?draft:opts[0];hidePanel(false);
  if(page.flow){chartRange=chosen;page.batch=0;flowReset()}else{homeRange=chosen;chartRange=null;render()}
 }
}
function inProjectRange(p,{from,to}){
 return !from&&!to||!!(p.date&&(!from||p.date>=from)&&(!to||p.date<=to))
}
function homeStats(range,selection=null){
 const {from,to}=range,all=!selection&&!from&&!to;
 const projects=list(6).filter(p=>(!selection||selection.has(p.id))&&inProjectRange(p,range));
 const ids=new Set(projects.map(p=>p.id)),stats=all?[]:projects.map(projectStats);
 const income=all?sum(contracts('销售')):sum(stats,'income');
 const out=all?sum(contracts('采购'))+sum(list(10)):sum(stats,'cost')+sum(stats,'extra');
 const ar=all?balance('销售'):sum(stats,'ar');
 const ap=all?balance('采购')+sum(list(10))-sum(list(10),'settled'):sum(stats,'ap')+sum(stats,'owing');
 const dates=paymentDates(all?null:ids),now=today();
 return {income,out,profit:income-out,ar,ap,due:dates.filter(r=>r.d&&r.d<=now),future:dates.filter(r=>r.d>now),undated:dates.filter(r=>!r.d),empty:!all&&!projects.length}
}
function paymentDates(ids=null){
 const dates=projectDates().filter(r=>!ids||ids.has(r.x.project));
 if(!ids)for(const c of list(1))if(parts(c,9).length)dates.push(...planDates(c));
 return dates.sort((a,b)=>(a.d||'9999-12-31').localeCompare(b.d||'9999-12-31'))
}
// Closed groups retain counts only. Recompute on expansion so no DOM callback
// captures a previous ledger after navigating away or restoring a backup.
function toggleReminders(group){
 if(!group.isConnected)return;
 if(!group.open){
  while(group.lastElementChild!==group.firstElementChild)group.lastElementChild.remove();
 }else if(group.childElementCount===1)appendReminders(group)
}
function appendReminders(group){
 const items=homeStats(homeRange)[group.dataset.period],start=group.querySelectorAll('.dueEntry').length;
 group.querySelector('.moreReminders')?.remove();
 const batch=items.slice(start,start+60);
 group.insertAdjacentHTML('beforeend',batch.map(dueRow).join('')||'<small>暂无待办</small>');
 if(start+batch.length<items.length)group.insertAdjacentHTML('beforeend','<button class="wide soft moreReminders" onclick="appendReminders(this.parentElement)">显示更多提醒</button>')
}
function home(){
 const h=homeStats(homeRange),{from,to,label}=homeRange;
 const period=label==='自定义'?(from||'不限')+' 至 '+(to||'不限'):label;
 const figure=(name,n,tag='b')=>'<div><small>'+name+'</small><'+tag+' style="font-size:min('+(tag==='b'?26:31)+'px,'+((tag==='b'?60:128)/yuan(n).length)+'vw)">'+yuan(n)+'</'+tag+'></div>';
 const group=(name,key)=>'<details class="dueGroup" data-period="'+key+'" ontoggle="toggleReminders(this)"><summary>'+name+'<span>'+h[key].length+' 笔</span>'+glyph('down')+'</summary></details>';
 return '<header><div><div class="tag">SONGMO　/　单机版</div><h1>松墨账簿</h1></div><div class="line"><button aria-label="搜索" onclick="go({search:true})">'+icon(6)+'</button><button aria-label="设置" onclick="go({settings:true})">'+settingsIcon+'</button></div></header>'
 +gettingStarted()+'<button class="homeTime" onclick="rangeSheet()">'+glyph('date')+'立项日期<b>'+period+'</b>'+glyph('down')+'</button>'
 +'<section class="hero earnings ledgerHero"><div class="ledgerPair">'+figure('总收入',h.income)+figure('总支出',h.out)+'</div>'+figure('净利润',h.profit,'strong')
 +'<div class="smallAmounts"><span>待回 <b>'+yuan(h.ar)+'</b></span><span>待付 <b>'+yuan(h.ap)+'</b></span></div></section>'
 +'<button class="agentEntry" onclick="go({agent:true})">'+glyph('extra')+'<span>松墨助手<small>查回款、核发票、算项目毛利</small></span>'+glyph('next')+'</button>'
 +backupReminder()
 +(h.empty?'<small class="noProjects">这段时间没有立项，点上方日期可调整范围</small>':'')
 +'<h2>业务台账</h2><div class="grid business">'+[6,4,1,5].map(i=>'<button class="tile" onclick="tab('+i+')">'+icon(i===6?10:i)+(i===4?'往来单位':kinds[i])+'</button>').join('')+'</div>'
 +'<h2>收付款提醒</h2><section class="dueBox">'+group('今天及逾期未结','due')+group('接下来','future')+(h.undated.length?group('待定日期','undated'):'')+'</section>'
 +flowEntry()
 +'<button class="wide" onclick="go({backup:true})">备份与恢复</button>'+nav(0)
}
function chip(text,style=''){
 return text?'<span class="chip '+style+'">'+esc(text)+'</span>':''
}
const companyShort=x=>Array.from(title(get(x.org)).trim().replace(/^演示\s*·\s*(?=.)/,'')).slice(0,4).join('');
const attachmentChip=x=>x.files.length?'<span class="chip fileChip" aria-label="有附件">附</span>':'<span class="chip missingFile" aria-label="无附件">附</span>';
function dealLine(id,name,tags,value,note='',style=''){
 return '<button class="row dealLine'+(note?'':' fullTags')+'" onclick="detail(\''+id+'\')"><span class="dealName">'+esc(name)+'</span><span class="dealTags">'+tags+'</span><span class="dealValue"><b>'+esc(value)+'</b>'+(note?'<span class="dealNote '+style+'">'+esc(note)+'</span>':'')+'</span></button>'
}
function contractBalance(c){
 const n=left(c);
 return n?(c.side==='销售'?'待回款 ':'待付款 ')+yuan(n):'已结清'
}
function contractRow(c){
 const sale=c.side==='销售';
 let tags=chip(c.side,sale?'saleChip':'buyChip')+chip(companyShort(c))+attachmentChip(c)+chip(c.date||'未填签订日');
 if(page.sort==='due'){const date=settlementDate(c);if(date)tags+=chip('约定结款日 '+date)}
 return dealLine(c.id,c.name,tags,yuan(c.amount),contractBalance(c),left(c)?'':'clearNote')
}
function contractHero(c){
 const sale=c.side==='销售',bill=sum(linked(c.id,5));
 const name='<div class="dealHeading">'+chip(sale?'销':'采',sale?'saleChip':'buyChip')+esc(c.name)+'</div>';
 const amounts=[[sale?'已收客户款':'已付供应商款',paid(c)],[sale?'已向客户开票':'已收供应商发票',bill]];
 const invoiceBalance=bill===c.amount?(sale?'已全部开票':'已全部收票'):(sale?'待开票 ':'待收票 ')+yuan(c.amount-bill);
 const balances='<div class="rate contractBalances"><span>'+contractBalance(c)+'</span><span>'+invoiceBalance+'</span></div>';
 return focusCard(name,c.amount,amounts,sale?'客户回款与开票明细':'供应商付款与收票明细',balances,settlementLine(c))
}
function contractProjects(c,links){
 const rows=links.map(b=>{
  const p=get(b.project),income=projectStats(p).income;
  const percent=b.amount*100/c.amount;
  const share=b.amount===c.amount?'全额':percent<.005?'<0.01%':percent>=99.995?'>99.99%':Number(percent.toFixed(2))+'%';
  const tags=chip(companyShort(p))+chip(p.phase)+chip(p.date);
  let html='<div class="linkedOrg">'+dealLine(p.id,p.name,tags,income?yuan(income):'未关联销售','本合同分摊 '+yuan(b.amount)+' · '+share);
  html+='<div class="linkActions"><button class="soft pill" onclick="edit(7,\''+b.id+'\')">调整金额</button><button class="detach" onclick="detachProject(\''+b.id+'\')">解绑合同</button></div>';
  if(b.note||b.files.length)html+='<small>'+esc(b.note)+'</small>'+fileRows(b.files,false,b.id);
  return html+projectPayments(b)+'</div>'
 }).join('');
 const associated=links.length?fold('关联项目 · '+links.length,'<div class="dealLegend">项目销售总额<span>下方为分摊金额及占本合同的比例</span></div>'+rows,'box dealGroup'):'';
 return associated
}
function detachProject(id){
 const b=get(id),p=get(b.project),c=get(b.contract);
 const bound=new Set(linked(c.id,3).map(r=>r.plan).filter(Boolean));
 const keep=parts(b,9).filter(r=>bound.has(r.id));
 const plans=parts(b,9).filter(r=>!bound.has(r.id)),payments=parts(b,8),records=[b,...plans,...payments];
 const ids=new Set(records.map(x=>x.id)),effects=[];
 if(plans.length)effects.push(plans.length+' 期结款计划');
 if(payments.length)effects.push(payments.length+' 笔收付款分配');
 if(records.some(x=>x.note||x.files.length))effects.push('这些关联上的备注及附件');
 const body='从「'+p.name+'」解绑「'+c.name+'」，释放 '+yuan(b.amount)+'。'+
  (effects.length?'同时移除'+effects.join('、')+'。':'')+
  (keep.length?'已有确认流水的计划保留在合同下。':'')+'原合同、发票、收付款流水和其他项目不变。'+(c.side==='采购'?'供应商仍保留。':'');
 ask('trash','解绑合同？',body,'确认解绑',()=>{
  const next=data.filter(x=>!ids.has(x.id)).map(x=>keep.includes(x)?{...x,part:c.id}:x);
  // Older projects can derive the supplier solely from a purchase contract.
  if(c.side==='采购'&&!belongs(p,11).some(v=>v.org===c.org))next.push(vendorLink(p.id,c.org));
  commit(next);
  stack=stack.filter(p=>!ids.has(p.id));
  const y=scrollY;render();scrollTo(0,y);msg('合同已解绑，已释放 '+yuan(b.amount))
 })
}
function contractDocuments(c){
 const sale=c.side==='销售';
 return [5,3].map(t=>{
  const docs=linked(c.id,t),invoice=t===5;
  if(!docs.length)return '';
  const kind=invoice?(sale?'销项发票':'进项发票'):(sale?'客户回款':'供应商付款');
  const rows=docs.map(d=>{
   const name=invoice?d.name:d.name||d.ref||kind;
   const tags=(invoice?invoiceDay(d):chip('实际'+(sale?'收款':'付款')+' '+d.date,sale?'saleChip':'buyChip'))+attachmentChip(d)+chip(!invoice&&d.name&&d.ref?'流水号 '+d.ref:'');
   return dealLine(d.id,name,tags,yuan(d.amount))
  }).join('');
  return fold('关联'+kind+' · '+docs.length,rows,'box dealGroup')
 }).join('')
}
function invoiceDay(x){return chip('开票日 '+x.date,'invoiceDay')}
function invoiceRow(x){
 const c=get(x.contract),sale=c.side==='销售';
 const tags=chip(sale?'销项':'进项',sale?'saleChip':'buyChip')+chip(companyShort(c))+invoiceDay(x)+attachmentChip(x)+chip(c.name);
 return dealLine(x.id,x.name,tags,yuan(x.amount))
}
function contactsOf(x){
 return x.contacts??(x.person||x.tel?[{name:x.person||'',phone:x.tel||'',tag:''}]:[])
}
function contactSheet(index=-1,values){
 const org=get(page.id),people=contactsOf(org),adding=index===-1;
 const original=adding?{name:'',phone:'',tag:''}:people[index],c=values||original;
 function storeContact(person){
  const contacts=people.slice();
  if(adding)contacts.push(person);
  else if(person)contacts[index]=person;
  else contacts.splice(index,1);
  const updated={...org,contacts};
  delete updated.person;delete updated.tel;
  commit([updated,...data.filter(x=>x.id!==org.id)]);
  hidePanel(false);
  const y=scrollY;render();scrollTo(0,y);
  msg(person?(adding?'已添加联系人':'联系人已更新'):'已移除联系人')
 }
 function close(){
  const current=read();
  if(Object.keys(original).some(k=>current[k]!==original[k].trim()))
   ask('leave','放弃本次编辑？','尚未保存的联系人信息将丢失。','放弃编辑',()=>{},()=>contactSheet(index,current))
 }
 panel(adding?'添加联系人':'编辑联系人',
  '<div class="panelBody contactEdit"><div class="contactFields"><label>姓名<input class="contactName" maxlength="300" placeholder="联系人姓名" value="'+esc(c.name)+'"></label>'+
  '<label>标签<input class="contactTag" maxlength="300" placeholder="如 财务、采购" value="'+esc(c.tag)+'"></label></div>'+
  '<label>手机号<input type="tel" class="contactPhone" maxlength="300" placeholder="手机号或座机" value="'+esc(c.phone)+'"></label><small id="contactError" role="alert"></small></div>'+
  '<div class="sheetFoot line">'+(adding?'<button onclick="hidePanel()">取消</button>':'<button id="removeContact">移除联系人</button>')+'<button id="saveContact">保存联系人</button></div>','sheet',close);
 const box=activePanel.layer;
 const read=()=>({name:box.querySelector('.contactName').value.trim(),phone:box.querySelector('.contactPhone').value.trim(),tag:box.querySelector('.contactTag').value.trim()});
 $('saveContact').onclick=()=>{
  const value=read();
  if(!value.name&&!value.phone)return $('contactError').textContent='请至少填写姓名或手机号';
  if(!adding&&Object.keys(value).every(k=>value[k]===original[k].trim()))return hidePanel(false);
  try{storeContact(value)}catch(e){$('contactError').textContent=e.message}
 };
 if(!adding)$('removeContact').onclick=()=>{
  const current=read();hidePanel(false);
  ask('trash','移除联系人？','从本单位移除「'+(original.name||original.phone||original.tag)+'」，其他联系人不受影响。','确认移除',()=>storeContact(null),()=>contactSheet(index,current))
 }
}
function companyDetail(x){
 const people=contactsOf(x),{ar=0,ap=0}=summary().stat.get(x.id)||{};
 const persons=people.map((c,i)=>'<button class="contactInfo" aria-label="编辑联系人 '+esc(c.name||c.phone)+'" onclick="contactSheet('+i+')"><span class="initial">'+esc(Array.from(c.name)[0]||'人')+'</span><div><div class="contactWho"><b>'+esc(c.name||'未填姓名')+'</b>'+chip(c.tag,'saleChip')+'</div><span class="contactNumber">'+esc(c.phone||'未填写手机号')+'</span></div><span class="personEdit">编辑</span></button>').join('');
 const projects=new Set(list(11).filter(r=>r.org===x.id).map(r=>r.project));
 for(const b of list(7))if(get(b.contract).org===x.id)projects.add(b.project);
 const rows=list(6).filter(p=>p.org===x.id||projects.has(p.id)).map(p=>'<button class="row companyRow orgProject" onclick="detail(\''+p.id+'\')"><span class="line"><span>'+esc(p.name)+'</span>'+glyph('next')+'</span><span class="dealTags">'+chip(p.phase,'saleChip')+chip(p.date)+'</span></button>').join('');
 return pageHead(x,'往来单位详情')+'<section class="card orgCard"><div class="contactWho"><b>'+esc(x.name)+'</b>'+chip(x.role,'saleChip')+'</div>'+
 '<div class="line personHead"><b>联系人</b><button id="addContact" class="soft" aria-label="添加联系人" onclick="contactSheet()">'+icon(8)+' 添加</button></div>'+
 (persons||'<small class="noPeople">暂无联系人</small>')+
 (x.note?'<p>'+esc(x.note)+'</p>':'')+
 '<div class="orgBalance">'+(projectRole(x)||ar?chip('待回 '+yuan(ar)):'')+(vendorRole(x)||ap?chip('待付 '+yuan(ap)):'')+(x.limit!=null?chip('信用额度 '+yuan(x.limit))+chip('剩余 '+yuan(x.limit-ar)):'')+'</div></section>'+
 (x.files.length?'<h2>附件</h2><section class="card">'+fileRows(x.files,false)+'</section>':'')+
 '<h2>关联项目</h2>'+(rows||'<div class="empty">暂无关联项目</div>')+removeButton('删除往来单位')
}
function companyRow(x,st){
 const roles=(x.role.includes('客户')?chip('客户','saleChip'):'')+(x.role.includes('供应商')?chip('供应商','buyChip'):'');
 const people=contactsOf(x),first=people[0];
 const tags=roles+chip(first?.name||first?.phone)+chip(people.length>1?people.length+' 位联系人':'')+chip(st?.ar?'待回款':'','saleChip')+chip(st?.ap?'待付款':'','buyChip')+attachmentChip(x);
 return '<button class="row companyRow" onclick="detail(\''+x.id+'\')"><span class="line"><span>'+esc(x.name)+'</span>'+glyph('next')+'</span><span class="dealTags">'+tags+'</span></button>'
}
const expenseOnly=k=>['settled','paidOn','due'].includes(k);
function expenseState(x){
 const remaining=(x.amount||0)-(x.settled||0);
 return {done:!!x.amount&&!remaining,remaining:remaining?moneyText(remaining):''}
}
function expenseControls(state){
 return '<div class="expenseControls"><label>付款状态</label><div class="feeToggle">'+[false,true].map(done=>'<button type="button" aria-pressed="'+(state.done===done)+'" onclick="setExpenseStatus('+done+')">'+(done?'已付清':'未付清')+'</button>').join('')+'</div>'+
 '<label class="feeLeft"'+(state.done?' hidden':'')+'>剩余待付金额<input id="feeRemaining" inputmode="decimal" placeholder="留空表示全额待付" value="'+esc(state.remaining)+'"></label></div>'
}
function setExpenseStatus(done){
 document.querySelectorAll('.feeToggle button').forEach((b,i)=>b.setAttribute('aria-pressed',String(done===(i===1))));
 document.querySelector('.feeLeft').hidden=done
}
function readExpense(box){
 const input=box.querySelector('#feeRemaining');
 return {done:box.querySelector('.feeLeft').hidden,remaining:input.value.trim()}
}
function expensePaid(amount,state){
 if(!amount)throw Error('请填写杂费总额');
 if(state.done)return amount;
 const left=state.remaining?money(state.remaining):amount;
 if(left>amount)throw Error('剩余待付金额不能超过杂费总额');
 return amount-left
}
function expenseKey(amount,state){
 if(state.done)return 'paid';
 try{return 'open:'+expensePaid(amount,state)}catch(e){return 'input:'+state.remaining}
}
function expenseRow(x){
 const left=x.amount-(x.settled||0);
 return '<div class="row feeRow"><button class="feeMain" onclick="detail(\''+x.id+'\')"><span>'+esc(x.name)+'</span><span class="dealTags">'+chip(x.category)+'<b>'+yuan(x.amount)+'</b></span></button>'+
 '<button class="feeQuick '+(left?'unpaid':'')+'" onclick="quickExpense(\''+x.id+'\')"><span>'+(left?'未付清':'已付清')+glyph('down')+'</span>'+(left?'<b>剩余 '+yuan(left)+'</b>':'')+'</button></div>'
}
function quickExpense(id,state){
 const x=get(id),original=expenseState(x);
 panel('修改付款状态','<div class="panelBody feeSheet"><div class="line"><b>'+esc(x.name)+'</b><b>'+yuan(x.amount)+'</b></div>'+expenseControls(state||original)+'<small id="feeError" role="alert"></small></div><div class="sheetFoot line"><button onclick="hidePanel()">取消</button><button id="saveFee">保存</button></div>','sheet',()=>{
  const draftState=readExpense(box);
  if(expenseKey(x.amount,draftState)!==expenseKey(x.amount,original))
   ask('leave','放弃本次编辑？','尚未保存的付款状态和金额将丢失。','放弃编辑',()=>{},()=>quickExpense(id,draftState))
 });
 const box=activePanel.layer;bindAmounts(box);
 $('saveFee').onclick=()=>{
  try{
   const settled=expensePaid(x.amount,readExpense(box));
   if(settled===(x.settled||0))return hidePanel(false);
   commit(data.map(r=>r.id===id?{...r,settled}:r));
   hidePanel(false);const y=scrollY;render();scrollTo(0,y);msg('付款状态已更新')
  }catch(e){$('feeError').textContent=e.message}
 }
}
function row(x,st){
 if(x.t===5)return invoiceRow(x);
 if(x.t===4)return companyRow(x,st);
 if(x.t===1)return contractRow(x);
 if(x.t===6)return projectRow(x);
 if(x.t===10)return expenseRow(x);
 const c=get(x.contract),sub=['',x.side+' · '+title(get(x.org)),x.sn+' · '+x.state,(c?.side==='销售'?'实收':'实付')+' · '+title(c),x.role+' · '+(x.person||''),(c?.side==='采购'?'进项':'销项')+' · '+title(c)+' · '+title(orgOf(x))][x.t];
 return '<button class="row" onclick="detail(\''+x.id+'\')"><div class="line"><div>'+esc(title(x))+'</div>'+(x.amount!=null?'<b class="money">'+yuan(x.amount)+'</b>':'›')+'</div><small>'+esc(sub)+(x.date?' · '+x.date:'')+(x.files.length?' · 含附件':'')+'</small></button>'
}
const segmentNames={6:['全部','进行中','待收','待付','已完结'],1:['全部','采购','销售'],4:['全部','供应商','客户'],5:['全部','进项发票','销项发票']};
const sortNames={income:"销售额最高",profit:"毛利最高",recent:'最近编辑',old:'最早编辑',az:'名称升序',za:'名称降序',high:'金额从高到低',low:'金额从低到高',newdate:'日期从新到旧',olddate:'日期从旧到新',due:'约定结款日最近',remaining:'未结金额最高',ar:'待收金额最高',ap:'待付金额最高',count:'合同数量最多',limit:'信用额度最高',no:'发票号码升序',company:'单位名称升序'};
const sortKeys={1:['newdate','olddate','high','low','remaining','due','company','az','za'],4:['az','za','ar','ap','count','limit'],5:['newdate','olddate','high','low','company','no']};
const viewState={};
function segment(t,i){
 page.filter=i;viewState[t]={filter:i,sort:page.sort};
 $('segments').style.setProperty('--pos',i);
 Array.from($('segments').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
 results()
}
function direction(x){return (x.t===1?x:get(x.contract))?.side}
function orgOf(x){return get(x.org||get(x.contract)?.org)}
function summary(){
 const stat=new Map(),total=new Map();
 for(let x of list(3))total.set(x.contract,(total.get(x.contract)||0)+x.amount);
 for(let x of list(1)){
  let v=stat.get(x.org)||{count:0,ar:0,ap:0};v.count++;
  v[x.side==='采购'?'ap':'ar']+=x.amount-(total.get(x.id)||0);stat.set(x.org,v)
 }
 return {stat,total}
}
function visibleRows(items,draw){
 const key=JSON.stringify([page.t,page.filter,page.sort,$('q').value]);
 if(page.resultKey!==key){page.resultKey=key;page.limit=60}
 const n=page.limit;
 return items.slice(0,n).map(draw).join('')+(items.length>n?'<button class="wide soft" id="moreRows" onclick="page.limit+=60;results()">显示更多 · 已显示 '+n+' / '+items.length+'</button>':'')
}
function results(){
 if(page.t===6)return projectResults();
 let q=$('q').value.toLowerCase().trim().split(/\s+/),t=page.t,i=page.filter||0,key=page.sort||'recent';
 let hits=data.filter(x=>{
  if([2,7,8,9,11].includes(x.t)||t&&x.t!==t)return false;
  if(i&&!(t===4?x.role.includes(i===1?'供应商':'客户'):direction(x)===(i===1?'采购':'销售')))return false;
  if(!q[0])return true;
  let s=[x.t===4?contactsOf(x).map(c=>[c.name,c.tag,c.phone,c.phone.replace(/[^0-9]/g,'')].join(' ')).join(' '):'',x.t===5?linked(x.contract,7).map(b=>get(b.project).name).join(' '):'',x.t===6?projectWords(x):'',kinds[x.t],title(x),direction(x),x.t===5?(direction(x)==='采购'?'进项':'销项'):'',orgOf(x)?.name,...fields[x.t].filter(([k])=>k!=='device'&&!(x.t===10&&expenseOnly(k))).map(([k])=>isMoney(k)?(x[k]==null?'':x[k]/100):refs.includes(k)?get(x[k])?.name:x[k]),get(x.contract)?.code,...x.files.map(f=>f.name)].join(' ').toLowerCase();
  return q.every(v=>s.includes(v))
 });
 const dueDates=key==='due'?new Map(hits.map(c=>[c.id,settlementDate(c)||'9999-99-99'])):null;
 const {stat,total}=summary(),cmp=new Intl.Collator('zh-CN',{numeric:true}).compare;
 const value=x=>key==='remaining'?x.amount-(total.get(x.id)||0):key==='limit'?x.limit:stat.get(x.id)?.[key];
 if(key==='old')hits.reverse();
 else if(key!=='recent')hits.sort((a,b)=>{
  if(key==='az'||key==='no')return cmp(title(a),title(b));
  if(key==='za')return cmp(title(b),title(a));
  if(key==='company')return cmp(orgOf(a)?.name||'',orgOf(b)?.name||'');
  if(key==='high'||key==='low')return (a.amount-b.amount)*(key==='high'?-1:1);
  if(key==='newdate')return (b.date||'').localeCompare(a.date||'');
  if(key==='due')return dueDates.get(a.id).localeCompare(dueDates.get(b.id));
  if(key==='olddate'){let k='date';return (a[k]||'9999-99-99').localeCompare(b[k]||'9999-99-99')}
  return (value(b)||0)-(value(a)||0)
 });
 $('totals').textContent=hits.length+' 条'+(hits.length>1&&[1,5].includes(t)?'  ·  合计 '+yuan(sum(hits)):'');
 $('rows').innerHTML=visibleRows(hits,x=>row(x,stat.get(x.id)))||'<div class="empty">'+(q[0]?'没有匹配的记录':'此分类暂无记录')+'<small>'+(q[0]?'请更换关键词或筛选条件':'点击右上角新增')+'</small></div>'
}
function listing(t){
 const names=segmentNames[t],i=page.filter||0,key=page.sort||'recent';
 return head(t?kinds[t]:'全局搜索',t?'<button class="primary" onclick="edit('+t+')">'+icon(8)+' 新增</button>':'',!t)+
 '<div class="searchbox">'+icon(6)+'<input id="q" type="search" placeholder="'+({6:'搜索项目、单位、合同或发票',1:'合同名称、编号、往来单位',4:'单位、联系人、标签、手机号',5:'发票号、合同、项目、往来单位'}[t]||'名称、编号、备注或附件名')+'" oninput="page.q=this.value;results()" value="'+esc(page.q)+'"><button id="clearQuery" type="button" aria-label="清空搜索">'+glyph('close')+'</button></div>'+
 (t===6?'<div id="segments" class="projectFilters" style="display:flex;background:none;margin:10px 0 0;padding:0">'+names.map((v,j)=>'<button style="flex:auto" aria-pressed="'+(j===i)+'" onclick="segment(6,'+j+')">'+v+'</button>').join('')+'</div>':names?'<div id="segments" style="--pos:'+i+'">'+names.map((s,j)=>'<button aria-pressed="'+(j===i)+'" onclick="segment('+t+','+j+')">'+s+'</button>').join('')+'</div>':'')+
 '<div class="line toolbar"><small id="totals"></small>'+(names?'<button class="sorter" id="sort" aria-haspopup="dialog" onclick="showSort()">'+glyph('sort')+'<span id="sortLabel">'+sortNames[key]+'</span>'+glyph('down')+'</button>':'')+'</div><div id="rows"></div>'+nav(t)
}
function changeSort(k){page.sort=k;viewState[page.t]={filter:page.filter,sort:k};$('sortLabel').textContent=sortNames[k];results()}
function wireSwipe(){
 let el=$('segments');if(!el)return;
 let x=0,y=0;
 el.ontouchstart=e=>{x=e.touches[0].clientX;y=e.touches[0].clientY};
 el.ontouchend=e=>{let dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-y)){e.preventDefault();segment(page.t,Math.max(0,Math.min(segmentNames[page.t].length-1,(page.filter||0)+Math.sign(dx))))}}
}
function pair(k,v){return '<div class="pair"><span>'+k+'</span><b>'+v+'</b></div>'}
function related(x){
 let ids=new Set([x.id]);if(x.t===4)list(1).filter(a=>a.org===x.id).forEach(a=>ids.add(a.id));
 if(x.t===2){if(x.buy)ids.add(x.buy);if(x.sell)ids.add(x.sell)}
 return data.filter(a=>a.id!==x.id&&(ids.has(a.id)||refs.some(k=>ids.has(a[k])&&(x.t!==2||a.t!==2))||refs.some(k=>x[k]===a.id)))
}
function fileRows(fs,editMode,owner=''){return fs.map((f,i)=>'<div class="line"><button type="button" class="link wide" onclick="openFile('+i+',\''+owner+'\')">↗ '+esc(f.name)+'</button>'+(editMode?'<button type="button" onclick="removeFile('+i+')">移除</button>':'')+'</div>').join('')}
function openFile(i,owner){let f=(page.form?files:get(owner||page.id).files)[i];Phone.view(f.id,f.name,f.type)}
function cal(i){let e=deadlines()[i];Phone.remind((e.caption||e.x.name)+' · '+e.s,e.d)}
function paymentDetail(x){
 const sale=get(x.contract).side==='销售',action=sale?'回款':'付款';
 const files=x.files.length?fileRows(x.files,false):'<div class="noReceipt">'+chip('空')+'暂无附件</div>';
 return pageHead(x,action+'详情')+
  '<section class="hero receiptHero"><small>'+(sale?'实际回款金额':'实际付款金额')+'</small><strong>'+yuan(x.amount)+'</strong></section>'+
  '<section class="card receiptInfo">'+pair(action+'日期',esc(x.date))+pair(action+'说明',esc(x.name||'未填写'))+'</section>'+
  '<h2>附件</h2><section class="card receiptFiles">'+files+'</section>'+removeButton('删除这笔'+action)
}
function formSnapshot(){
 const values=Array.from($('editForm').querySelectorAll('[id^="f_"]'),f=>{
  const key=f.id.slice(2),value=f.value.trim();
  if(isMoney(key)&&value){
   try{return [key,money(value)]}catch(e){/* Keep invalid input as a change. */}
  }
  return [key,value]
 });
 if(page.form===9)values.push([!!$('planDone')?.checked,$('dateMode').hidden,$('amountMode').hidden,!$('dateMode').hidden&&$('planAlarm').checked]);
 if(page.form===10)values.push(['payment',expenseKey(draft.amount,readExpense($('editForm')))]);
 return JSON.stringify([values,files.map(f=>[f.id,f.name,f.type])])
}
function details(x){
 if(x.t===4)return companyDetail(x);
 if(x.t===3)return paymentDetail(x);
 if(x.t===6)return projectDetail(x);
 let a=related(x).filter(a=>a.t!==2&&a.t<7),html=head((x.t===9?groupLabel(planContract(get(x.part)))+'预约':kinds[x.t])+'详情','<button class="soft" onclick="edit('+x.t+',page.id)">编辑</button>');
 if(x.t===1)html+=contractHero(x)+'<div class="actions"><button class="wide" onclick="edit(5,\'\',{contract:page.id})">＋ 添加发票</button></div>';
 html+='<section class="card">'+fields[x.t].filter(([k])=>k!=='device'&&!(x.t===10&&expenseOnly(k))&&!(x.t===1&&['amount','side','name'].includes(k))).map(([k,l])=>{let v=x[k];if(v==null||v==='')return '';if(k==='part'){const c=planContract(get(v));return pair('所属合同',jump(c.id,title(c)))}if(k==='percent')return pair(l,esc(v)+'%');return pair(l,refs.includes(k)?'<button class="link" onclick="detail(\''+v+'\')">'+esc(title(get(v))==='未关联'?kinds[get(v).t]:title(get(v)))+' ›</button>':isMoney(k)?yuan(v):esc(v))}).join('');
 if(x.t===2&&x.cost!=null&&x.price!=null)html+=pair('单台购销差价',yuan(x.price-x.cost));
 html+='</section>';
 if(x.t===9){const row=installments(get(x.part)).find(r=>r.x.id===x.id);html+='<section class="card">'+pair('预约状态',row.remaining?'待'+groupLabel(planContract(get(x.part)))+' '+yuan(row.remaining):'已结清')+'</section>'}
 if(x.t===9)for(const r of list(3).filter(a=>a.plan===x.id))html+='<section class="card">'+jump(r.id,r.date+' · 已'+cashVerb(get(r.contract))+' '+yuan(r.amount))+'</section>';
 if(x.t===9&&planBalance(x.id))html+='<button class="wide primary" onclick="finishPlan(page.id)">确认'+cashVerb(planContract(get(x.part)))+'</button>';
 if(x.t===9&&x.date&&installments(get(x.part)).some(r=>r.x.id===x.id&&r.remaining))html+='<button class="wide soft" onclick="planReminder(page.id)">添加日历提醒</button>';
 if(x.t===1)html+=contractPlan(x);
 if(x.files.length)html+='<h2>原件与附件</h2><section class="card">'+fileRows(x.files,false)+'</section>';
 if(x.t===1)html+=contractProjects(x,linked(x.id,7));
 if(x.t===10)html+='<section class="card">'+pair('付款状态',x.settled===x.amount?'已付清':'未付清')+(x.settled===x.amount?'':pair('剩余待付',yuan(x.amount-(x.settled||0))))+'<button class="soft wide" onclick="quickExpense(page.id)">修改付款状态</button></section>';
 if(x.t===1)html+=contractDocuments(x);
 else if(x.t!==5&&x.t!==9)for(const t of new Set(a.map(r=>r.t)))html+=fold('关联'+kinds[t],a.filter(r=>r.t===t).map(r=>row(r)).join(''),'box');
 if(x.t===11)return html+(vendorHasContracts(x)?'<small>请先解绑该供应商在本项目的全部采购合同</small>':removeButton('解绑供应商'));
 return html+'<button class="danger wide" onclick="del()">删除'+kinds[x.t]+'</button>'
}
// These labels describe a file attached to the current record. They never create another record.
function attachmentKind(t,contract){
 const side=get(contract)?.side;
 return ({
  1:['合同原件','合同','可添加签章页、合同扫描件或补充协议'],
  2:['设备资料','设备资料','可添加设备照片或保修单'],
  3:[side==='采购'?'付款凭证':side==='销售'?'回款凭证':'收付款凭证',null,'可添加银行回单或转账截图'],
  4:['单位资料','单位资料','可添加营业执照、资质证明或开户资料'],
  5:['发票原件','发票','可添加电子发票或纸质发票照片'],
  6:['其他附件','其他附件','可添加验收单、交付清单等项目资料'],
  7:['合同关联资料','合同关联资料','可添加本项目的采购明细或金额分摊说明'],
  8:['分配凭证','分配凭证','可添加收付款分配明细'],
  9:['预约附件','预约凭证','可添加结款计划或书面约定'],
  10:['杂费凭证','杂费凭证','可添加报销单、收据或费用发票'],
  11:['供应商资料','供应商资料','可添加报价单或供货清单']
 })[t]||['其他附件','其他附件','可添加相关资料']
}
function fileAction(t=page.form){
 const [title,action]=attachmentKind(t,$('f_contract')?.value);
 return action||title
}
function invoiceQuota(){
 const box=$('invoiceQuota'),c=get($('f_contract').value);
 if(!box)return;
 box.classList.remove('past');
 if(!c){box.textContent='选择合同后查看剩余开票或收票额度';return}
 const available=c.amount-sum(linked(c.id,5).filter(r=>r.id!==draft.id));
 const action=c.side==='销售'?'开票':'收票';
 let info='合同总额 '+yuan(c.amount)+(available?' · 本次最多可'+action+' '+yuan(available):' · 已全部'+action);
 const value=$('f_amount').value.trim();
 if(value)try{
  const rest=available-money(value);
  info+=rest<0?' · 超出 '+yuan(-rest):rest?' · 填写后剩余 '+yuan(rest):' · 本次后全部'+action;
  box.classList.toggle('past',rest<0)
 }catch(e){/* The amount field reports malformed input. */}
 box.textContent=info
}
function updateFileAction(){
 const [name,action]=attachmentKind(page.form,$('f_contract')?.value);
 $('fileHeading').textContent=name;
 $('addOriginal').textContent='＋ 添加'+(action||name)
}
function form(t){
 const confirmCash=t===3&&draft.plan&&!draft.id?'确认'+cashVerb(get(draft.contract)):'';
 let html=head(confirmCash||(draft.id?'编辑':'新增')+(t===9?groupLabel(planContract(get(draft.part)))+'预约':kinds[t]))+(!draft.id&&typeof smartTypes!=='undefined'&&smartTypes.includes(t)?'<div class="smartActions"><button class="smartEntry" onclick="startSmart()">'+glyph('mic')+'语音或文字填写</button><button class="smartEntry" onclick="startSmart(true)">'+glyph('scan')+'导入识别</button></div>':'')+'<form id="editForm" onsubmit="save(event)">'+projectEditor(t);
 for(let [k,l,ty=''] of fields[t]){if(k==='device')continue;
  if(t===9&&k!=='note'&&k!=='name')continue;
  if(t===4&&['person','tel'].includes(k))continue;
  if(t===7&&k==='amount'&&get(draft.contract).side==='采购'){html+=allocationInput(draft);continue}
  if(t===10&&expenseOnly(k)){if(k==='settled')html+=expenseControls(expenseState(draft));continue}
  let value=draft[k]??'',req=ty.endsWith('!')||['org','contract'].includes(k),att=' id="f_'+k+'" '+(req?'required':'');
  if(k==='org'&&t===11&&draft.id||k==='role'&&draft.nextVendor||['project','source','part'].includes(k)||k==='contract'&&(t===7||draft.plan)||k==='side'&&draft.fromProject||k==='org'&&draft.fromProject&&draft.org){
   html+='<input type="hidden" id="f_'+k+'" value="'+esc(value)+'">';
   if(k==='role'||k==='contract'&&t!==7||k==='org'||k==='project'||k==='part'&&t===9)html+='<small>'+l+' · '+esc(k==='part'?title(get(get(value).contract)):title(get(value)))+'</small>';
   continue
  }
  html+='<label for="f_'+k+'">'+l+(req?' *':'')+'</label>';
  if(refs.includes(k)||ty.includes('/')){
   let opts=refs.includes(k)?list(k==='org'?4:k==='device'?2:1).filter(x=>k==='org'&&t===6?projectRole(x):k==='org'&&(t===11||draft.fromProject)?vendorRole(x):k==='buy'?x.side==='采购':k==='sell'?x.side==='销售':true).map(x=>[x.id,title(x)+' · '+(x.t===1?[x.side,x.code,get(x.org)?.name].filter(Boolean).join(' · '):x.role)]):ty.split('/').map(x=>[x,x]);
   html+='<select '+att+'>'+(refs.includes(k)?'<option value="">请选择</option>':'')+opts.map(([v,s])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select>'
  }else if(k==='note'||(k==='sn'&&!draft.id))html+='<textarea rows="3" '+att+' placeholder="'+(k==='sn'?'可一行一个序列号，批量添加同型号设备':'可搜索的补充信息')+'">'+esc(value)+'</textarea>';
  else html+='<input '+att+' maxlength="300" '+(isMoney(k)?'inputmode="decimal" placeholder="0.00"':'type="'+(ty.startsWith('date')?'date':ty==='tel'?'tel':'text')+'"')+' value="'+esc(isMoney(k)&&value!==''?(value/100).toFixed(2):value)+'">';
 }
 const [fileTitle,action,hint]=attachmentKind(t,draft.contract);
 return html+'<h2 id="fileHeading">'+fileTitle+'</h2><section id="files">'+fileRows(files,true)+'</section><button id="addOriginal" class="wide soft" type="button" onclick="sourceMenu(false)">＋ 添加'+(action||fileTitle)+'</button><small>'+hint+'，每个文件最多 100 MB。</small><footer><button type="button" onclick="goBack()">取消</button><button class="primary">'+(confirmCash||'保存记录')+'</button></footer></form>'
}
function addFile(f){if(page.form){files.push(f);$('files').innerHTML=fileRows(files,true)}}
function removeFile(i){files.splice(i,1);$('files').innerHTML=fileRows(files,true)}
// Group digits only for presentation. Accounting still uses integer cents.
function plainAmount(value){
 const text=value.trim().replace(/，/g,',');
 if(text.includes(',')&&!/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text))throw Error('请核对金额中的千位分隔符');
 return text.replace(/,/g,'')
}
function groupedAmount(raw){
 const [integer,decimal]=raw.split('.');
 return integer.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(decimal===undefined?'':'.'+decimal)
}
function amountReading(raw){
 const [integer,fraction='']=raw.split('.'),whole=Number(integer);
 const wan=Math.floor(whole/10000),rest=whole%10000;
 const tail=groupedAmount(String(rest))+(Number(fraction)?'.'+fraction:'');
 if(!wan)return tail+' 元 · 不足 1 万';
 return groupedAmount(String(wan))+' 万'+(rest||Number(fraction)?' '+tail+' 元':'元')
}
function bindAmounts(container){
 for(const input of container.querySelectorAll('input[inputmode="decimal"]')){
  if(input.id!=='feeRemaining'&&!isMoney(input.id.slice(2)))continue;
  if(input.dataset.currency)continue;
  input.dataset.currency='yuan';
  const hint=document.createElement('small');
  hint.id='reading-'+input.id;hint.className='amountReading';hint.setAttribute('aria-live','polite');
  input.setAttribute('aria-describedby',hint.id);const box=document.createElement('div');box.className='moneyBox';
  input.before(box);box.append(input,hint);
  let last='',composing=false;
  function update(event){
   if(composing||event?.isComposing)return;
   const text=input.value,start=input.selectionStart,end=input.selectionEnd;
   hint.classList.remove('invalid');
   try{
    // Commas from the last render may move while typing in the middle.
    const edited=last.includes(',')&&event?.inputType&&!event.data?.match(/[,，]/)&&
     (!['insertFromPaste','insertFromDrop','insertReplacementText'].includes(event.inputType)||/^\d+$/.test(event.data||''));
    const raw=edited?text.replace(/,/g,''):plainAmount(text);
    if(raw&&!/^\d{1,10}(\.\d{0,2})?$/.test(raw))throw Error('请输入金额，整数最多 10 位，小数最多 2 位');
    const formatted=groupedAmount(raw);
    if(formatted!==text){
     const offset=pos=>{
      let n=text.slice(0,pos).replace(/[,，\s]/g,'').length,i=0;
      while(n&&i<formatted.length)if(formatted[i++]!==',')n--;
      return i
     };
     input.value=formatted;
     if(document.activeElement===input)input.setSelectionRange(offset(start),offset(end))
    }
    last=formatted;
    hint.textContent=raw?amountReading(raw):'';
    hint.hidden=!raw;
    box.classList.toggle("inlineWan",Number(raw)>=10000&&hint.textContent.length<=7)
   }catch(e){
    box.classList.remove('inlineWan');hint.hidden=false;hint.classList.add('invalid');hint.textContent=e.message;
    if(/[,，]/.test(event?.data||'')||event?.inputType==='insertFromPaste')last=''
   }
  }
  input.addEventListener('beforeinput',event=>{
   const pos=input.selectionStart;
   if(pos!==input.selectionEnd||event.isComposing||input.value!==last)return;
   if(event.inputType==='deleteContentBackward'&&input.value[pos-1]===',')input.setSelectionRange(pos-2,pos);
   if(event.inputType==='deleteContentForward'&&input.value[pos]===',')input.setSelectionRange(pos,pos+2)
  });
  input.addEventListener('compositionstart',()=>composing=true);
  input.addEventListener('compositionend',()=>{composing=false;update({inputType:'insertCompositionText'})});
  input.addEventListener('input',update,true);
  input.addEventListener('change',update);
  update()
 }
}
function money(v){v=plainAmount(v);if(!/^\d{1,10}(\.\d{1,2})?$/.test(v))throw Error('请填写有效金额，最多两位小数');let [a,b='']=v.split('.');return Number(a)*100+Number(b.padEnd(2,'0'))}
function valid(a,legacy=false){
 const fail=m=>{throw Error(m||'备份格式不正确')},map=new Map(),sns=new Set(),invoices=new Set(),sums={};
 if(!Array.isArray(a))fail();
 for(let x of a){
  if(!Number.isInteger(x.t)||!fields[x.t]||typeof x.id!=='string'||!/^[a-z0-9]{8,48}$/.test(x.id)||map.has(x.id)||!Array.isArray(x.files))fail();
  if(x.t===4&&'contacts' in x){
   if(!Array.isArray(x.contacts)||x.person!=null||x.tel!=null||x.contacts.some(c=>!c||typeof c!=='object'||Object.keys(c).length!==3||!['name','phone','tag'].every(k=>typeof c[k]==='string')))fail('请核对单位联系人');
  }
  if(x.t===1&&['end','due'].some(k=>x[k]!=null&&typeof x[k]!=='string'))fail();
  if(x.t===9&&'prior' in x&&(!Number.isSafeInteger(x.prior)||x.prior<0||x.prior>=1e12))fail();
  if(Object.keys(x).some(k=>!['id','t','files',...(x.t===1?['end','due']:x.t===9?['prior']:x.t===3?['plan']:[]),...(x.t===4?['contacts']:[]),...fields[x.t].map(i=>i[0])].includes(k)))fail();
  for(let f of x.files)if(typeof f.name!=='string'||typeof f.type!=='string'||!/^[a-f0-9-]{36}$/.test(f.id))fail();
  for(let [k,l,ty=''] of fields[x.t]){
   let v=x[k];if(v==null||v===''){if(ty.endsWith('!')||ty.includes('/')||k==='org'||k==='contract')fail('请填写'+l);continue}
   if(isMoney(k)){if(!Number.isSafeInteger(v)||v<0||v>=1e12||k==='amount'&&!v)fail('请核对'+l);continue}
   if(typeof v!=='string'||ty.endsWith('!')&&!v.trim()||ty.startsWith('date')&&(!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)||ty.includes('/')&&!ty.split('/').includes(v)||ty.startsWith('date')&&!/^\d{4}-\d\d-\d\d$/.test(v))fail('请核对'+l)
  }
  if(x.t===2){let sn=x.sn.toUpperCase();if(sns.has(sn))fail('设备序列号重复：'+x.sn);sns.add(sn)}
  if(x.t===5){if(invoices.has(x.name))fail('发票号码已登记');invoices.add(x.name)}
  map.set(x.id,x)
 }
 for(let x of a){
  for(let k of refs)if(x[k]){
   let c=map.get(x[k]);if(!c||!(x.t===9&&k==='part'&&c.t===1|| (k==='source'?[3,5].includes(c.t):c.t===({org:4,device:2,project:6,part:7}[k]||1))))fail('请先处理关联记录');
   if(k==='buy'&&c.side!=='采购'||k==='sell'&&c.side!=='销售')fail('设备关联合同方向不符')
  }
  if(x.t===3||x.t===5){
   let k=x.t+'_'+x.contract;sums[k]=(sums[k]||0)+x.amount;
   if(sums[k]>map.get(x.contract).amount)fail((x.t===3?'累计收付款':'累计发票金额')+'超过合同金额');
   if(x.device&&![map.get(x.device).buy,map.get(x.device).sell].includes(x.contract))fail('请先把设备关联到这份合同')
  }
 }
 projectCheck(a,map,fail,legacy);return a
}
function commit(a){valid(a);if(!Phone.save(JSON.stringify(a)))throw Error(storageError());replaceLedger(a)}
function contractSideHint(org){
 return org?.role==='供应商'?'采购':org?.role==='客户'?'销售':''
}
function wireContractSide(){
 const org=$('f_org'),side=$('f_side');
 if(!org||!side||org.type==='hidden'||side.type==='hidden')return;
 const note=document.createElement('small');
 note.id='contractSideHint';note.setAttribute('aria-live','polite');
 $('open_f_org').after(note);
 let explicit=!!draft.id,auto=false;
 function explain(){
  const unit=get(org.value),suggested=contractSideHint(unit);
  const mismatch=suggested&&suggested!==side.value;
  note.className=mismatch?'past':'';
  note.textContent=!unit?'':!side.value?'该单位同时是客户和供应商，请选择销售或采购。':
   mismatch?'单位标为'+unit.role+'，当前为'+side.value+'合同。请核对业务方向。':
   auto?'已按单位身份选择「'+suggested+'」':'';
  note.hidden=!note.textContent
 }
 side.addEventListener('change',()=>{explicit=true;auto=false;explain()});
 org.addEventListener('change',()=>{
  if(!explicit){
   const suggested=contractSideHint(get(org.value));
   side.value=suggested||draft.side||'';
   side.onchange();auto=!!suggested
  }
  explain()
 });
 explain()
}
function save(e){
 e.preventDefault();
 try{
  let x={id:draft.id||uid(),t:draft.t,files};
  if(x.t===7&&$('allocationPreview')&&!previewAllocation())throw Error($('allocationPreview').textContent);
  // Preserve hidden legacy expiry values when editing imported contracts.
  if(x.t===1)for(const k of ['end','due'])if(draft[k]!=null)x[k]=draft[k];
  if(x.t===9)readAppointment(x);
  if(x.t===3&&draft.plan)x.plan=draft.plan;
  if(x.t===4)x.contacts=contactsOf(draft);
  for(let [k] of fields[x.t]){if(x.t===9&&!['name','note'].includes(k)||k==='device'||x.t===10&&expenseOnly(k)||x.t===4&&['person','tel'].includes(k))continue;let v=$('f_'+k).value.trim();if(v!=='')x[k]=isMoney(k)?money(v):v}
  if(x.t===1&&draft.fromProject){
   x.side=draft.side;
   x.org=x.side==='销售'?get(draft.fromProject).org:draft.org
  }
  if(x.t===10){
   x.settled=expensePaid(x.amount,readExpense($('editForm')));
   for(const k of ['paidOn','due'])if(draft[k])x[k]=draft[k]
  }
  if(draft.device&&x.contract===draft.contract)x.device=draft.device;
  if(draft.id&&x.t===1&&linked(x.id,3).length&&(x.side!==draft.side||x.org!==draft.org))throw Error('已登记收付款，不能更改往来单位或方向');
  if(x.t===1&&draft.id&&parts(x,9).length&&(x.side!==draft.side||x.org!==draft.org))throw Error('已有收付款预约，不能更改往来单位或方向');
  if(x.t===1&&draft.id&&list(7).some(b=>b.contract===x.id)&&(x.side!==draft.side||x.org!==draft.org))throw Error('请先解除项目关联再更换单位或方向');
  const submit=()=>{if(!duplicateCheck(x))completeProjectSave(x)};
  if(x.t===1&&x.org&&(!draft.id||draft.side!==x.side||draft.org!==x.org)){
   if(!x.side)throw Error('请选择业务方向：销售或采购');
   const suggested=contractSideHint(get(x.org));
   if(suggested&&suggested!==x.side)return ask('info','确认保存为'+x.side+'合同？','该单位标为'+get(x.org).role+'。'+(x.side==='销售'?'销售合同无法绑定到项目的供应商名下。':'采购合同无法绑定到项目的客户名下。'),'仍保存为'+x.side,submit);
   if(draft.id&&draft.side!==x.side&&linked(x.id,5).length)return ask('info','确认更改合同方向？','已有 '+linked(x.id,5).length+' 张发票将随合同改为'+(x.side==='采购'?'进项':'销项')+'发票，请核对后再保存。','确认更改',submit)
  }
  submit()
 }catch(err){msg(err.message)}
}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,12)}
function del(){
 let id=page.id;
 if(get(id).t===11)return unbindVendor(id);
 if(get(id).t===9&&list(3).some(r=>r.plan===id))return msg('请先核对并删除该计划下的实际收付款');
 if(get(id).t===3&&get(id).plan){
  return ask('trash','删除这笔收付款？','将移除这笔流水及对应的项目分配，重新计算本期未结金额。','确认删除',()=>{
   commit(data.filter(r=>r.id!==id&&!(r.t===8&&r.source===id)));goBack(true)
  })
 }
 if(data.some(x=>x.t!==2&&refs.some(k=>x[k]===id)))return msg('请先解除关联的'+[...new Set(data.filter(x=>x.t!==2&&refs.some(k=>x[k]===id)).map(x=>kinds[x.t]))].join('、'));
 ask('trash','删除'+kinds[get(id).t]+'？','「'+title(get(id))+'」及其附件关联将被移除。请确认要删除这条记录。','确认删除',()=>{commit(data.filter(a=>a.id!==id).map(a=>{if(a.t!==2)return a;let c={...a};for(let k of ['buy','sell'])if(c[k]===id)delete c[k];return c}));stack=stack.filter(p=>p.id!==id);if(!goBack(true))tab(0)})
}
function ledgerHelp(){return head('使用说明与许可')+'<section class="card"><b>如何记账</b><p>先建单位，再建项目。项目可关联已有合同或新建合同。发票只关联合同，自动显示在合同关联的所有项目中。点击项目中的合同即可查看合同详情和收付款预约。在合同计划中确认收付款，直接到账可新建已结清计划，金额以人民币计算。</p><p>信用余额按信用额度减去销售未收款计算。提醒显示在首页，具体日期可加入系统日历并保存提醒，时间说明只在账本中显示。</p><p>搜索按关键词匹配，助手按账本记录查询。附件移除后本地副本可能保留至清除应用数据，不随无关联记录备份。</p><small>松墨账簿 2.7.4 · 本机存储，云端提取可选。早期版本参考柒衡 ERP，详见开源说明。</small><button class="wide" onclick="go({license:true})">开源许可 · MIT 与第三方声明</button></section>'}
function backup(){
 return head('数据与备份')+
 '<section class="card copyCard"><div id="backupState">'+backupHint()+'</div>'+
 '<button class="wide primary" onclick="chooseBackup()">'+glyph('backup')+'备份账本</button>'+
 '<small>将全部记录和关联附件保存为一个文件。</small></section>'+
 '<h2>备份文件</h2><section class="card prefs">'+
 (Phone.tryBackup?preference('scan','预览备份','查看记录和附件，不改动当前账本','busy(true);Phone.tryBackup()'):'')+
 preference('restore','从备份恢复','选择文件，确认后替换当前账本','pick(3)')+'</section>'+
 (Phone.versions?'<h2>误删或改错了？</h2><section class="card prefs">'+
 preference('clock','找回之前的记录','按保存时间查看本机最近 12 个版本','openHistory()')+'</section>':'')+
 '<p class="hint">卸载应用或清除存储会丢失本机数据。请把备份另存一份到电脑或其他安全位置。</p>'
}
function pick(n){
 const start=()=>{busy(true);Phone.pick(n)};
 if(n===2)ask('backup','保存不加密的备份？','所有记录和原始附件将打包为一个未加密的 ZIP 文件。请选择安全的保存位置。','选择位置',start);
 else start()
}
function restoreReady(){
 busy(false);
 try{
  const a=readLedger(JSON.parse(Phone.restored()));
  confirmRecovery(a,'恢复这份备份？',()=>Phone.finishRestore(true),()=>Phone.finishRestore(false))
 }catch(e){Phone.finishRestore(false);msg('未恢复：'+e.message)}
}
function render(){
 if(!page.form&&draft&&!stack.some(p=>p.form)){draft=null;files=[]}
 if(flowObserver){flowObserver.disconnect();flowObserver=null}
 let p=page;
 root.innerHTML=p.agent?agentPage():p.settings?settingsPage():p.ledgerHelp?ledgerHelp():p.flow?flowPage():p.license?head('开源许可')+'<pre>'+esc(Phone.license())+'</pre>':p.form?form(p.form):p.id?details(get(p.id)):p.backup?backup():p.due?head('收付款提醒')+ (deadlines().map(dueRow).join('')||'<div class="empty">暂无收付款提醒</div>'):p.t===0?home():listing(p.t);
 if(p.flow)mountFlow();
 enhanceForm();
 if(p.form===1)wireContractSide();
 if(p.form)bindAmounts($('editForm'));
 if(p.form===9)previewAppointment();
 if(p.form===5){
  const el=$('f_amount');
  el.insertAdjacentHTML('beforebegin','<div id="invoiceQuota" class="quota" aria-live="polite"></div>');
  el.addEventListener('input',invoiceQuota);
  $('f_contract').addEventListener('change',invoiceQuota);
  invoiceQuota()
 }
 if(p.form){p.initial=formSnapshot();if(p.form===7)previewAllocation()}
 if(p.openGroups)root.querySelectorAll('details>summary').forEach(el=>{if(p.openGroups.includes(el.textContent))el.parentElement.open=true});
 if($('q')){
  $('clearQuery').onclick=()=>{$('q').value='';page.q='';results()};
  wireSwipe();results()
 }scrollTo(0,0)
 if(Phone.checkUpdate)showPendingVersion()
}
document.documentElement.classList.toggle("compact",!!Phone.compact?.());
loadLedger();
if(Phone.checkUpdate&&!page.recovery)checkVersion(false);
