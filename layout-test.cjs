// Run after node bundle.cjs. Uses a temporary profile and synthetic ledger.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const browser=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const app=fs.readFileSync('build/static/index.html','utf8').replace('<script>',()=>'<script>'+fs.readFileSync('playground/demo.js','utf8')+'</script><script>');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'songmo-layout-'));
function run(){
 const frame=document.querySelector('iframe'),w=frame.contentWindow,d=w.document;
 let n=0;
 const failures=[];
 try{
  w.commit([{...w.get('contract201'),id:'pending001',name:'预先录入采购合同',code:'CG-001',files:[]},...JSON.parse(w.Phone.load())]);
  for(const [width,height] of [[320,568],[360,640],[375,812],[393,852],[430,932],[540,720],[768,1024],[568,320],[844,390]]){
   frame.width=width;frame.height=height;
   let normal;
   for(const dense of [false,true]){
    const check=where=>{
     n++;
     const fail=why=>failures.push([width,height,dense,where,why]);
     if(d.documentElement.scrollWidth>width+1)fail('overflow '+d.documentElement.scrollWidth);
     for(const el of d.querySelectorAll('nav,footer,.panel,.row,.flowBar,header,.ledgerPair,.layoutOptions')){
      const r=el.getBoundingClientRect();
      if(r.left< -1||r.right>width+1||el.scrollWidth>el.clientWidth+2)fail(el.className||el.tagName)
     }
     if(d.querySelector('#flowStage')?.clientHeight<60)fail('canvas too short')
    };
    w.tab(0);w.layoutOptions();check('picker');
    d.querySelectorAll('.layoutOptions button')[+dense].click();
    if(d.documentElement.classList.contains('compact')!==dense)throw Error('mode');
    check('home');
    const y=d.querySelector('.flowEntry').getBoundingClientRect().top;
    if(!dense)normal=y;else if(y>=normal)throw Error('spacing');
    w.go({settings:true});check('settings');
    w.go({agent:true});check('assistant');w.sampleAsk(0);check('review');
    Object.assign(w.Phone,{secureExport(){},tryBackup(){},versions:()=>'[]',backupStatus:()=>'{"time":1700000000000,"current":false}'});
    w.go({backup:true});check('backup');
    d.querySelector('.copyCard .primary').click();check('backup options');
    d.querySelector('.copyOptions button').click();check('password');w.hidePanel();
    w.go({ledgerHelp:true});check('help');
    w.edit(9,'',{part:'contract101project01',amount:100000});check('appointment');
    d.querySelectorAll('.apptToggle button+button').forEach(b=>b.click());check('conditional appointment');
    w.goBack(true);
    for(const t of [1,4,5,6]){
     w.tab(t);check('list'+t);w.showSort();check('sort'+t);w.hidePanel();
     d.querySelector('#rows .row').click();check('detail'+t);
     w.tab(t);w.edit(t);check('form'+t)
    }
    w.tab(6);w.detail('project01');w.sectionTo(1);check('supplier list');
    const pending=d.querySelector('[data-existing="pending001"]');
    if(!pending?.clientHeight||pending.disabled)throw Error('missing purchase preview');
    pending.closest('.vendor').querySelector('.pill').click();check('purchase picker');
    if(!d.querySelector('[data-deal="pending001"]')?.clientHeight||!d.querySelector('#deals').clientHeight)throw Error('missing purchase picker');
    w.hidePanel();
    w.tab(0);w.go({flow:true});check('flow')
   }
  }
 }catch(e){failures.push(String(e.stack))}
 document.body.textContent=JSON.stringify({n,failures})
}
try{
 const file=path.join(dir,'test.html');
 fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><body><iframe></iframe><script>const f=document.querySelector("iframe");f.onload='+run.toString()+';f.srcdoc='+JSON.stringify(app).replaceAll('<','\\u003c')+'</script>');
 const html=execFileSync(browser,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+dir,'--dump-dom','file://'+file],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:45000});
 const result=JSON.parse(html.split('<body>')[1].split('</body>')[0]);
 if(!result.n||result.failures.length)throw Error(JSON.stringify(result).slice(0,1500));
 console.log('PASS '+result.n+' layout checks across 9 viewports and two densities')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
