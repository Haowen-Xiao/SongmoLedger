// A plan contains only public tool names and literal filters. Never execute model code.
const toolLabels={review:'账本检查',ar:'待回款',ap:'待付款',late:'到期未结',missing:'已付未足额收票',profit:'项目毛利',rank:'客户毛利排名',contracts:'查合同',invoices:'查发票',whatif:'增加成本试算'};
const agentRules='只做查账意图解析。只输出 JSON 对象 {"tool":"工具名","keyword":"","period":"all","cost":""}。工具名与用途 '+JSON.stringify(toolLabels)+'。keyword 必须是问题中原样出现的单位、项目名称或单号，不含泛称。period 只允许 all、今年、去年、本月、上月或原文中的四位年份。仅 whatif 的 cost 是原文的新增成本数字字符串，可带万。不能执行修改、导出、猜测数据或回答其他问题。不支持时返回 {}。';
const sampleQuestions=['帮我检查账本','查采购合同','谁还没回款？','还有多少待付？','哪些款到期了？','已付款但没收齐发票','今年哪个客户利润最高？','各项目毛利'];
let agentSeq=0;
function agentInfo(){try{return JSON.parse(Phone.agentInfo?.()||'{}')}catch(e){return {}}}
function agentSettings(){
 if(!Phone.configure)return msg('请在安卓端配置 API，演示版只支持关键词查账');
 const cfg=agentInfo();
 panel('助手 API','<div class="panelBody"><p>查账与单据识别共用接口和密钥。支持 Chat Completions 和 Responses。每次发送前都会请你确认。</p><label>完整 HTTPS 接口地址</label><input type="url" id="agentURL" placeholder="https://…/v1/chat/completions"><label>查账与文字识别模型</label><input id="agentModel" placeholder="服务商提供的模型 ID"><label>图片和 PDF 视觉模型（可选）</label><input id="agentVision" placeholder="支持看图的模型 ID"><small>同一个模型支持看图时，可填相同名称。留空则先在手机提取文字，再交给文字模型。</small><label>API 密钥</label><input type="password" id="agentSecret" autocomplete="off" placeholder="'+(cfg.url?'已保存，同一接口留空沿用':'输入密钥')+'"><small>密钥通过系统密钥库加密保存，仅用于此接口，不随备份导出。请勿使用共享密钥。</small><small role="alert" id="configError"></small><button class="primary wide" id="saveConfig">保存配置</button>'+(cfg.url?'<button class="wide soft" id="resetConfig">移除配置</button>':'')+'</div>');
 $('agentURL').value=cfg.url||'';$('agentModel').value=cfg.model||'';$('agentVision').value=cfg.vision||'';
 $('agentURL').oninput=()=>{$('agentSecret').value='';$('agentSecret').placeholder=$('agentURL').value.trim()===cfg.url?'留空沿用原密钥':'接口已变更，请输入密钥'};
 const saveConfig=(url,model,key,vision="")=>{
  if(!Phone.configure(url,model,key,vision))return $('configError').textContent='请检查 HTTPS 完整路径、模型、密钥和系统密钥库';
  hidePanel(false);if(page.agent)render();else if($('apiState'))$('apiState').textContent=model?'已配置 · '+model:'未配置 · 仍可用关键词查账';
  msg(url?'已保存，查账和智能填写将使用此配置':'已移除')
 };
 $('saveConfig').onclick=()=>{
  const inputs=['agentURL','agentModel','agentSecret'].map(k=>$(k).value.trim());
  if(inputs[0]&&inputs[1]&&(inputs[2]||inputs[0]===cfg.url))saveConfig(...inputs,$('agentVision').value.trim());else $('configError').textContent='请填写完整的接口、模型和密钥'
 };
 if($('resetConfig'))$('resetConfig').onclick=()=>ask('trash','移除查账和识别 API？','仍然可以使用本机查账。','移除',()=>saveConfig('','',''))
}
function agentPage(){
 if(page.plan){
  try{page.answer=queryLedger(page.plan,page.question)}catch(e){page.answer=''}
 }
 const cfg=agentInfo(),native=!!Phone.configure;
 return head('松墨助手',cfg.url?'<button class="soft" onclick="agentSettings()">API 设置</button>':'')+
 '<section class="card queryBox"><div class="tag">'+(cfg.url?'AI 模型 · '+esc(cfg.model):'只读查账')+'</div><textarea id="question" oninput="questionChanged(this.value)" maxlength="400" rows="3" placeholder="例如，「书院」还有多少待回款？">'+esc(page.question||'')+'</textarea><div class="line"><button class="'+(cfg.url?'soft':'primary')+'" id="askLocal" onclick="runAgent(false)">关键词查账</button>'+(native?'<button class="'+(cfg.url?'primary':'soft')+'" id="askAI" onclick="runAgent(true)">'+(cfg.url?'问 AI':'配置 AI 接口')+'</button>':'')+'</div><small>'+(cfg.url?'关键词查账不联网。问 AI 会在确认后发送问题，金额由手机计算。':native?'关键词查账按固定规则匹配，不联网。用自然语言问 AI 需先配置 API。':'演示版按关键词查账。安卓端配置 API 后可问 AI。')+'</small></section>'+
 '<div id="answer" aria-live="polite">'+(page.answer||'')+'</div><h2>快捷查账 · 无需 API</h2><div class="questions">'+sampleQuestions.map((s,i)=>'<button onclick="sampleAsk('+i+')">'+s+'</button>').join('')+'</div><p class="hint">可输入单位、项目或合同全名。可用「」圈出关键词，请核对结果上方的范围。试算示例「书院网络升级增加成本 2 万，毛利还剩多少？」查询不修改账本。</p>'
}
function questionChanged(q){
 page.question=q;page.request=0;delete page.plan;page.answer='';$('answer').textContent=''
}
function sampleAsk(i){$('question').value=sampleQuestions[i];runAgent(false)}
function localPlan(q){
 const period=q.match(/今年|去年|本月|上月|(?:19|20)\d{2}(?=年)/)?.[0]||'all';
 const cost=q.match(/(?:增加|新增|再加|多花|追加|加上)(?:一笔|成本|支出|采购|费用|预算|\s)*(\d+(?:\.\d+)?\s*万?)/)?.[1]?.trim()||'';
 const tool=/检查账本|账本检查|经营概况|账本体检/.test(q)?'review':cost?'whatif':/到期|逾期/.test(q)?'late':/票/.test(q)&&/未|缺|没|催|差/.test(q)?'missing':/毛利|利润|盈利|赚/.test(q)?(/客户/.test(q)?'rank':'profit'):/待付|未付|应付|没付|欠供应商/.test(q)?'ap':/待回|待收|回款|应收|欠我|未收|没还/.test(q)?'ar':/发票/.test(q)?'invoices':/合同/.test(q)?'contracts':'';
 const matches=[...list(4),...list(6),...list(1),...list(5)].reduce((out,x)=>{out.push(x.name,x.code);return out},[]).filter(v=>v&&q.includes(v)).sort((a,b)=>b.length-a.length);
 return {tool,period,cost,keyword:q.match(/[「“](.+?)[」”]/)?.[1]||matches[0]||''}
}
function runAgent(cloud){
 const q=$('question').value.trim(),cfg=agentInfo();
 if(cloud&&!cfg.url){page.question=q;return agentSettings()}
 if(!q)return msg('先写下想查的问题');
 page.question=q;page.request=++agentSeq;delete page.plan;page.answer='';$('answer').textContent='';
 if(!cloud){agentResult(localPlan(q));$('question').blur();return}
 const id=page.request;
 ask('extra','发送这段问题？',cfg.url+'\n'+cfg.model+'\n\n'+q+'\n\n仅发送以上问题与固定的工具说明。请先去掉不想外发的信息。','确认发送',()=>{
  page.answer='';$('answer').textContent='正在解析问题…';
  Phone.plan(cfg.url,cfg.model,agentRules,q,id)
 })
}
function agentReply(id,raw){
 if(!page.agent||page.request!==id||!$('answer'))return;
 if(!raw){$('answer').textContent='连接失败，请检查 API 或改用关键词查账。';return}
 try{agentResult(JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')))}
 catch(e){$('answer').textContent='没有得到有效的查询指令，请换个问法。'}
}
function agentResult(plan,confirmed=false){
 try{
  const answer=queryLedger(plan,page.question);
  const generic=sampleQuestions.includes(page.question)||['待付款','待回款','查合同','查发票','账本检查','账本体检','经营概况','各项目毛利'].includes(page.question);
  if(!confirmed&&!plan.keyword&&!generic){
   const id=page.request;
   ask('info','按全部单位查询？','未指定或未能识别具体单位、项目或单号。将查询全部单位的「'+toolLabels[plan.tool]+'」。如需限定范围，请用「」圈出关键词。','查全部单位',()=>{if(page.agent&&page.request===id)agentResult(plan,true)});
   return
  }
  page.answer=answer;page.plan=plan
 }
 catch(e){page.answer='<section class="card">'+esc(e.message)+'</section>'}
 $('answer').innerHTML=page.answer
}
function queryLedger(plan,q){
 const {tool,keyword='',period='all',cost=''}=plan||{};
 const fail=m=>{throw Error(m||'暂不支持这个问题，请试试下方的常用查询。')};
 if(!Object.prototype.hasOwnProperty.call(toolLabels,tool)||typeof tool!=='string'||typeof keyword!=='string'||!q.includes(keyword)||typeof period!=='string'||typeof cost!=='string'||Object.keys(plan).some(k=>!['tool','keyword','period','cost'].includes(k)))fail();
 if(!/^(all|今年|去年|本月|上月|(?:19|20)\d{2})$/.test(period)||period!=='all'&&!q.includes(period))fail();
 if(!keyword&&localPlan(q).keyword)fail('没有确认查询对象，请使用关键词查账或写出完整名称。');
 if(tool==='review'){
  if(period!=='all'||keyword)fail('账本检查覆盖全部时间和单位，请使用单项查询筛选。');
  return ['late','missing','profit'].map(t=>'<details class="review"><summary>'+toolLabels[t]+' · 展开查看</summary>'+queryLedger({tool:t},q)+'</details>').join('')
 }
 if(/删除|清空|修改|新增合同|新增发票|导出|转账/.test(q))fail('只读助手不能代办此操作。');
 const now=new Date(),year=now.getFullYear(),month=now.getMonth()+1;
 const prefix=period==='all'?'':period==='今年'?String(year):period==='去年'?String(year-1):period==='本月'?today().slice(0,7):period==='上月'?new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7):period;
 const inRange=x=>!prefix||x.date?.startsWith(prefix);
 const match=x=>!!x&&(!keyword||[x.name,x.code].some(s=>s&&s.toLowerCase().includes(keyword.toLowerCase())));
 const scopedOrg=keyword&&list(4).some(x=>x.name===keyword);
 const scopedProject=keyword&&!scopedOrg&&list(6).some(p=>match(p));
 const projects=list(6).filter(p=>scopedProject?match(p):match(get(p.org)));
 const projectIds=new Set(projects.map(p=>p.id));
 const contractMatch=c=>!keyword||(scopedProject?linked(c.id,7).some(b=>projectIds.has(b.project)):scopedOrg?get(c.org).name===keyword:match(c)||match(get(c.org)));
 const side=/采购|进项/.test(q)&&!/销售|销项/.test(q)?'采购':/销售|销项/.test(q)&&!/采购|进项/.test(q)?'销售':'';
 const lines=[];
 const add=(x,label,v,sub='')=>lines.push({x,label,v,sub});
 let main='',basis='',amount=0;

 const balanceTool=['ar','ap'].includes(tool);
 if(['profit','rank','whatif'].includes(tool)||balanceTool&&scopedProject){
  basis='按立项日期 · 项目分摊，含杂费';
  const stats=projects.filter(inRange).map(projectStats);
  if(tool==='whatif'){
   if(!keyword||stats.length!==1)fail('试算需要指定一个项目，请写出完整项目名。');
   if(!/^\d{1,10}(?:\.\d{1,2})?\s*万?$/.test(cost)||!q.replace(/\s/g,'').includes(cost.replace(/\s/g,'')))fail('请写出新增金额，例如 2 万。');
   const s=stats[0],more=money(cost.replace(/万|\s/g,''))*(cost.includes('万')?10000:1);
   if(!Number.isSafeInteger(more)||more<=0||more>=1e12)fail('请核对试算金额');
   amount=s.profit-more;basis+=' · 新增 '+yuan(more)+'，不入账';
   add(s.p,s.p.name,amount,'原毛利 '+yuan(s.profit)+(s.income?' · 试算毛利率 '+(amount*100/s.income).toFixed(2)+'%':''))
  }else if(tool==='rank'){
   const groups=new Map();
   for(const s of stats)groups.set(s.p.org,(groups.get(s.p.org)||0)+s.profit);
   for(const [id,n] of groups){add(get(id),get(id).name,n,'客户名下项目合计');amount+=n}
  }else for(const s of stats){
   const n=tool==='ar'?s.ar:tool==='ap'?s.ap+s.owing:s.profit;
   if(!balanceTool||n){add(s.p,s.p.name,n,tool==='profit'?'毛利率 '+s.rate:get(s.p.org).name);amount+=n}
  }
  lines.sort((a,b)=>b.v-a.v);
  if(tool==='rank'&&lines.length){main=lines[0].label+' · '+yuan(lines[0].v);basis+=' · 合计 '+yuan(amount)}
 }else if(tool==='late'){
  basis='按约定结款日 · 含今天，无日期不计';
  let ar=0,ap=0;
  for(const item of homeStats({},scopedProject?projectIds:null).due){
   const c=item.x.t===1?item.x:get(item.x.contract);
   if(!c||!contractMatch(c)||prefix&&!item.d.startsWith(prefix))continue;
   const n=item.amount;
   if(c.side==='销售')ar+=n;else ap+=n;
   add(c,c.name,n,item.d+' · '+groupLabel(c))
  }
  if(!Number.isSafeInteger(ar)||!Number.isSafeInteger(ap))fail('请缩小查询范围');
  main='待回 '+yuan(ar)+' · 待付 '+yuan(ap)
 }else if(tool==='invoices'){
  basis='按开票日期 · '+side+'发票原额';
  for(const f of list(5))if(inRange(f)&&(!side||get(f.contract).side===side)&&(contractMatch(get(f.contract))||!scopedOrg&&!scopedProject&&match(f))){
   add(f,f.name,f.amount,get(f.contract).name);amount+=f.amount
  }
 }else{
  basis='按签订日期 · '+(tool==='contracts'?side:'')+'整份合同，每份只计一次';
  for(const c of list(1)){
   if(!contractMatch(c)||!inRange(c)||tool==='contracts'&&side&&side!==c.side||tool==='ar'&&c.side!=='销售'||['ap','missing'].includes(tool)&&c.side!=='采购')continue;
   const billed=sum(linked(c.id,5)),n=tool==='missing'?paid(c)-billed:tool==='contracts'?c.amount:left(c);
   if(n<=0)continue;
   add(c,c.name,n,tool==='missing'?'已付 '+yuan(paid(c))+' · 已收票 '+yuan(billed):get(c.org).name+' · '+c.side);amount+=n
  }
  if(tool==='ap'&&!keyword){
   for(const r of list(10).filter(inRange)){const n=r.amount-(r.settled||0);if(n){add(r,r.name,n,'杂费');amount+=n}}
   basis+='，杂费按发生日期'
  }
  if(tool==='missing')basis+=' · 按已付款减已收票，仅供核对'
 }
 if(!Number.isSafeInteger(amount)||lines.some(r=>!Number.isSafeInteger(r.v)))fail('金额超过精确计算范围，请缩小查询范围');
 const scope=(keyword?'包含「'+keyword+'」':'全部单位')+' · '+(prefix||'全部时间');
 const summary=lines.length?(main||yuan(amount)):'没有匹配记录';
 return '<section class="card agentResult"><small>'+esc(scope)+'</small><h2>'+toolLabels[tool]+' · '+lines.length+' 项</h2><strong>'+esc(summary)+'</strong><small>'+esc(basis)+'</small></section>'+lines.slice(0,50).map(({x,label,v,sub})=>'<button class="row" onclick="detail(\''+x.id+'\')"><div class="line"><span>'+esc(label)+'</span><b class="money">'+yuan(v)+'</b></div><small>'+esc(sub)+'</small></button>').join('')+(lines.length>50?'<small>合计包含全部结果，列出前 50 项。</small>':'')
}
