const glyphs={
 layout:'M4 4H20V10H4Z M4 15H20M4 20H20',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z M5 11a7 7 0 0 0 14 0 M12 18V22 M9 22H15',
 scan:'M3 8V4H8 M16 4H21V8 M21 16V20H16 M8 20H3V16 M3 12H21 M8 8H16 M8 16H13',
 agreement:'M18 10V3H4V21H12 M8 8H14 M8 12H12 M14 18L20 12L22 14L16 20L13 21Z',
 bill:'M5 21V3H19V21L16 19L12 21L8 19Z M9 8H15 M9 12H15',
 folder:'M3 6H10L12 8H21V20H3Z M3 11H21',
 extra:'M4 5H20V19H4Z M8 10H12 M15 13V19 M12 16H18',
 clip:'M20 11L11 20A6 6 0 0 1 3 12L13 2A4 4 0 0 1 19 8L9 18A2 2 0 0 1 6 15L15 6',
 sort:'M3 5H15M3 11H12M3 17H9M18 6V20M14 16L18 20L22 16',
 close:'M6 6L18 18M18 6L6 18',down:'M6 9L12 15L18 9',back:'M15 6L9 12L15 18',next:'M9 6L15 12L9 18',
 check:'M4 12L10 18L20 6',clock:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L16 14',
 date:'M4 5H20V21H4ZM4 10H20M8 3V7M16 3V7M8 14H10M14 14H16M8 17H10',
 cash:'M3 6H21V18H3ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12M6 12H6.2M18 12H18.2',
 names:'M3 14L7 4L11 14M5 10H9M14 5H21L14 14H21M3 19H21',
 org:'M3 21V5L13 2V21M13 9H21V21M2 21H22M7 8H9M7 12H9M7 16H9M17 13H18M17 17H18',
 trash:'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
 leave:'M10 4H4V20H10M9 12H21M16 7L21 12L16 17',
 backup:'M3 14V20H21V14M12 3V15M7 10L12 15L17 10',
 restore:'M4 10A9 9 0 1 1 5 17M4 4V10H10M12 7V12L16 14',
 info:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 11V16M12 7.5V8'
};
const glyph=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[k]+'"/></svg>';
let activePanel=null;
function hidePanel(cancel=true){
 if(!activePanel)return;
 const p=activePanel;activePanel=null;p.layer.remove();document.body.classList.remove('covered');root.removeAttribute('inert');
 if(p.focus&&p.focus.isConnected&&p.focus.tagName==='BUTTON')p.focus.focus({preventScroll:true});
 if(cancel&&p.cancel)p.cancel()
}
function panel(title,body,mode='sheet',cancel=null){
 if(activePanel)hidePanel();
 $('toast').hidden=true;
 const layer=document.createElement('div'),focus=document.activeElement;
 focus?.blur();root.setAttribute('inert','');document.body.classList.add('covered');
 layer.className='veil '+mode;
 const close='<button class="dismiss" type="button" aria-label="关闭" onclick="hidePanel()">'+glyph('close')+'</button>';
 layer.innerHTML='<section role="dialog" aria-modal="true" aria-labelledby="panelTitle" class="panel" tabindex="-1">'+(mode==='sheet'?'<div class="grip"></div><div class="panelHead"><h2 id="panelTitle">'+esc(title)+'</h2>'+close+'</div>':'')+body+'</section>';
 layer.onclick=e=>{if(e.target===layer)hidePanel()};
 activePanel={layer,cancel,focus};document.body.appendChild(layer);layer.firstChild.focus({preventScroll:true});
 const handle=layer.querySelector('.grip');if(handle){let y;handle.ontouchstart=e=>y=e.touches[0].clientY;handle.ontouchend=e=>{if(e.changedTouches[0].clientY-y>45)hidePanel()}}
}
document.addEventListener('keydown',e=>{if(activePanel&&e.key==='Escape'){e.preventDefault();hidePanel()}});
function ask(type,title,body,accept,action,cancel){
 const risky=type==='trash'||type==='restore'||type==='leave';
 panel(title,'<div class="badge">'+glyph(type)+'</div><h2 id="panelTitle">'+esc(title)+'</h2><p>'+esc(body)+'</p><div class="dialogFoot"><button onclick="hidePanel()">'+(type==='leave'?'继续编辑':'取消')+'</button><button id="accept">'+esc(accept)+'</button></div>','dialog'+(risky?' risky':''),cancel);
 $('accept').onclick=()=>{hidePanel(false);try{action()}catch(e){msg(e.message)}}
}
function showSort(){
 const t=page.t,current=page.sort||'recent';
 let groups=[['clock','编辑时间','recent','old']];
 if(t===6)groups.push(['names','项目名称','az','za'],['cash','经营数据','income','profit'],['clock','剩余款项','ar','ap']);
 if(t!==4&&t!==6)groups.push(['date',t===1?'签订日期':'开票日期','newdate','olddate'],['cash',t===1?'合同金额':'发票金额','high','low']);
 if(t===4)groups.push(['names','单位名称','az','za'],['cash','往来款项','ar','ap'],['org','业务往来','count','limit']);
 if(t===1)groups.push(['names','合同名称','az','za'],['date','收付款时间','due'],['org','其他','remaining','company']);
 if(t===5)groups.push(['org','其他','company','no']);
 const short={recent:'最近优先',old:'最早优先',newdate:'从新到旧',olddate:'从旧到新',az:'升序 A–Z',za:'降序 Z–A',high:'从高到低',low:'从低到高',company:'单位名称升序',due:'约定结款日优先'};
 panel('排序方式','<div class="panelBody sorts">'+groups.map(([ic,name,...keys])=>'<section><h3>'+glyph(ic)+name+'</h3><div class="twos">'+keys.map(k=>'<button data-sort="'+k+'" aria-pressed="'+(current===k)+'">'+(short[k]||sortNames[k])+(current===k?glyph('check'):'')+'</button>').join('')+'</div></section>').join('')+'</div><div class="sheetFoot"><button onclick="hidePanel()">取消</button></div>');
 activePanel.layer.querySelectorAll('[data-sort]').forEach(b=>b.onclick=()=>{changeSort(b.dataset.sort);hidePanel(false)});
}
function enhanceForm(){
 const form=$('editForm');if(!form)return;form.noValidate=true;
 form.querySelectorAll('select,input[type=date]').forEach(f=>{
  const b=document.createElement('button'),name=form.querySelector('label[for="'+f.id+'"]').textContent.replace(' *','');
  b.type='button';b.className='chooser';b.id='open_'+f.id;b.setAttribute('aria-label',name);
  f.style.display='none';f.after(b);
  const sync=()=>{if(f.id==='f_contract'&&page.form===3)updateFileAction();const isDate=f.type==='date';b.innerHTML='<span>'+esc(isDate?(f.value||'选择日期'):(f.selectedOptions[0]?.textContent||'请选择'))+'</span>'+glyph(isDate?'date':'down');b.classList.toggle('blank',!f.value)};
  b.onclick=()=>f.type==='date'?calendar(f,name):choose(f,name);
  form.querySelector('label[for="'+f.id+'"]').htmlFor=b.id;f.onchange=sync;sync()
 });
}
function choose(f,name){
 const opts=Array.from(f.options).filter(o=>o.value||!f.required),searchable=opts.length>5;
 panel('选择'+name,(searchable?'<div class="lookup"><input type="search" id="optSearch" placeholder="搜索'+esc(name)+'"></div>':'')+'<div class="panelBody choices" id="choices"></div>');
 function fill(q){
  const box=$('choices');box.innerHTML='';
  for(const o of opts){
   if(!o.textContent.toLowerCase().includes(q.toLowerCase().trim()))continue;
   const b=document.createElement('button'),[main,...sub]=o.textContent.split(' · ');
   b.setAttribute('aria-pressed',o.selected);b.innerHTML='<span>'+esc(main)+(sub.length?'<small>'+esc(sub.join(' · '))+'</small>':'')+'</span>'+(o.selected?glyph('check'):'');
   b.onclick=()=>{f.value=o.value;f.dispatchEvent(new Event('change'));hidePanel(false)};box.appendChild(b)
  }
  if(!box.children.length)box.innerHTML='<div class="empty">没有匹配的选项</div>'
 }
 fill('');if(searchable)$('optSearch').oninput=e=>fill(e.target.value);
}
function calendar(f,name){
 let [y,m]= (f.value||today()).split('-').map(Number),yearMode=false;
 panel(name,'<div class="panelBody cal"><div class="line"><button aria-label="上一页" id="prev">'+glyph('back')+'</button><button id="month"></button><button aria-label="下一页" id="next">'+glyph('next')+'</button></div><div id="days"></div></div><div class="sheetFoot line"><button id="clearDate">清空</button><button id="todayDate">今天</button></div>');
 const pad=n=>String(n).padStart(2,'0'),set=v=>{f.value=v;f.dispatchEvent(new Event('change'));hidePanel(false)};
 function draw(){
  $('month').innerHTML=y+' 年 '+(yearMode?'':m+' 月')+glyph('down');
  const box=$('days');box.className=yearMode?'years':'';
  box.innerHTML=yearMode?'':Array.from('一二三四五六日').map(d=>'<small>'+d+'</small>').join('')+'<i></i>'.repeat((new Date(y,m-1,1).getDay()+6)%7);
  const n=yearMode?12:new Date(y,m,0).getDate();
  for(let d=1;d<=n;d++){
   const date=y+'-'+pad(m)+'-'+pad(d),b=document.createElement('button');b.textContent=yearMode?d+' 月':d;
   b.className=yearMode?d===m?'selected':'':date===f.value?'selected':date===today()?'today':'';
   b.onclick=()=>{if(yearMode){m=d;yearMode=false;draw()}else set(date)};box.appendChild(b)
  }
 }
 function step(n){if(yearMode)y+=n;else{m+=n;if(m<1){m=12;y--}if(m>12){m=1;y++}}y=Math.min(9999,Math.max(1000,y));draw()}
 $('month').onclick=()=>{yearMode=!yearMode;draw()};$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
 $('todayDate').onclick=()=>set(today());if(f.required)$('clearDate').textContent='取消';$('clearDate').onclick=()=>f.required?hidePanel():set('');draw();
}

function layoutOptions(){
 const compact=document.documentElement.classList.contains('compact');
 const option=(dense,label,help)=>'<button aria-pressed="'+(compact===dense)+'" onclick="setLayout('+dense+')"><span class="sampleLines" aria-hidden="true"></span><b>'+label+'</b><small>'+help+'</small>'+glyph('check')+'</button>';
 panel('页面排版','<div class="panelBody"><div class="layoutOptions">'+option(false,'标准','留出更多空白')+option(true,'紧凑','一屏看更多记录')+'</div><p class="hint">只调整间距，保留字号和页面顺序。</p></div>')
}
function setLayout(compact){
 Phone.setCompact?.(compact);
 document.documentElement.classList.toggle('compact',compact);
 if($('layoutState'))$('layoutState').textContent=compact?'紧凑':'标准';
 hidePanel(false)
}
