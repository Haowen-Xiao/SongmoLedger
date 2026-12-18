const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
require('../bundle.cjs');
const demo='const DEMO_LICENSE='+JSON.stringify(read('LICENSE')+'\n'+read('THIRD_PARTY.md'))+';\n'+read('playground/demo.js');
const app=read('build/static/index.html')
 .replace('<script>',()=>'<style>#aiOpen,#aiOpen+small{display:none}button{cursor:pointer}</style><script>'+demo+'\n</script><script>')
 .replace('本机存储，云端提取可选','模拟数据，刷新即重置')
 .replace('数据只保存在这部手机。卸载应用或清除存储会丢失记录，请先导出备份。','演示模式不保存数据，备份与恢复仅在安卓端可用。')
 .replace('SONGMO　/　单机版','SONGMO　/　演示版');
const html=read('playground/shell.html').replace('/*APP*/',()=>JSON.stringify(app).replaceAll('<','\\u003c'));
fs.mkdirSync('build/playground',{recursive:true});
fs.writeFileSync('build/playground/index.html',html);
