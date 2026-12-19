// Synthetic data only. Amounts are integer cents.
const sampleDate=(days=0)=>{
 const d=new Date();d.setDate(d.getDate()+days);
 return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
};
const rows=[];
function record(t,id,name,values){
 rows.push({t,id,files:[],...(name?{name}:{}),...values})
}
for(const [id,name,role] of [
 ['customer1','青溪书院','客户'],['customer2','云谷展厅','客户'],
 ['supplier1','山岚科技','供应商'],['supplier2','松原工程','供应商']
])record(4,id,name,{role});
for(const [id,name,org] of [['project01','书院网络升级','customer1'],['project02','展厅数字导览','customer2']]){
 record(6,id,name,{org,date:sampleDate(),phase:'进行中'})
}
function deal(id,name,org,side,amount,offset,parts){
 const code=(side==='采购'?'CG-':'XS-')+id.slice(-3);
 record(1,id,name,{code,org,side,amount,date:sampleDate(-12)});
 record(5,'invoice'+id,'2026000'+id.slice(-3),{contract:id,amount,date:sampleDate(-7),detail:name});
 for(const [project,value,paid] of parts){
  const part=id+project;
  record(7,part,null,{contract:id,project,amount:value});
  if(value>paid)record(9,'plan'+part,null,{part,amount:value,date:sampleDate(offset)});
  if(!paid)continue;
  const source='pay'+part;
  record(3,source,name+(side==='采购'?'付款':'回款'),{contract:id,amount:paid,date:sampleDate(-3)});
  record(8,'split'+part,null,{source,part,amount:paid})
 }
}
deal('contract101','书院网络集成','customer1','销售',8600000,5,[['project01',8600000,6200000]]);
deal('contract102','展厅导览系统','customer2','销售',5400000,-2,[['project02',5400000,4000000]]);
deal('contract201','网络设备集采','supplier1','采购',5000000,-1,[['project01',3500000,2000000],['project02',1500000,1500000]]);
deal('contract202','展示终端采购','supplier1','采购',1760000,9,[['project02',1760000,1200000]]);
deal('contract203','布线与调试','supplier2','采购',1400000,7,[['project01',1400000,1400000]]);
record(10,'expense01','现场交通费',{project:'project01',amount:240000,settled:240000,category:'差旅',date:sampleDate()});
let memory=JSON.stringify(rows);
function nativeOnly(){
 busy(false);
 msg('此操作仅在安卓应用中可用')
}
window.Phone={
 load:()=>memory,save:value=>{memory=value;return true},
 license:()=>DEMO_LICENSE,view:nativeOnly,remind:nativeOnly,wechat:nativeOnly,
 listen:nativeOnly,discard:()=>{},extract:nativeOnly,
 pick:n=>n===4?smartError('演示版请使用文字填写，文件识别需在安卓端使用。'):nativeOnly()
};
window.addEventListener('message',e=>{
 if(e.source!==parent||!['flow','projects','contracts','home'].includes(e.data))return;
 if(page.form||activePanel){msg('请先完成或关闭当前操作');return}
 if(e.data==='flow'){tab(0);go({flow:true})}
 else tab({contracts:1,projects:6,home:0}[e.data])
});
