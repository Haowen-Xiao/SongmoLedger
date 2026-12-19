const fs=require('fs'),{JSDOM}=require('jsdom'),assert=require('node:assert/strict');
const demo=fs.readFileSync('playground/demo.js','utf8');
const mock=`
window.calls=[];
Object.assign(Phone,{appVersion:()=>'2.5.2',checkUpdate:m=>calls.push(m),cancelUpdate:()=>calls.push('cancel'),
 downloadUpdate:()=>calls.push('download'),installUpdate:()=>calls.push('install'),allowUpdate:()=>calls.push('access')});`;
const app=fs.readFileSync('build/static/index.html','utf8').replace('<script>',()=>'<script>'+demo+'\n'+mock+'</script><script>');
const w=new JSDOM(app,{runScripts:'dangerously',beforeParse(w){w.scrollTo=()=>{}}}).window;
const $=s=>w.document.querySelector(s),fire=(state,manual=false)=>w.versionEvent({state,manual,message:'42',version:'2.6.0',size:1048576,notes:'<img src=x>'});
assert.deepEqual([...w.calls],[false]);
fire('latest');fire('error');assert($('#toast').hidden);assert(!$('.veil'));
w.tab(1);fire('available');assert(!$('.veil'));w.tab(0);
assert($('#versionPanel'));assert(!$('#versionPanel img'));
$('.sheetFoot button').click();assert.equal(w.calls.length,1);
w.go({settings:true});$('#versionState').click();assert.equal(w.calls.pop(),true);
fire('error',true);assert(!$('#toast').hidden);
fire('available',true);$('.sheetFoot .primary').click();fire('progress');
assert.equal($('#updateBar').value,42);w.hidePanel();assert.equal(w.calls.pop(),'cancel');fire('cancelled',true);
fire('available');$('.sheetFoot .primary').click();fire('verifying');fire('ready');assert.equal(w.calls.pop(),'download');
$('.sheetFoot .primary').click();assert.equal(w.calls.pop(),'install');fire('permission');$('.sheetFoot .primary').click();
assert.equal(w.calls.pop(),'access');fire('ready');$('.sheetFoot .primary').click();fire('installing');assert(!$('.veil'));
w.close();console.log('update UI passed')
