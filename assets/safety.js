const settingsIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/></svg>';
function settingsPage(){
 const entry=(icon,name,help,action,id='')=>'<button class="preference" onclick="'+action+'">'+icon+'<span>'+name+'<small id="'+id+'">'+help+'</small></span>'+glyph('next')+'</button>';
 return head('设置')+'<h2>账本安全</h2><section class="card prefs">'+
 entry(glyph('backup'),'数据与备份','完整导出、试恢复与历史版本','go({backup:true})')+
 (Phone.changeLock?entry(glyph('check'),'应用锁',lockLabel(),'lockPrompt()','lockState'):'')+
 '</section><h2>使用偏好</h2><section class="card prefs">'+
 entry(glyph('layout'),'页面排版',document.documentElement.classList.contains('compact')?'紧凑':'标准','layoutOptions()','layoutState')+
 entry(glyph('extra'),'松墨助手 · API',agentInfo().model?'已配置 · '+esc(agentInfo().model):'未配置 · 仍可用关键词查账','agentSettings()','apiState')+
 '</section><p class="hint">新建合同、收付款、发票、杂费时自动检查疑似重复记录。发票号码仍需唯一。</p>'
}
function lockLabel(){return Phone.lockedMode()?'已开启 · 切到后台后锁定':'未开启 · 使用系统身份验证'}
function refreshGate(){if($('lockState'))$('lockState').textContent=lockLabel()}
function lockPrompt(){
 ask('check',Phone.lockedMode()?'关闭应用锁？':'开启应用锁？','使用系统强生物识别或锁屏密码。旧系统使用锁屏密码。开启后限制截屏，离开应用后返回需再次验证。不会加密本机账本。','验证身份',()=>Phone.changeLock())
}
function protectedBackup(){
 if(!Phone.secureExport)return '';
 return '<button class="wide primary" onclick="passwordPanel(true)">导出加密备份</button><small>单个 .smbak 文件，含全部记录和关联附件。请单独保管密码。</small>'+
 '<button class="wide soft" onclick="busy(true);Phone.tryBackup()">只读试恢复</button><small>检查 ZIP 或加密备份，可查看差异、记录和原件。不会替换账本。</small>'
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
  panel('试恢复 · 只读','<div class="panelBody trial"><section class="backupState"><b>已读取 '+sample.length+' 条记录、'+names.size+' 个附件</b><small>'+totals+'</small></section><p>'+diff+'</p><small>含关联及分摊记录。关闭即退出，正式恢复需重新选择文件。</small><input id="trialQ" type="search" placeholder="搜索名称、编号或附件"><div id="trialRows"></div><button id="trialMore" class="wide soft">显示更多</button></div>','sheet',()=>Phone.finishRestore(false));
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
 }catch(e){Phone.finishRestore(false);msg('试恢复失败，未更改账本。'+e.message)}
}
function duplicateCheck(x){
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
 if(!hard)$('saveAnyway').onclick=()=>{hidePanel(false);try{completeProjectSave(x)}catch(e){msg(e.message)}};
 if(supplement)$('appendOriginal').onclick=()=>{
  hidePanel(false);ask('clip','仅补充原发票附件？','本次表单中的其他内容将放弃。','确认补充',()=>{
   commit(data.map(a=>a===r?{...r,files:r.files.concat(newFiles)}:a));goBack(true);msg('已补充附件')
  })
 };
 return true
}
