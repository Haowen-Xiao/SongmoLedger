const settingsIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/></svg>';
function preference(icon,name,help,action,id=''){
 return '<button class="preference" onclick="'+action+'">'+glyph(icon)+'<span>'+name+'<small'+(id?' id="'+id+'"':'')+'>'+help+'</small></span>'+glyph('next')+'</button>'
}
function settingsPage(){
 return head('设置')+'<h2>账本安全</h2><section class="card prefs">'+
 preference('backup','数据与备份','备份账本、恢复数据或找回误删记录','go({backup:true})')+
 (Phone.changeLock?preference('check','应用锁',lockLabel(),'lockPrompt()','lockState'):'')+
 '</section><h2>使用偏好</h2><section class="card prefs">'+
 (Phone.checkUpdate?preference('info','检查更新',esc(versionLabel()),'checkVersion(true)','versionState'):'')+
 preference('layout','页面排版',document.documentElement.classList.contains('compact')?'紧凑':'标准','layoutOptions()','layoutState')+
 preference('extra','松墨助手 · API',agentInfo().model?'已配置 · '+esc(agentInfo().model):'未配置 · 仍可用关键词查账','agentSettings()','apiState')+
 preference('agreement','使用说明与许可','记账方法、版本信息与开源声明','go({ledgerHelp:true})')+
 '</section><p class="hint">新建合同、收付款、发票、杂费时自动检查疑似重复记录。发票号码仍需唯一。</p>'
}
function lockLabel(){return Phone.lockedMode()?'已开启 · 切到后台后锁定':'未开启 · 使用系统身份验证'}
function refreshGate(){if($('lockState'))$('lockState').textContent=lockLabel()}
function lockPrompt(){
 ask('check',Phone.lockedMode()?'关闭应用锁？':'开启应用锁？','使用系统强生物识别或锁屏密码。旧系统使用锁屏密码。开启后限制截屏，离开应用后返回需再次验证。不会加密本机账本。','验证身份',()=>Phone.changeLock())
}
function chooseBackup(){
 if(!Phone.secureExport)return pick(2);
 panel('选择备份方式','<div class="panelBody choices copyOptions">'+
 '<button onclick="hidePanel(false);passwordPanel(true)"><span>加密备份 <em>推荐</em><small>打开文件需要密码。忘记密码无法找回。</small></span>'+glyph('next')+'</button>'+
 '<button onclick="hidePanel(false);pick(2)"><span>普通备份 <small>保存为 ZIP，拿到文件的人都能查看内容。</small></span>'+glyph('next')+'</button></div>')
}
function passwordPanel(create){
 busy(false);
 panel(create?'设置备份密码':'解锁加密备份','<div class="panelBody"><p>'+(create?'至少 10 位，建议使用长且独立的密码。密码不会保存，忘记后无法找回。':'输入导出时设置的密码。')+'</p><label>备份密码</label><input autocomplete="off" type="password" id="passA" maxlength="256">'+(create?'<label>再次输入</label><input autocomplete="off" type="password" id="passB" maxlength="256">':'')+'<small id="passError" role="alert"></small><button id="passOK" class="wide primary">'+(create?'选择保存位置':'解锁并检查')+'</button></div>','sheet',()=>{if(!create)Phone.cancelUnlock()});
 $('passOK').onclick=()=>{
  const a=$('passA').value;
  if(!a||create&&a.trim().length<10)return $('passError').textContent='密码至少需要 10 位';
  if(create&&a!==$('passB').value)return $('passError').textContent='两次输入不一致';
  hidePanel(false);busy(true);if(create)Phone.secureExport(a);else Phone.unlockBackup(a)
 }
}
function trialReady(){
 busy(false);
 try{
  const sample=readLedger(JSON.parse(Phone.restored())),map=new Map(sample.map(r=>[r.id,r])),names=new Map();
  for(const r of sample)for(const f of r.files)names.set(f.id,f);
  const changed=sample.filter(r=>get(r.id)&&JSON.stringify(get(r.id))!==JSON.stringify(r)).length;
  const extra=sample.filter(r=>!get(r.id)).length,missing=data.filter(r=>!map.has(r.id)).length;
  const totals=[6,1,5,3,10,4].map(t=>kinds[t]+' '+sample.filter(r=>r.t===t).length).join(' · ');
  const diff=page.recovery?'当前账本不可读，无法比较。':'仅备份有 '+extra+' 条 · 仅本机有 '+missing+' 条 · 内容不同 '+changed+' 条';
  panel('预览备份','<div class="panelBody trial"><section class="backupState"><b>已读取 '+sample.length+' 条记录、'+names.size+' 个附件</b><small>'+totals+'</small></section><p>'+diff+'</p><small>预览不会改动账本。如需恢复，请关闭预览，点「从备份恢复」重新选择文件。</small><input id="trialQ" type="search" placeholder="搜索名称、编号或附件"><div id="trialRows"></div><button id="trialMore" class="wide soft">显示更多</button></div>','sheet',()=>Phone.finishRestore(false));
  let limit=30;
  const label=x=>x?.name||x?.code||kinds[x?.t]||'';
  function show(){
   const q=$('trialQ').value.trim().toLowerCase();
   const hits=sample.filter(r=>JSON.stringify(r).toLowerCase().includes(q));
   $('trialRows').innerHTML=hits.slice(0,limit).map(r=>'<details><summary>'+esc(kinds[r.t]+' · '+label(r)+(r.amount!=null?' '+yuan(r.amount):'')+(r.files.length?' · 附 '+r.files.length:''))+'</summary>'+
    fields[r.t].filter(([k])=>r[k]!=null).map(([k,l])=>pair(l,esc(isMoney(k)?yuan(r[k]):refs.includes(k)?label(map.get(r[k])):r[k]))).join('')+
    (r.contacts||[]).map(c=>pair(esc(c.tag),esc(c.name+' '+c.phone))).join('')+
    r.files.map(f=>'<button class="link wide" data-original="'+f.id+'">'+glyph('clip')+esc(f.name)+' · 用其他应用查看</button>').join('')+'</details>').join('')||'<p>暂无记录</p>';
   $('trialMore').hidden=hits.length<=limit;
   $('trialRows').querySelectorAll('[data-original]').forEach(btn=>btn.onclick=()=>{
    const f=names.get(btn.dataset.original);Phone.trialFile(f.id,f.name,f.type)
   })
  }
  $('trialQ').oninput=()=>{limit=30;show()};$('trialMore').onclick=()=>{limit+=30;show()};show()
 }catch(e){Phone.finishRestore(false);msg('无法预览备份，未更改账本。'+e.message)}
}
function duplicateCheck(x,record=x){
 if(x.t===9&&$('planDone')?.checked)return duplicateCheck({...x,t:3,contract:planContract(get(x.part)).id},x);
 if(![1,3,5,10].includes(x.t))return false;
 const rows=list(x.t).filter(r=>r.id!==x.id);
 const norm=v=>(v||'').trim().toLowerCase();
 const hashes=x.files.length&&Phone.hashes?JSON.parse(Phone.hashes(JSON.stringify([...x.files,...rows.reduce((out,r)=>{out.push(...r.files);return out},[])].map(f=>f.id)))):{};
 const stamps=new Set(x.files.map(f=>hashes[f.id]).filter(Boolean));
 const sameFile=f=>stamps.has(hashes[f.id]);
 let best;
 for(const r of rows){
  let reason='';
  if(x.t===5&&r.name===x.name)reason='发票号码相同';
  else if(x.t===1&&x.code&&norm(x.code)===norm(r.code)&&r.org===x.org&&r.side===x.side)reason='单位、方向和合同编号相同';
  else if(x.t===3&&x.ref&&norm(x.ref)===norm(r.ref))reason='银行流水号相同';
  else if(r.files.some(sameFile))reason='附件内容相同';
  else if(x.date&&r.date===x.date&&x.amount===r.amount&&
    (x.t===10?r.project===x.project&&r.name===x.name:x.t===1?r.org===x.org&&r.side===x.side:r.contract===x.contract))reason='同一业务的日期、金额相同';
  if(!reason)continue;
  best={r,reason};if(x.t!==5||r.name===x.name)break
 }
 if(!best)return false;
 const {r,reason}=best,hard=x.t===5&&r.name===x.name;
 const line=a=>esc([a.name||kinds[a.t],a.code||a.ref,orgOf(a)?.name,get(a.contract)?.name,get(a.project)?.name,a.date,yuan(a.amount),a.files.length+' 个附件'].filter(Boolean).join(' · '));
 const newFiles=x.files.filter(f=>!r.files.some(old=>old.id===f.id||hashes[f.id]&&hashes[f.id]===hashes[old.id]));
 const supplement=hard&&!draft.id&&x.contract===r.contract&&x.amount===r.amount&&newFiles.length;
 panel('可能重复 · '+kinds[x.t],'<div class="panelBody"><p>'+reason+'，请核对后再保存。</p><div class="compare"><small>已登记</small>'+line(r)+'<small>本次填写</small>'+line(x)+'</div><button class="wide primary" onclick="hidePanel()">返回核对</button>'+(hard?'<small>发票号码已登记，不能重复新增。</small>':'<button class="soft wide" id="saveAnyway">确认是不同记录，继续保存</button>')+(supplement?'<button class="wide soft" id="appendOriginal">仅给原发票补充 '+newFiles.length+' 个附件</button>':'')+'</div>');
 if(!hard)$('saveAnyway').onclick=()=>{hidePanel(false);try{completeProjectSave(record)}catch(e){msg(e.message)}};
 if(supplement)$('appendOriginal').onclick=()=>{
  hidePanel(false);ask('clip','仅补充原发票附件？','本次表单中的其他内容将放弃。','确认补充',()=>{
   commit(data.map(a=>a===r?{...r,files:r.files.concat(newFiles)}:a));goBack(true);msg('已补充附件')
  })
 };
 return true
}

