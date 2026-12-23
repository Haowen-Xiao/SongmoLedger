// Suggestions are never ledger rows. Use only the fields exposed by the target form.
const smartTypes=[1,5,3,4,6,10];
let smart=null;
function numericSpeech(s){
 if(/^\d+(?:\.\d+)?万?$/.test(s))return Number(s.replace('万',''))*(s.endsWith('万')?10000:1);
 let total=0,part=0,n=0;
 for(const c of s.replace(/两/g,'二')){
  const k='零一二三四五六七八九'.indexOf(c);
  if(k>=0)n=n*10+k;
  else if(c==='万'){total+=(part+n)*10000;n=part=0}
  else if('十百千'.includes(c)){part+=(n||1)*({十:10,百:100,千:1000})[c];n=0}
  else return NaN
 }
 return total+part+n
}
function localFields(t,source){
 const text=source.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').replace(/[ \t]/g,'');
 const grab=re=>text.match(re)?.[1]?.trim()||'';
 let result={};
 const number='([0-9]+(?:[.]\\d{1,2})?万?|[零一二三四五六七八九十百千万两]+)(?![0-9年月日])';
 const cash=re=>grab(new RegExp('(?:'+re+')[\\s:是为人民币￥¥]*'+number));
 const amount=t===4?cash('信用额度'):t===6?'':(t===5?cash('价税合计(?:\\(小写\\))?|小写\\)?|含税金额|发票金额'):cash('合同总金额|合同总价|合同金额|总价|总金额|报销金额'))||
 (t===3?cash('实收|实付|收款|付款|收到|支付'):null)||cash('金额|合计|共计|¥|价值')||grab(new RegExp(number+'(?:元|块钱)'));
 if(amount&&numericSpeech(amount)>0)result[t===4?'limit':'amount']=numericSpeech(amount).toFixed(2);
 const code=grab(/合同(?:编号|号码|号)[\s:为是]*([A-Za-z0-9][A-Za-z0-9_./-]*)/);
 const inv=grab(/发票(?:号码|编号|号)[\s:是为]*([0-9A-Za-z-]{4,32})/);
 const d='((?:20\\d\\d[年./-])?\\d{1,2}[月./-]\\d{1,2}日?|今天|昨天|明天)';
 function date(label){
  const raw=grab(new RegExp('(?:'+label+')[\\s:为是在]*'+d));
  if(!raw)return '';
  if(['今天','昨天','明天'].includes(raw)){
   const x=new Date(today());x.setUTCDate(x.getUTCDate()+({今天:0,昨天:-1,明天:1})[raw]);return x.toISOString().slice(0,10)
  }
  const parts=raw.match(/\d+/g);if(parts.length===2)parts.unshift(today().slice(0,4));
  return parts.map(n=>n.padStart(2,'0')).join('-')
 }
 result.date=date(({1:'签订日期|签约日期|签订时间|签订|签约',5:'开票日期|开票时间',6:'立项日期',3:'收款日期|付款日期|交易日期'})[t]||'发生日期')||date('^|(?:^|,|\\n)日期');
 const capture=label=>grab(new RegExp('(?:'+label+')[\\s:为是叫]*([^,。;\\n:]{2,60}?)(?=合同编号|金额|总价|编号|签订日期|开票日期|,|。|;|\\n|$)'));
 if(t===1){
  result.code=code;result.name=capture('合同名称|合同名叫|合同叫')||grab(/(?:^|\n)([^,。\n]{2,25}合同)(?:$|\n|,)/);
  const buy=/采购|进货|买入|买了/.test(text),sell=/销售|卖给|售出/.test(text);
  if(buy!==sell)result.side=buy?'采购':'销售';
 }
 if(t===5){result.name=inv;result.detail=capture('发票内容|开票内容')}
 if(t===3)result.ref=grab(/(?:银行)?流水号[:为是]*([A-Za-z0-9-]+)/);
 if(t===4){result.name=capture('单位名称|公司名称|客户名称|供应商名称')||grab(/([^,。\n:]{2,45}有限公司)/);result.role=/供应商/.test(text)?(/客户/.test(text)?'客户及供应商':'供应商'):/客户/.test(text)?'客户':''}
 if(t===6){result.name=capture('项目名称|项目叫');result.code=grab(/项目编号[:为是]*([\w.-]+)/)}
 if(t===10){result.name=capture('杂费名称|费用名称|报销项目');result.category=grab(/(运费|差旅|人工|服务费|报销)/);result.payee=capture('收款人')}
 const match=(items,key)=>items.filter(x=>x[key]?.length>=2&&text.includes(x[key].replace(/\s/g,'')));
 const orgs=match(list(4),'name'),contracts=code?list(1).filter(x=>x.code===code):match(list(1),'name');
 if(orgs.length===1)result.org=orgs[0].name;
 if(contracts.length===1)result.contract=contracts[0].code||contracts[0].name;
 return result
}
function smartSchema(t){
 return Object.assign({},...fields[t].filter(([k])=>!['person','tel','note','project','device','paidOn','settled'].includes(k)&&!(t===10&&k==='due')).map(([k,l,ty=''])=>({[k]:k==='contract'?'合同编号或全名':k==='org'?'往来单位全名':l+(ty.includes('/')?' '+ty:'')})))
}
function validHints(t,obj){
 const hints={},allowed=smartSchema(t);
 for(const [k,,ty=''] of fields[t]){
  if(!allowed[k]||typeof obj[k]!=='string'&&typeof obj[k]!=='number')continue;
  let v=String(obj[k]).trim();
  if(!v||v.length>300||ty.includes('/')&&!ty.split('/').includes(v))continue;
  if(ty.startsWith('date')&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))continue;
  if(isMoney(k)){try{if(!money(v))continue}catch(e){continue}}
  if(k==='org'||k==='contract'){
   const a=list(k==='org'?4:1).filter(x=>x.name===v||k==='contract'&&x.code===v);
   if(a.length!==1)continue;
   v=a[0].id
  }
  if(page.form){
   const el=$('f_'+k);
   if(!el||el.type==='hidden'||el.disabled||el.tagName==='SELECT'&&![...el.options].some(o=>o.value===v))continue
  }
  hints[k]=v
 }
 return hints
}
const importLabels={1:'合同',5:'发票',3:'收付款',6:'项目',4:'往来单位',10:'项目杂费'};
const importExamples={
 1:'今天签订采购合同，合同名称机房设备采购，合同编号 CG-01，金额三万五千元，12月28日付款。',
 5:'发票号码 00123456，开票日期今天，价税合计 3500 元，合同编号 CG-01。',
 3:'今天收到 8000 元，合同编号 XS-02，流水号 0123456。',
 4:'单位名称星辰公司，供应商，信用额度五万元。',
 6:'项目名称机房改造，客户星辰公司，项目编号 XM-01，立项日期今天。',
 10:'杂费名称设备运费，金额 300 元，收款人张三，发生日期今天。'
};
let pendingTarget=null;
function attachmentReady(f){
 smartStop();
 const target=pendingTarget;pendingTarget=null;
 if(!f)return msg('未收到可读文件，请先下载原件并分享文件');
 if(target)edit(target.t,target.id);
 if(!page.form){Phone.discard(f.id);return}
 addFile(f);(page.importIds||(page.importIds=[])).push(f.id);
 $('files').scrollIntoView({block:'center'});msg('已添加'+fileAction()+'，保存记录后生效')
}
function rejectIncoming(){Phone.acceptShare(false)}
function shareTarget(expense){
 hidePanel(false);
 panel(expense?'选择杂费所属项目':'附件加到哪条记录？','<div class="lookup"><input id="findRecord" placeholder="搜索名称、编号或单位"></div><div class="panelBody choices" id="records"></div>','sheet',rejectIncoming);
 const items=data.filter(x=>expense?x.t===6:smartTypes.includes(x.t));
 function filter(){
  const q=$('findRecord').value.trim().toLowerCase();
  const box=$('records');box.innerHTML='';
  let count=0;
  for(const x of items){
   const sub=[importLabels[x.t],x.code,get(x.org)?.name,get(x.project)?.name,x.date].filter(Boolean).join(' · ');
   if(!(title(x)+' '+sub).toLowerCase().includes(q))continue;
   if(++count>50){box.insertAdjacentHTML('beforeend','<small>仅显示前 50 条，请继续搜索</small>');break}
   const btn=document.createElement('button');
   btn.innerHTML='<span>'+esc(title(x))+'<small>'+esc(sub)+'</small></span>'+glyph('next');
   btn.onclick=()=>{
    hidePanel(false);
    if(expense){edit(10,'',{project:x.id});beginShare(10)}
    else acceptAttachment(x)
   };box.appendChild(btn)
  }
  if(!count)box.innerHTML='<small>暂无匹配记录</small>'
 }
 $('findRecord').oninput=filter;filter()
}
function acceptAttachment(target=null){
 hidePanel(false);pendingTarget=target;smartWait('正在接收原件…');Phone.attachShare()
}
function beginShare(t){
 hidePanel(false);
 if(!page.form)edit(t,'',{date:''});
 if(page.form!==t){rejectIncoming();return}
 smart={t,text:smart?.text||'',file:null};
 smartWait('正在读取'+importLabels[t]+'…');Phone.acceptShare(true)
}
function offerImport(hasFile=true){
 if(smart?.voice){rejectIncoming();return msg('请先结束听写')}
 if(page.recovery){rejectIncoming();return msg("请先恢复账本")}
 const resume=!!$('smartText')&&!smart?.file;
 if(!$('mask').hidden||activePanel&&!resume&&!$('wechatOpen')){
  rejectIncoming();return msg('请关闭当前弹窗后再分享')
 }
 if(resume)smart.text=$('smartText').value;
 if(activePanel)hidePanel(false);
 const types=page.form?(smartTypes.includes(page.form)&&!draft.id?[page.form]:[]):[1,5,3,6,4,10];
 if(!hasFile&&!types.length){rejectIncoming();smart=null;return msg('文字请在新建表单中导入')}
 const blocked=t=>!page.form&&((t===1||t===6)&&!list(4).length?'需要先建单位':[3,5].includes(t)&&!list(1).length?'需要先建合同':t===10&&!list(6).length?'需要先建项目':'');
 const attach=page.form?'仅添加'+fileAction():'作为已有记录的附件';
 panel('这份内容怎么导入？','<div class="panelBody shareChoices">'+
  (types.length?'<small>'+(page.form?'保留当前表单，先核对再填入':'选择要新建的类型，选好后再识别')+'</small><div class="shareGrid">'+types.map(t=>'<button data-new="'+t+'" '+(blocked(t)?'disabled':'')+'>'+glyph(({1:'agreement',5:'bill',3:'cash',6:'folder',4:'org',10:'extra'})[t])+'<span>'+(page.form?'填入当前':'新建')+(t===3&&!page.form?'已结清计划':importLabels[t])+(blocked(t)?'<small>'+blocked(t)+'</small>':'')+'</span></button>').join('')+'</div>':'')+
  (hasFile?'<button id="shareFile" class="sourceRow">'+glyph('clip')+'<span>'+esc(attach)+'<small>保留原文件，不识别文字</small></span>'+glyph('next')+'</button>':'')+'</div>','sheet',()=>{rejectIncoming();if(resume)smartPanel();else smart=null});
 document.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>{
  const t=Number(b.dataset.new);
  if(t===10&&!page.form)shareTarget(true);else beginShare(t)
 });
 if(hasFile)$('shareFile').onclick=()=>{smart=null;if(page.form)acceptAttachment();else shareTarget(false)}
}
function startSmart(upload=false){
 smart={t:page.form,text:page.smartText||'',file:null};if(upload)sourceMenu(true,true);else smartPanel()
}
function sourceMenu(scan,direct=false){
 if(activePanel)hidePanel(false);
 const back=()=>{if(scan&&!direct)smartPanel();else smart=null};
 panel(scan?'从哪里识别？':'从哪里添加'+fileAction()+'？','<div class="panelBody">'+
 [['gallery','M3 4H21V20H3Z M3 16L9 10L15 16L18 13L21 16 M16 8H17','手机图库','选择照片或截图'],
 ['storage','M3 6H10L12 8H21V20H3Z M3 11H21','文件系统',scan?'PDF、DOCX、TXT 或图片':'选择手机中的文件'],
 ['wx','M3 4H18V15H9L5 18V15H3Z M18 9H22V20H19V22L16 20H11V15','微信聊天','打开微信，选择文件后分享回台账']].map(([id,path,name,hint])=>'<button class="sourceRow" id="'+id+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+path+'"/></svg><span>'+name+'<small>'+hint+'</small></span>'+glyph('next')+'</button>').join('')+'</div>','sheet',back);
 const pickFrom=n=>{hidePanel(false);if(scan)smartWait('正在读取单据…');else busy(true);Phone.pick(n)};
 $('gallery').onclick=()=>pickFrom(scan?5:6);
 $('storage').onclick=()=>pickFrom(scan?4:1);
 $('wx').onclick=()=>{
  hidePanel(false);
  panel('从微信聊天导入','<div class="panelBody intake"><p>1　打开聊天里的文件，等待下载完成。</p><p>2　点右上角「…」，选「用其他应用打开」或「分享」，选择松墨账簿。</p><p>3　回到台账后，选择导入用途。</p><small id="wxStatus">只接收你分享的内容。若微信没有分享菜单，可先保存到手机再选择文件。</small></div><div class="sheetFoot line"><button id="wxBack">其他来源</button><button class="smartMain" id="wechatOpen">打开微信</button></div>','sheet',back);
  $('wxBack').onclick=()=>sourceMenu(scan,direct);
  $('wechatOpen').onclick=()=>Phone.wechat()
 }
}
function wechatMissing(){
 if($('wxStatus')){$('wxStatus').textContent='未找到微信，请使用图库或文件系统。';$('wxStatus').className='warn'}
}
function smartWait(label){
 if(activePanel)hidePanel(false);busy(true);$('mask').firstElementChild.textContent=label
}
function smartStop(){busy(false);$('mask').firstElementChild.textContent='正在处理文件…'}
function smartError(s){smartStop();if(smart)smartPanel(s==='已取消选择'?'':s)}
let voiceSequence=0;
function voiceUpdate(id,phase,text){
 if(!smart||smart.voice!==id||!$('smartText'))return;
 const pending=['starting','recording','decoding'].includes(phase);
 $('voiceNote').textContent=text;
 $('voiceNote').className=phase==='error'||phase==='denied'?'warn':'';
 $('micSettings').hidden=phase!=='denied';
 $('voice').disabled=phase==='starting'||phase==='decoding';
 $('voice').textContent=phase==='recording'?'完成听写':phase==='decoding'?'识别中…':'语音输入';
 $('voice').classList.toggle('recording',phase==='recording');
 $('readDoc').disabled=!pending&&!!smart.file;
 $('readDoc').textContent=pending?'取消听写':'导入识别';
 $('smartText').readOnly=pending;
 $('aiOpen').disabled=pending;
 if(pending){$('parseLocal').disabled=true;return}
 smart.voice=0;
 if(phase==='done'){
  const length=$('smartText').value.length;
  smartDictate(text);
  $('voiceNote').textContent=length+text.length+(length?1:0)>24000?'已达到字数上限，请核对结尾是否完整':'已填入听写文字，请核对金额、日期和名称。';
  $('smartText').scrollTop=$('smartText').scrollHeight
 }else $('smartText').oninput()
}
function cancelVoice(){
 if(!smart?.voice)return;
 const id=smart.voice;
 Phone.cancelVoice(id);voiceUpdate(id,'cancelled','已取消听写')
}
function smartDictate(s){if($('smartText')){$('smartText').value=($('smartText').value+' '+s).trim().slice(0,24000);$('smartText').oninput()}}
function smartResult(file,text,deferred=false){
 smartStop();if(!smart)return;
 smart.file=file;smart.text=(smart.text+'\n'+text).trim().slice(0,24000);
 smart.visual=!!(file&&(deferred||/^(image\/|application\/pdf)/i.test(file.type)||/\.(png|jpe?g|bmp|pdf|webp|heic|heif)$/i.test(file.name)));
 smart.deferred=deferred;
 if(savedModel()&&(deferred||text.trim()))return cloudPanel();
 if(file&&text.trim())return reviewDocument();
 smartPanel(!text?'未提取到文字，可手填或仅附上原件。':'')
}
function reviewDocument(){
 const report=documentFields(smart.t,smart.text);
 smartReview(report.values,report)
}
function smartPanel(warning=''){
 const s=smart,configured=savedModel();
 s.request=false;
 if(activePanel)hidePanel(false);
 panel('智能填写'+importLabels[s.t],'<div class="panelBody intake"><small>输入描述，或从图片和文件提取文字。</small>'+
 '<textarea id="smartText" maxlength="24000" rows="5" placeholder="试着说：'+importExamples[s.t]+'">'+esc(s.text)+'</textarea>'+
 '<div class="twos"><button id="voice">语音输入</button><button id="readDoc" '+(s.file?'disabled':'')+'>导入识别</button></div>'+
 (s.file?'<div class="fileHint">'+esc(s.file.name)+' · 原件将随表单保存</div>':'')+
 '<small id="voiceNote" role="status">'+(Phone.finishVoice?'普通话离线听写，最长 60 秒。说完点「完成听写」，录音不保存、不上传。':'语音输入请使用安卓应用。')+'</small><button id="micSettings" hidden>打开应用权限设置</button>'+
 '<small>支持图片、PDF 前 3 页及末页、DOCX 正文和 TXT。</small>'+
 (warning?'<p class="warn">'+esc(warning)+'</p>':'')+
 (configured?'<button id="parseLocal">仅在本机提取</button>':'<button id="aiOpen">临时使用云端 AI 提取 ›</button><small>在设置中配置助手 API 后，优先使用 AI 识别。</small>')+'</div>'+
 '<div class="sheetFoot">'+(configured?'<button class="smartMain" id="aiOpen">用 AI 识别并核对</button>':'<button class="smartMain" id="parseLocal">本机提取并核对</button>')+'</div>');
 activePanel.cancel=()=>{cancelVoice();page.smartText=$('smartText')?.value??s.text;if(s.file)Phone.discard(s.file.id);smart=null};
 const sync=()=>{s.text=$('smartText').value.trim()};
 const refresh=()=>{$('parseLocal').disabled=!s.file&&!$('smartText').value.trim();s.text=$('smartText').value};
 $('smartText').oninput=refresh;refresh();
 $('voice').disabled=!Phone.finishVoice;
 $('micSettings').onclick=()=>Phone.micSettings();
 $('voice').onclick=()=>{
  if(s.voice){Phone.finishVoice(s.voice);voiceUpdate(s.voice,'decoding','正在结束录音…');return}
  if($('smartText').value.length>=24000)return msg('已达到字数上限，请先删减文字');
  $('smartText').blur();s.voice=++voiceSequence;
  voiceUpdate(s.voice,'starting','正在准备麦克风，请等待听写开始…');
  Phone.listen(s.voice)
 };
 $('readDoc').onclick=()=>{if(s.voice)return cancelVoice();sync();sourceMenu(true)};
 $('parseLocal').onclick=()=>{sync();useLocal()};
 $('aiOpen').onclick=()=>{sync();cloudPanel()}
}
function savedModel(){
 const cfg=typeof agentInfo==='function'?agentInfo():{};
 return cfg.url&&cfg.model&&Phone.extractSaved?cfg:null
}
function localScanReady(id,text){
 smartStop();
 if(!smart||smart.file?.id!==id)return;
 smart.deferred=false;smart.text=[smart.text,text].filter(Boolean).join('\n').slice(0,24000);
 if(!text)return smartPanel('未识别到文字，可补充描述或仅添加原件。');
 reviewDocument()
}
function useLocal(){
 if(smart.deferred){
  const f=smart.file;
  smartWait('正在本机识别…');Phone.scanLocal(f.id,f.name,f.type);return
 }
 if(smart.file)reviewDocument();else smartReview(localFields(smart.t,smart.text))
}
function cloudPanel(){
 const cfg=savedModel();
 if(!cfg)return manualCloud();
 const s=smart,f=s.file;
 const visual=!!(cfg.vision&&s.visual&&f);
 const model=visual?cfg.vision:cfg.model;
 const pdf=visual&&(f.type==='application/pdf'||/\.pdf$/i.test(f.name));
 const scope=visual?(pdf?'PDF 前 3 页及末页的图片，最多 4 页':'所选图片的完整画面'):'下方可编辑文字';
 if(!visual&&!s.text)return smartPanel('未提取到文字。请补充描述，或在设置中配置视觉模型后重新导入。');
 if(activePanel)hidePanel(false);
 panel('AI 识别'+importLabels[s.t],'<div class="panelBody intake"><section class="scanSummary"><b>'+esc(model)+'</b><small>'+esc(new URL(cfg.url).host)+'</small></section>'+
  (f?'<div class="fileHint">'+esc(f.name)+'</div>':'')+
  '<p>将发送'+scope+(visual?'、下方补充说明':'')+'和本表单的字段要求。</p>'+
  (visual?'<small class="warn">画面中的印章、账号等也会发送。删除下方文字不会遮挡图片。</small>':'<small>不发送原件。可先删除敏感文字。</small>')+
  '<label for="aiText">'+(visual?'补充说明（可选）':'发送内容')+'</label><textarea id="aiText" maxlength="24000" rows="'+(visual?2:4)+'">'+esc(s.text)+'</textarea>'+
  '<small>不会发送其他账本记录。服务商可能留存数据或收费，结果须核对后才能填入。</small><button id="onlyLocal">仅在本机提取</button></div>'+
  '<div class="sheetFoot line"><button id="aiCancel">返回</button><button class="smartMain" id="aiSend">确认发送并识别</button></div>','sheet',()=>smartPanel());
 const sync=()=>{s.text=$('aiText').value.trim()};
 $('aiCancel').onclick=()=>{sync();smartPanel()};
 $('onlyLocal').onclick=()=>{sync();useLocal()};
 $('aiSend').onclick=()=>{
  sync();if(!visual&&!s.text)return msg('请先输入文字');
  s.request=true;
  smartWait('正在提取'+importLabels[s.t]+'字段…');
  Phone.extractSaved(cfg.url,model,extractionPrompt(s.t,visual),s.text,visual?f.id:'',pdf)
 }
}
function manualCloud(){
 if(!smart.text)return smartPanel('请先输入或识别文字');
 if(activePanel)hidePanel(false);
 panel('云端 AI 提取','<div class="panelBody intake"><small>使用兼容 OpenAI Chat Completions 或 Responses 的 HTTPS 接口。只填写你信任的服务。密钥仅用于本次请求，请勿发到聊天中。</small>'+
 '<label>完整接口地址</label><input id="endpoint" placeholder="https://…/v1/chat/completions">'+
 '<label>模型名称</label><input id="modelName"><label>API 密钥</label><input id="tokenKey" type="password" autocomplete="off">'+
 '<label>将发送以下文字和'+kinds[smart.t]+'字段说明，可删去敏感内容</label><textarea id="toSend" rows="5">'+esc(smart.text)+'</textarea><small class="warn" id="aiWarning"></small></div>'+
 '<div class="sheetFoot line"><button id="aiCancel">返回</button><button class="smartMain" id="aiSend">核对发送</button></div>','sheet',()=>smartPanel());
 $('endpoint').oninput=()=>{$('tokenKey').value=''};
 $('aiCancel').onclick=()=>{hidePanel(false);smartPanel()};
 $('aiSend').onclick=()=>{
  const url=$('endpoint').value.trim(),model=$('modelName').value.trim(),key=$('tokenKey').value.trim(),text=$('toSend').value.trim();
  if(!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?\/[\w./-]+$/.test(url)||!model||!key||!text)return $('aiWarning').textContent='请填写完整的 HTTPS 接口、模型、密钥和文字';
  hidePanel(false);
  ask('info','确认发送至 '+new URL(url).host+'？','将发送 '+text.length+' 字及字段说明，服务商可能留存数据或收费。不会发送附件和其他台账记录。','确认发送',()=>{
   smart.request=true;smart.text=text;smartWait('正在等待云端 AI…');Phone.extract(url,key,model,extractionPrompt(smart.t,false),text)
  },cloudPanel)
 }
}
function smartAnswer(answer){
 if(!smart?.request)return;
 smart.request=false;smartStop();
 try{
  const result=JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\x60{3}\s*$/,''));
  const values=result.fields??result,t=smart.t;
  if(!values||typeof values!=='object'||Array.isArray(values))throw Error();
  const notes=Array.isArray(result.warnings)?result.warnings.filter(v=>typeof v==='string').slice(0,4).map(v=>v.slice(0,160)):[];
  const evidence={},review=[];
  for(const k of Object.keys(smartSchema(t))){
   if(typeof result.evidence?.[k]==='string')evidence[k]=result.evidence[k].slice(0,90);
   if(smart.file&&!evidence[k])review.push(k);
   if(isMoney(k)&&typeof values[k]==='string'){
    const v=values[k].trim().replace(/^[¥￥]\s*/,'').replace(/元$/,'');
    if(/^(?:\d+|\d{1,3}(?:[,，]\d{3})+)(?:\.\d{1,2})?$/.test(v))values[k]=v.replace(/[,，]/g,'');
    else delete values[k]
   }
   if((k==='name'&&t===5||k==='ref'||k==='code')&&typeof values[k]==='number'){delete values[k];notes.push('号码未按文本返回，请核对前导零。')}
  }
  const hints=validHints(t,values);
  for(const k of ['contract','org'])if(typeof values[k]==='string'&&!hints[k]&&$('f_'+k)?.type!=='hidden')
   notes.push('「'+values[k].slice(0,65)+'」未唯一匹配，请手动选择。');
  if(!Object.keys(hints).length&&!notes.length)return smartPanel('AI 未找到可填写字段。可补充说明、更换模型或改用本机提取。');
  const missing=documentRules[t].keys.filter(k=>!hints[k]&&$('f_'+k)?.type!=='hidden'&&['amount','date','contract','org','name'].includes(k));
  smartReview(values,{kind:'AI · '+importLabels[t],evidence,missing,notes,review,ai:true})
 }catch(e){smartPanel('模型未返回可用字段，请重试或改用本机提取')}
}
function smartReview(obj,report=null){
 const {t,file}=smart,hints=validHints(t,obj);
 const options=fields[t].filter(([k])=>hints[k]!==undefined);
 
 if(activePanel)hidePanel(false);
 const caption=k=>fields[t].find(a=>a[0]===k)?.[1]||k;
 const info=report?'<div class="scanSummary"><b>'+esc(report.kind)+' · 匹配 '+options.length+' 项</b>'+
  (report.missing.length?'<small>需补充或核对 '+esc(report.missing.map(caption).join('、'))+'</small>':'')+
  report.notes.map(n=>'<small class="warn">'+esc(n)+'</small>').join('')+'</div>':'';
 panel('核对'+kinds[t]+'字段','<div class="panelBody intake">'+info+'<small>勾选要填入的内容。请核对'+({1:'金额、方向和日期',5:'关联合同、金额和开票日期',4:'单位名称和类型',6:'客户和立项日期',3:'关联合同、金额和日期',10:'金额和收款人'})[t]+'，其余字段可在表单补充。</small>'+
 options.map(([k,l])=>{
  const el=page.form&&$('f_'+k),v=hints[k],replace=el&&el.value&&!(k==='date'&&report&&!draft.id&&el.value===today()&&draft.date===today())&&(isMoney(k)?el.value.replace(/,/g,'')!==v.replace(/,/g,''):el.value!==v)&&(draft[k]||el.value!==el.options?.[0]?.value);
  return '<label class="smartRow"><input type="checkbox" data-fill="'+k+'" '+(replace||report?.review?.includes(k)?'':'checked')+'><span>'+l+(replace?' · 替换已有值':report?.review?.includes(k)?' · 请核实':'')+'<b>'+esc(['org','contract'].includes(k)?title(get(v)):isMoney(k)?groupedAmount(plainAmount(v)):v)+'</b>'+(report?.evidence[k]?'<small class="scanSource">'+(report.ai?'模型摘录':'原文')+' · '+esc(report.evidence[k].slice(0,90))+'</small>':'')+'</span></label>'
 }).join('')+
 (!options.length?'<p>没有可靠的匹配项，可返回补充文字或手动填写。</p>':'')+
 (file?'<div class="fileHint">'+fileAction(t)+' · '+esc(file.name)+'</div>':'')+
 '</div><div class="sheetFoot line"><button id="smartReturn">'+(report?.ai?'重新识别':report?'核对原文':'返回')+'</button><button id="smartApply" class="smartMain">填入表单</button></div>','sheet',()=>smartPanel());
 $('smartReturn').onclick=()=>{hidePanel(false);smartPanel()};
 const update=()=>{
  const n=document.querySelectorAll('[data-fill]:checked').length;
  $('smartApply').disabled=!file&&!n;
  $('smartApply').textContent=n?'填入 '+n+' 项':file?'仅添加'+fileAction(t):'填入表单'
 };
 document.querySelectorAll('[data-fill]').forEach(b=>b.onchange=update);update();
 $('smartApply').onclick=()=>{
  const keys=Array.from(document.querySelectorAll('[data-fill]:checked'),b=>b.dataset.fill);
  if(!keys.length&&!file)return;
  hidePanel(false);
  if(page.form!==t)return;
  for(const k of keys){
   const el=$('f_'+k);if(!el||el.type==='hidden')continue;
   el.value=hints[k];el.dispatchEvent(new Event('change'));el.dispatchEvent(new Event('input'))
  }
  if(file){addFile(file);(page.importIds||(page.importIds=[])).push(file.id)}
  delete page.smartText;smart=null;msg((keys.length?'已填入 '+keys.length+' 项':'已添加'+fileAction(t))+'，请核对后再保存')
 }
}
