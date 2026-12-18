// Index payments and installment plans once, then consume payments in due-date order.
function flowMoney(rows,by){
 const paid=new Map(),cash=new Map(),plans=new Map();
 for(const r of rows){
  if(r.t===3)cash.set(r.contract,(cash.get(r.contract)||0)+r.amount);
  if(r.t===8&&by.get(r.source)?.t===3)paid.set(r.part,(paid.get(r.part)||0)+r.amount);
  if(r.t===9){
   if(!plans.has(r.part))plans.set(r.part,[]);
   plans.get(r.part).push(r)
  }
 }
 function balance(b,c){
  let remaining=b.amount-(paid.get(b.id)||0),money=b.amount-remaining,due='',scheduled=0;
  for(const plan of (plans.get(b.id)||[]).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))){
   if(money<plan.amount&&!due)due=plan.date;
   money=Math.max(0,money-plan.amount);scheduled+=plan.amount
  }
  if(remaining&&scheduled<b.amount&&c.due&&(!due||c.due<due))due=c.due;
  return {remaining,due}
 }
 return {balance,cash}
}
function flowAdd(item,value){
 item.remaining=(item.remaining||0)+value.remaining;
 if(value.due&&(!item.due||item.due>value.due))item.due=value.due
}
function flowMeta(item,left){
 const v=flowVisible,rows=[];
 if(!left&&!item.record)return rows;
 if(v[left?'pay':'receive']){
  if(!left&&!item.sale)rows.push('未绑定销售');
  else {
   const partial=left&&item.record?.t===1&&item.amount<item.record.amount;
   rows.push(item.remaining?(left?(partial?'份额待付 ':'待付 '):'待回 ')+flowAmount(item.remaining):partial?'份额已结清':'已结清')
  }
 }
 if(item.remaining){
  if(v.date&&item.due)rows.push(item.due);
  if(v.time)rows.push(item.due?settlementDays(item.due):'未约定日期');
  else if(v.date&&!item.due)rows.push('未约定日期')
 }
 return rows
}
// A flow is one purchase allocation, never an invoice, payment or sales value.
const flowPalette=['#087f76','#5368ce','#c46a2d','#9f5298','#2882ad','#749029','#c44f68','#775ac5'];
function flowColor(i){
 return flowPalette[i]||'hsl('+((i*137.50776)%360).toFixed(3)+',58%,42%)'
}
function flowModel(rows,range,scope){
 const by=new Map(rows.map(r=>[r.id,r])),all=!range.from&&!range.to;
 const buys=rows.filter(r=>r.t===1&&r.side==='采购').sort((a,b)=>a.id.localeCompare(b.id));
 const colors=new Map([...new Set(buys.map(c=>c.org))].sort().map((k,i)=>[k,flowColor(i)]));
 const {balance,cash}=flowMoney(rows,by);
 const selected=p=>scope?scope.ids.has(p.id):inProjectRange(p,range);
 const parts=new Map(),left=new Map(),right=new Map(),edges=[];
 for(const b of rows)if(b.t===7){
  if(!parts.has(b.contract))parts.set(b.contract,[]);
  parts.get(b.contract).push(b)
 }
 function group(map,key,record,color){
  if(!map.has(key))map.set(key,{key,record,color,amount:0,nodes:new Map(),edges:[]});
  return map.get(key)
 }
 function node(g,key,record){
  if(!g.nodes.has(key))g.nodes.set(key,{group:g,record,key,amount:0,edges:[]});
  return g.nodes.get(key)
 }
 for(const c of buys){
  const partsHere=parts.get(c.id)||[],free=c.amount-sum(partsHere);
  function connect(p,amount,info){
   const vendor=group(left,c.org,by.get(c.org),colors.get(c.org));
   const customer=group(right,p?p.org:'',p?by.get(p.org):null,p?'#325565':'#85949b');
   const a=node(vendor,c.id,c),b=node(customer,p?p.id:'',p);
   const e={a,b,amount,color:vendor.color,...info};flowAdd(a,info);flowAdd(vendor,info);
   for(const item of [vendor,customer,a,b]){item.amount+=amount;item.edges.push(e)}
   edges.push(e)
  }
  let unpaid=c.amount-(cash.get(c.id)||0);
  for(const r of partsHere){
   const p=by.get(r.project);
   const value=balance(r,c);unpaid-=value.remaining;
   if(selected(p))connect(p,r.amount,value)
  }
  if(all&&free>0&&(!scope||scope.ids.has(c.id)))connect(null,free,{remaining:Math.max(0,unpaid),due:unpaid>0?c.due||'':''});
  if(all&&(!scope||scope.pages===1&&!scope.filtered)&&left.has(c.org)){
   const g=left.get(c.org),a=g.nodes.get(c.id);
   if(a){g.remaining+=c.amount-(cash.get(c.id)||0)-a.remaining;a.remaining=c.amount-(cash.get(c.id)||0);if(!a.remaining)a.due=''}
  }
 }
 for(const b of rows)if(b.t===7){
  const c=by.get(b.contract),p=by.get(b.project);
  if(c.side!=='销售'||!selected(p))continue;
  const g=group(right,p.org,by.get(p.org),'#325565'),n=node(g,p.id,p),info=balance(b,c);
  for(const item of [g,n]){item.sale=(item.sale||0)+b.amount;flowAdd(item,info)}
  if(!n.sales)n.sales=[];
  n.sales.push(c)
 }
 const suppliers=[...left.values()].sort((a,b)=>b.amount-a.amount);
 const sourceOrder=new Map();
 for(const g of suppliers)for(const n of g.nodes.values())sourceOrder.set(n,sourceOrder.size);
 const rank=item=>!item.amount?Infinity:item.edges.reduce((v,e)=>v+sourceOrder.get(e.a)*e.amount,0)/item.amount;
 const customers=[...right.values()].sort((a,b)=>!a.record?1:!b.record?-1:rank(a)-rank(b));
 for(const g of customers)g.nodes=new Map([...g.nodes].sort((a,b)=>rank(a[1])-rank(b[1])));
 const model={suppliers,customers,edges,total:sum(edges),sale:sum(customers,'sale'),free:right.get('')?.amount||0,by};
 for(const [key,groups] of [['buyStatus',suppliers],['saleStatus',customers]]){
  model[key]={record:true,sale:model.sale};
  for(const g of groups)flowAdd(model[key],{remaining:g.remaining||0,due:g.remaining?g.due:''})
 }
 return model
}
function flowEntry(){
 return '<h2>图表统计</h2><button class="flowEntry" onclick="go({flow:true})"><svg width="68" height="48" viewBox="0 0 68 48" aria-hidden="true"><path fill="#23a98c" d="M6 4C32 4 36 16 62 16V35C36 35 32 23 6 23Z" opacity=".52"/><path fill="#6876dc" d="M6 29C35 29 32 5 62 5V14C32 14 35 38 6 38Z" opacity=".65"/><path fill="#23a98c" d="M6 23C30 23 38 37 62 37V43C38 43 30 29 6 29Z" opacity=".42"/><path stroke="#0a8776" stroke-width="5" d="M5 4V29M63 16V35M63 37V43"/><path stroke="#5565c6" stroke-width="5" d="M5 29V38M63 5V14"/></svg><span>供货流向桑基图<small>供应商 · 采购合同 → 项目 · 客户</small></span>'+glyph('next')+'</button>'
}
// The chart has its own time window. Never load the whole ledger implicitly.
let chartRange=null;
const flowFields={supplier:'供应商名称',contract:'采购合同名称',customer:'客户名称',project:'项目名称',buy:'进货金额',sale:'卖出金额',pay:'待付金额',receive:'待回款金额',time:'结款倒计时',date:'约定结款日',amount:'流带金额',percent:'占采购合同百分比',started:'立项日期'};
let flowVisible={supplier:true,contract:true,customer:true,project:true,buy:true,sale:true,pay:true,receive:true,time:true,date:false,amount:true,percent:false,started:false};
function chartWindow(){
 if(chartRange)return chartRange;
 return homeRange.from||homeRange.to?homeRange:periodOptions()[1]
}
function flowReset(){
 delete page.camera;delete page.mounted;render()
}
function flowSettings(){
 const opts={...flowVisible};
 panel('显示内容','<div class="panelBody"><div class="flowFields">'+Object.keys(flowFields).map(k=>'<button data-field="'+k+'" aria-pressed="'+opts[k]+'">'+flowFields[k]+'<span>'+glyph('check')+'</span></button>').join('')+'</div><small>流带宽度按进货金额计算。卖出金额按项目汇总，倒计时取最早未结款的一期。</small></div><div class="sheetFoot line"><button id="clearFields">只看图形</button><button id="allFields">全选</button><button id="setFields">应用</button></div>');
 const buttons=activePanel.layer.querySelectorAll('[data-field]');
 function mark(b,value){opts[b.dataset.field]=value;b.setAttribute('aria-pressed',String(value))}
 buttons.forEach(b=>b.onclick=()=>mark(b,!opts[b.dataset.field]));
 $('allFields').onclick=()=>buttons.forEach(b=>mark(b,true));
 $('clearFields').onclick=()=>buttons.forEach(b=>mark(b,false));
 $('setFields').onclick=()=>{flowVisible=opts;hidePanel(false);flowReset()}
}
function flowScope(rows,range,query='',index=0,limit=8){
 const by=new Map(rows.map(x=>[x.id,x])),groups=new Map(),used=new Map(),terms=query.trim().toLowerCase().split(/\s+/);
 function words(x){return [x.name,x.code,by.get(x.org)?.name].join(' ')}
 for(const b of rows)if(b.t===7){
  const c=by.get(b.contract),p=by.get(b.project);
  used.set(c.id,(used.get(c.id)||0)+b.amount);
  if(!inProjectRange(p,range))continue;
  if(!groups.has(p.id))groups.set(p.id,{id:p.id,date:p.date||'',words:[words(p)]});
  groups.get(p.id).words.push(words(c))
 }
 const matches=text=>terms.every(t=>text.includes(t));
 const projects=[...groups.values()].filter(g=>matches(g.words.join(' ').toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 const free=!range.from&&!range.to?rows.filter(c=>c.t===1&&c.side==='采购'&&c.amount>(used.get(c.id)||0)&&matches(('未分配 '+words(c)).toLowerCase())):[];
 const combined=[...projects,...free],pages=Math.max(1,Math.ceil(combined.length/limit));
 const at=Math.max(0,Math.min(pages-1,index)),slice=combined.slice(at*limit,(at+1)*limit);
 return {ids:new Set(slice.map(r=>r.id)),filtered:!!query.trim(),count:projects.length,freeCount:free.length,pages,at}
}
function flowSearch(){
 panel('筛选项目','<div class="panelBody"><input id="scopeWords" placeholder="项目、客户、供应商或合同" value="'+esc(page.words||'')+'"><small>搜索当前立项时间内的所有项目，保留匹配项目的全部进货和销售。</small></div><div class="sheetFoot line"><button id="scopeClear">清空</button><button id="scopeApply">筛选</button></div>');
 function apply(value){page.words=value.trim();page.batch=0;hidePanel(false);flowReset()}
 $('scopeClear').onclick=()=>apply('');$('scopeApply').onclick=()=>apply($('scopeWords').value);
 $('scopeWords').onkeydown=e=>{if(e.key==='Enter')apply(e.target.value)};$('scopeWords').focus()
}
function flowPage(){
 const {label,from,to}=chartWindow(),period=label==='自定义'?(from||'不限')+' 至 '+(to||'不限'):label;
 return '<div class="flowPage">'+head('供货流向','<div class="line"><button aria-label="筛选项目" id="flowFind">'+icon(6)+'</button><button id="flowOptions">显示设置</button></div>')+
 '<button id="flowRange">'+glyph('date')+'立项日期<b>'+esc(period)+'</b>'+glyph('down')+'</button>'+
 '<div id="flowBatch"></div><div class="flowSummary"><div id="buyTotal"></div><div id="saleTotal"></div></div>'+
 '<div id="flowStage"></div><div class="flowBar"><button id="flowFit">适应画布</button><button id="flowMinus" aria-label="缩小">−</button><span id="flowZoom"></span><button id="flowPlus" aria-label="放大">＋</button><button id="flowList">明细</button></div>'+
 '<div class="flowHelp">流带宽度代表进货金额 · 点按查看详情</div></div>'
}
const shortFlow=s=>String(s).replace(/^演示\s*·\s*(?=.)/,'').trim();
function flowText(s,n){
 const chars=Array.from(shortFlow(s));
 return chars.length>n?chars.slice(0,n-1).join('')+'…':chars.join('')
}
function flowAmount(n){
 return yuan(n).length<=12?yuan(n):'¥'+(n/1000000).toLocaleString('zh-CN',{maximumFractionDigits:2})+'万'
}
function flowLayout(m){
 const {suppliers:L,customers:R,total}=m;
 if(!total&&!R.length)return {width:396,height:300};
 const count=groups=>groups.reduce((v,g)=>v+g.nodes.size,0);
 const k=Math.max(count(L),count(R)),scale=Math.min(560,155+38*k)/(total||1);
 function stack(groups){
  let y=0;
  for(const g of groups){
   g.top=y;y+=39;
   for(const n of g.nodes.values()){
    const h=n.amount*scale,slot=Math.max(94+(flowVisible.started?14:0)+(flowVisible.date?14:0),h);
    n.cy=y+slot/2;n.start=n.cy-h/2;n.h=h;n.y=y;n.slot=slot;
    y+=slot+12
   }
   y+=16
  }
  return y-16
 }
 const hl=stack(L),hr=stack(R),height=Math.max(hl,hr)+26;
 function place(groups,h){
  const extra=height-h;
  groups.forEach((g,i)=>{
   const dy=groups.length===1?extra/2:13+(extra-26)*i/(groups.length-1);
   g.top+=dy;
   for(const n of g.nodes.values()){
    n.start+=dy;n.y+=dy;n.cy+=dy
   }
  })
 }
 place(L,hl);place(R,hr);
 for(const [groups,side,opp] of [[L,'a','b'],[R,'b','a']])for(const g of groups)for(const n of g.nodes.values()){
  let y=n.start;
  n.edges.sort((x,z)=>x[opp].cy-z[opp].cy);
  for(const e of n.edges){e[side+'y']=y;e.h=e.amount*scale;y+=e.h}
 }
 return {width:396,height}
}
function flowDrawing(m,items){
 const size=flowLayout(m);
 const hit=(kind,obj,label,body)=>{
  const i=items.push({kind,obj,label})-1;
  obj.hit=i;
  return '<g data-hit="'+i+'" role="button" tabindex="0" aria-label="'+esc(label)+'">'+body+'</g>'
 };
 const rect=(x,y,w,h,r,fill)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>';
 const txt=(x,y,s,size,color,bold=500,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+bold+'" fill="'+color+'" text-anchor="'+anchor+'">'+esc(s)+'</text>';
 let bands='',labels='',nodes='';
 const centers=[];
 for(const e of [...m.edges].sort((a,b)=>b.amount-a.amount)){
  const {ay:a,by:b,h,color}=e;
  const path='M112 '+a+' C192 '+a+' 204 '+b+' 284 '+b+' v'+h+' C204 '+(b+h)+' 192 '+(a+h)+' 112 '+(a+h)+' Z';
  const y=(a+b+h)/2;
  const edgeName=e.a.record.name+' → '+(e.b.record?.name||'未分配')+' '+yuan(e.amount);
  const center='M112 '+(a+h/2)+' C192 '+(a+h/2)+' 204 '+(b+h/2)+' 284 '+(b+h/2);
  bands+=hit('edge',e,edgeName,'<path d="'+path+'" fill="'+color+'" fill-opacity="'+(e.b.record?.id?'.49':'.23')+'"/><path d="'+center+'" stroke="'+color+'" stroke-opacity="'+(h<1?'.7':'0')+'" stroke-width="1" fill="none"/><path d="'+center+'" stroke="transparent" stroke-width="12" fill="none"/>');
  if((flowVisible.amount||flowVisible.percent)&&!centers.some(v=>Math.abs(v-y)<27)){
   centers.push(y);
   const amount=[flowVisible.amount&&flowAmount(e.amount),flowVisible.percent&&flowPercent(e.amount,e.a.record.amount)].filter(Boolean).join(' · '),w=Math.max(58,amount.length*7.4+14);
   labels+='<g data-hit="'+e.hit+'">'+rect(198-w/2,y-12,w,24,12,'#fff')+txt(198,y+4,amount,12,color,700,'middle')+'</g>'
  }
 }
 for(const side of ['left','right']){
  const left=side==='left',x=left?11:284,bar=left?103:284,tx=left?12:299;
  for(const g of left?m.suppliers:m.customers){
   const name=g.record?.name||'未分配',y=g.top,color=g.color;
   const header=rect(x-4,y-4,109,37,10,'white')+rect(x,y+7,8,8,4,color)+txt(x+12,y+16,flowVisible[left?'supplier':'customer']||!g.record?flowText(name,7):'',13,'#183743',700)+rect(x,y+25,101,2,1,color);
   nodes+=hit(left?'vendor':'customer',g,name,header);
   for(const n of g.nodes.values()){
    const name=n.record?.name||'剩余金额',str=flowText(name,13),chars=Array.from(str);
    const cut=chars.length<=8?chars.length:Math.ceil(chars.length/2);
    const lines=[],v=flowVisible,price=left||!n.record?n.amount:n.sale||0;
    if(v[left?'contract':'project']||!n.record){
     for(const part of [chars.slice(0,cut),chars.slice(cut)])if(part.length)lines.push([part.join(''),12,'#264653',600])
    }
    if(!left&&n.record&&v.started)lines.push([n.record.date||'未填立项日',11,'#637986']);
    if(v[left||!n.record?'buy':'sale'])lines.push([flowAmount(price),13,left?'#10675f':'#214d76',700]);
    for(const line of flowMeta(n,left))lines.push([line,11.5,n.due&&n.due<=today()&&line===settlementDays(n.due)?'#bd402f':'#536a74']);
    const y=n.cy-(lines.length-1)*7.5+4;
    const label=rect(x-4,n.y,109,n.slot,6,'transparent')+rect(bar,n.cy-Math.max(n.h,4)/2,9,Math.max(n.h,4),2,color)+
     lines.map(([line,sz,ink,bold],i)=>txt(tx,y+i*15,line,Math.min(sz,85/Array.from(line).reduce((a,c)=>a+(c.charCodeAt(0)>255?1:.59),0)),ink,bold)).join('');
    nodes+=hit(left?'contract':'project',n,name+' '+yuan(price),label)
   }
  }
 }
 return {...size,svg:bands+labels+nodes}
}
function flowPercent(n,total){
 const pct=100*n/total;
 return n===total?'100%':pct<.005?'<0.01%':pct>=99.995?'>99.99%':Number(pct.toFixed(2))+'%'
}
function flowDetails(m,items){
 const kinds={vendor:'供应商',contract:'采购合同',project:'项目',customer:'销售客户',edge:'供货明细'};
 const route=e=>[e.a.group.record.name,e.a.record.name,e.b.record?.name||'未分配',e.b.group.record?.name||''].join(' ');
 const card=e=>'<button class="routeItem" data-route="'+e.hit+'" style="--flow:'+e.color+'"><span><b>'+esc(shortFlow(e.a.record.name))+'</b><small>'+esc(shortFlow(e.a.group.record.name))+' → '+esc(e.b.record?shortFlow(e.b.group.record.name)+' · '+shortFlow(e.b.record.name):'未分配')+'</small></span><b>'+yuan(e.amount)+'</b></button>';
 const target=(label,x)=>x?'<button class="flowTarget" data-go="'+x.id+'"><span>'+label+'</span><b>'+esc(x.name)+'</b>'+glyph('next')+'</button>':'';
 function wire(){
  const body=activePanel.layer;
  body.querySelectorAll('[data-go]').forEach(btn=>btn.onclick=()=>{hidePanel(false);detail(btn.dataset.go)});
  body.querySelectorAll('[data-route]').forEach(btn=>btn.onclick=()=>show(Number(btn.dataset.route)))
 }
 function show(i){
  const {kind,obj}=items[i],single=kind==='edge',x=obj.record;
  const title=single?kinds.edge:x?kinds[kind]:'未分配';
  const sale=x&&(kind==='customer'||kind==='project');
  const partial=kind==='contract'&&obj.amount<x.amount;
  let h='<div class="flowValue"><small>'+(single?(obj.b.record?'本项目使用的采购金额':'合同未分配金额'):x?esc(x.name)+(sale?' · 卖出':partial?' · 本图份额':' · 进货'):'尚未绑定项目的采购金额')+'</small><b>'+yuan(sale?obj.sale||0:obj.amount)+'</b></div>';
  if(sale)h+=pair('进货金额',yuan(obj.amount));
  if(single||x){
   h+=pair(sale?'待回款':partial?'本图份额待付':single?'此笔待付':'待付',yuan(obj.remaining||0));
   if(obj.remaining)h+=pair('最早未结款日',obj.due?esc(obj.due+' · '+settlementDays(obj.due)):'未约定')
  }
  if(partial||single){
   const contract=single?obj.a.record:x,due=settlementDate(contract);
   h+=pair('整份合同待付',yuan(left(contract)));
   if(due)h+=pair('合同最早未结款日',esc(due+' · '+settlementDays(due)))
  }
  if(single){
   const e=obj,c=e.a.record,p=e.b.record;
   h+=pair('占采购合同',esc(flowPercent(e.amount,c.amount)))+pair('合同总额',yuan(c.amount));
   h+=target('供应商',e.a.group.record)+target('采购合同',c)+target('项目',p)+target('销售客户',e.b.group.record)
  }else{
   if(kind==='contract')h+=pair('合同总额',yuan(x.amount))+pair('尚未分配',yuan(available(x)));
   if(kind==='project'&&x)h+=target('销售客户',obj.group.record);
   h+=target('查看'+title,x);
   for(const c of obj.sales||[])h+=target('销售合同',c);
   h+='<h3>供货明细 · '+obj.edges.length+' 笔</h3>'+obj.edges.map(card).join('')
  }
  if(activePanel)hidePanel();
  const chosen=new Set([obj.hit,obj.group?.hit]);
  if(obj.nodes)for(const n of obj.nodes.values())chosen.add(n.hit);
  for(const e of single?[obj]:obj.edges)for(const part of [e,e.a,e.b,e.a.group,e.b.group])chosen.add(part.hit);
  const muted=Array.from($('flowWorld').querySelectorAll('[data-hit]')).filter(g=>!chosen.has(Number(g.dataset.hit)));
  muted.forEach(g=>g.style.opacity='.22');
  const clear=()=>muted.forEach(g=>g.style.opacity='');
  panel(title,'<div class="panelBody flowBody">'+h+'</div>','sheet',clear);wire()
 }
 function directory(search){
  panel('供货明细','<div class="lookup"><input id="flowQuery" placeholder="搜索供应商、合同、项目或客户"></div><div class="panelBody flowBody" id="flowResults"></div>');
  function fill(){
   const terms=$('flowQuery').value.trim().toLowerCase().split(/\s+/);
   const found=m.edges.filter(e=>{
    const words=(route(e)+' '+(e.a.record.code||'')+' '+(e.b.record?.code||'')).toLowerCase();
    return terms.every(term=>words.includes(term))
   });
   $('flowResults').innerHTML=found.length?'<small>'+found.length+' 笔 · '+yuan(sum(found))+'</small>'+found.map(card).join(''):'<div class="empty">暂无匹配的供货明细</div>';wire()
  }
  $('flowQuery').oninput=fill;fill();if(search)$('flowQuery').focus()
 }
 return {show,directory}
}
let flowObserver;
function mountFlow(){
 const stage=$('flowStage'),items=[],current=page,range=chartWindow();
 const scope=flowScope(data,range,current.words||'',current.batch||0),m=flowModel(data,range,scope);
 current.batch=scope.at;
 $('flowRange').onclick=()=>rangeSheet({...range});
 $('flowFind').onclick=flowSearch;$('flowOptions').onclick=flowSettings;
 const multi=scope.pages>1;
 if(current.words||multi){
  $('flowBatch').innerHTML=(current.words?'<button id="clearWord">'+esc(current.words)+' ×</button>':'')+
   '<span>'+scope.count+' 项目'+(scope.freeCount?' · '+scope.freeCount+' 未分配':'')+'</span>'+
   (multi?'<button id="prevFlow" '+(!scope.at?'disabled':'')+'>上一页</button>'+(scope.at+1)+'/'+scope.pages+'<button id="nextFlow" '+(scope.at===scope.pages-1?'disabled':'')+'>下一页</button>':'');
  if(current.words)$('clearWord').onclick=()=>{current.words='';current.batch=0;flowReset()};
  if(multi){$('prevFlow').onclick=()=>{current.batch--;flowReset()};$('nextFlow').onclick=()=>{current.batch++;flowReset()}}
 }
 for(const left of [true,false]){
  const status=left?m.buyStatus:m.saleStatus;
  $(left?'buyTotal':'saleTotal').innerHTML='<small>'+(multi?'本页':'')+(left?'进货':'卖出')+'</small>'+
   (flowVisible[left?'buy':'sale']?'<b id="'+(left?'flowSum':'saleSum')+'">'+yuan(left?m.total:m.sale)+'</b>':'')+
   (flowVisible[left?'pay':'receive']?'<small>'+(left?'待付 ':'待回 ')+yuan(status.remaining||0)+'</small>':'')
 }
 if(!m.customers.length){
  stage.innerHTML='<div class="empty">暂无采购流向<small>请检查立项日期、搜索条件和关联合同</small></div>';
  document.querySelectorAll('.flowBar button').forEach(b=>b.disabled=true);
  $('flowZoom').textContent='—';return
 }
 const graph=flowDrawing(m,items),details=flowDetails(m,items);
 stage.innerHTML='<svg id="flowSvg" xmlns="http://www.w3.org/2000/svg" aria-label="采购金额流向图"><g id="flowWorld">'+graph.svg+'</g></svg>';
 const world=$('flowWorld'),w=()=>stage.clientWidth||396,h=()=>stage.clientHeight||480;
 const camera=current.camera||(current.camera={x:0,y:0,z:1});
 const fitScale=()=>Math.min(w()/graph.width,h()/graph.height);
 function draw(){
  world.setAttribute('transform','translate('+camera.x+' '+camera.y+') scale('+camera.z+')');
  $('flowZoom').textContent=Math.max(1,Math.round(camera.z*100))+'%';
 }
 function fit(){
  current.autoFit=true;camera.z=fitScale();
  camera.x=(w()-graph.width*camera.z)/2;
  camera.y=Math.max(0,(h()-graph.height*camera.z)/2);draw()
 }
 function transform(x,y,factor,dx=0,dy=0){
  current.autoFit=false;const zoom=Math.max(Math.min(.35,fitScale()),Math.min(6,camera.z*factor));
  camera.x=x+dx-(x-camera.x)*zoom/camera.z;
  camera.y=y+dy-(y-camera.y)*zoom/camera.z;
  camera.z=zoom;draw()
 }
 function sizeFlow(){
  const width=w(),height=h();
  if(!current.mounted||current.width!==width||current.height!==height){
   if(!current.mounted||current.autoFit)fit();
   else{camera.x+=(width-current.width)/2;camera.y+=(height-current.height)/2;draw()}
   current.width=width;current.height=height;current.mounted=true
  }else draw()
 }
 sizeFlow();
 if(window.ResizeObserver){
  const observer=new ResizeObserver(sizeFlow);
  observer.observe(stage);
  flowObserver=observer
 }
 $('flowFit').onclick=()=>fit();
 $('flowPlus').onclick=()=>transform(w()/2,h()/2,1.3);
 $('flowMinus').onclick=()=>transform(w()/2,h()/2,1/1.3);

 $('flowList').onclick=()=>details.directory(false);
 const points=new Map();
 let first=null,moved=false,hit=null;
 const local=e=>{const r=stage.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 function gesture(){
  const [a,b]=points.values();
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,d:1}
 }
 function pick(el){
  const g=el.closest('[data-hit]');return g?Number(g.dataset.hit):null
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  if(!points.size){first=local(e);hit=pick(e.target);moved=false}else moved=true;
  points.set(e.pointerId,local(e));stage.setPointerCapture?.(e.pointerId)
 });
 stage.addEventListener('pointermove',e=>{
  if(!points.has(e.pointerId))return;
  const prev=gesture(),pt=local(e);
  if(!moved&&Math.hypot(pt.x-first.x,pt.y-first.y)<6)return;
  moved=true;points.set(e.pointerId,pt);
  const now=gesture();
  transform(prev.x,prev.y,now.d/prev.d,now.x-prev.x,now.y-prev.y)
 });
 stage.addEventListener('pointerup',e=>{
  if(!points.delete(e.pointerId))return;
  if(!points.size&&!moved&&hit!==null)details.show(hit)
 });
 for(const name of ['pointercancel','lostpointercapture'])stage.addEventListener(name,e=>{if(points.delete(e.pointerId))moved=true});
 stage.onwheel=e=>{e.preventDefault();const pt=local(e);transform(pt.x,pt.y,Math.exp(-e.deltaY*.002))};
 stage.onclick=e=>{if(e.detail===0&&!activePanel&&pick(e.target)!==null)details.show(pick(e.target))};
 stage.onkeydown=e=>{const i=pick(e.target);if(i!==null&&['Enter',' '].includes(e.key)){e.preventDefault();details.show(i)}}
}