let versionStatus='',pendingVersion=null,updateBusy=false;
function versionLabel(){
 return '当前版本 '+Phone.appVersion()+' · '+(versionStatus||'启动时向 GitHub 检查新版')
}
function setVersionStatus(s){
 versionStatus=s;
 if($('versionState'))$('versionState').textContent=versionLabel()
}
function checkVersion(manual){
 if(updateBusy)return;
 pendingVersion=null;
 setVersionStatus('正在检查…');
 Phone.checkUpdate(manual)
}
function showPendingVersion(){
 if(!pendingVersion||activePanel||!$('mask').hidden||page.form||page.id||!(page.settings||page.t===0))return;
 const e=pendingVersion;
 pendingVersion=null;
 const ready=e.state==='ready'||e.state==='returned',permission=e.state==='permission';
 const title=permission?'需要安装权限':ready?'已校验安装包':'发现新版本 '+e.version;
 const info=permission?'请在系统设置中允许松墨账簿安装应用，返回后再点「继续安装」。更新完成后可关闭此权限。':
  ready?'安装包和签名已通过校验。请在安卓系统中确认覆盖更新，无需卸载。':'更新前建议先导出完整备份。点击下载后才会获取安装包。';
 const action=permission?'Phone.allowUpdate()':'startUpdate('+ready+')';
 panel(title,'<div class="panelBody" id="versionPanel"><b>'+esc(Phone.appVersion())+' → '+esc(e.version)+' · '+(e.size/1048576).toFixed(1)+' MB</b>'+
  (!permission&&!ready&&e.notes?'<p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(e.notes)+'</p>':'')+
  '<p class="hint">'+info+'</p></div><div class="sheetFoot line"><button onclick="hidePanel()">稍后</button><button class="primary" onclick="hidePanel(false);'+action+'">'+(permission?'去设置':ready?'继续安装':'下载更新')+'</button></div>')
}
function startUpdate(install){
 updateBusy=true;
 panel(install?'准备安装':'下载更新','<div class="panelBody" id="versionPanel"><progress style="width:100%;accent-color:#177968" id="updateBar" max="100"></progress><p id="updateText">'+(install?'重新校验安装包…':'正在连接 GitHub…')+'</p></div><div class="sheetFoot"><button onclick="hidePanel()">取消</button></div>','sheet',()=>Phone.cancelUpdate());
 if(install)Phone.installUpdate();else Phone.downloadUpdate()
}
function versionEvent(e){
 if(e.state==='progress'||e.state==='verifying'){
  if(!$('updateBar'))return;
  if(e.state==='progress'){
   $('updateBar').value=Number(e.message);$('updateText').textContent='已下载 '+e.message+'%'
  }else{$('updateBar').removeAttribute('value');$('updateText').textContent=e.message}
  return
 }
 updateBusy=false;
 if($('versionPanel'))hidePanel(false);
 if(e.state==="installing")return;
 if(['error','latest','cancelled'].includes(e.state)){
  setVersionStatus(e.state==='error'?'检查或下载失败，点此重试':e.message);
  if(e.manual)msg(e.message);
  return
 }
 setVersionStatus('新版本 '+e.version);
 pendingVersion=e;
 showPendingVersion()
}
