// Source-aware suggestions. Never write records or infer a payment from an invoice.
const documentRules={
 1:{label:'合同',keys:['name','code','side','org','amount','date'],guide:'只取含税合同总价，排除单价、保证金、首付、分期款和违约金。date 是签订日。甲乙方身份不代表本方买卖方向。'},
 5:{label:'发票',keys:['name','date','amount','contract','detail'],guide:'name 是发票号码，保留前导零，不是发票代码或税号。取价税合计小写，排除税额和不含税金额。date 是开票日期。'},
 3:{label:'银行回单',keys:['amount','date','ref','contract','name'],guide:'只取本次实际交易金额、交易日期、交易流水号和用途，排除余额、手续费、账号和打印日期。'},
 4:{label:'单位资料',keys:['name','role','limit'],guide:'取单位全称。注册资本不是信用额度。没有明确客户或供应商标记就省略角色。'},
 6:{label:'项目资料',keys:['name','code','org','date'],guide:'取项目名称、编号、客户全称和立项日期，不使用合同金额、合同编号或签订日期。'},
 10:{label:'费用单',keys:['name','amount','date','payee','category'],guide:'只取报销合计或实际费用、发生日期、收款人和费用项目，不使用借款或预算。'}
};
function documentType(text){
 if(/电子发票|增值税.{0,6}发票|发票号码.{0,5}\d{6}/.test(text))return 5;
 if(/(?:^|\n)[^\n]{0,30}(?:采购|买卖|购销|销售|工程|服务|供货)合同(?:\n|$)|合同总金额|合同价款/.test(text))return 1;
 if(/银行.{0,8}回单|转账凭证|交易成功|交易流水号|交易金额.{0,8}\d/.test(text))return 3;
 if(/报销单|报销总额|费用报销/.test(text))return 10;
 if(/价税合计|开票日期/.test(text))return 5;
 if(/营业执照|企业信用信息/.test(text))return 4;
 if(/立项申请|项目立项|立项日期/.test(text))return 6;
 if(/合同名称|合同总价|合同总金额|合同金额|(?:买卖|购销|销售|采购|工程|服务|供货)合同/.test(text))return 1;
 return 0
}
// Restrict uppercase parsing to labelled totals with an explicit yuan/cent ending.
function uppercaseTotal(text){
 const digits='零壹贰叁肆伍陆柒捌玖';
 const m=text.match(/^([零壹贰叁肆伍陆柒捌玖拾佰仟万亿]+)[元圆](整|正|(?:([壹贰叁肆伍陆柒捌玖])角)?(?:零?([壹贰叁肆伍陆柒捌玖])分|整|正)?)(?![零壹贰叁肆伍陆柒捌玖拾佰仟万亿角分])/);
 if(!m||!m[2])return '';
 let value=0,section=0,digit=0,unit=10000,scale=1e12;
 for(const ch of m[1]){
  const n=digits.indexOf(ch);
  if(n>=0){if(digit)return '';digit=n;continue}
  const k=({拾:10,佰:100,仟:1000,万:10000,亿:100000000})[ch];
  if(k>=10000){
   if(scale<=k||!section&&!digit)return '';
   value+=(section+digit)*k;scale=k;unit=10000;section=0
  }else{
   if(!digit||k>=unit)return '';
   section+=digit*k;unit=k
  }
  digit=0
 }
 const cents=(value+section+digit)*100+digits.indexOf(m[3]||'零')*10+digits.indexOf(m[4]||'零');
 return cents>0&&cents<1e12?moneyText(cents):''
}
function documentFields(t,source){
 const raw=source.normalize('NFKC').replace(/\r\n?/g,'\n').replace(/[ \u3000]+/g,'').slice(0,24000);
 const kind=documentType(raw),type=kind||t,profile=documentRules[t],notes=[],evidence={},values={};
 const mismatch=kind&&kind!==t&&!(t===10&&[3,5].includes(kind));
 if(mismatch)notes.push('文件像是'+documentRules[kind].label+'，当前填写'+importLabels[t]+'。请核对类型，或仅添加附件。');
 if(/仅识别|文字已截断/.test(raw))notes.push('文件只识别了部分内容，请核对原件。');
 const rows=raw.split('\n').map(s=>s.trim()).filter(Boolean);
 const chunks=[],conflicts=new Set();
 for(let i=0;i<rows.length;i++){
  const cells=rows[i].split(/\t+|\|/).filter(Boolean),next=(rows[i+1]||'').split(/\t+|\|/).filter(Boolean);
  const headers=cells.length>1&&cells.length===next.length&&cells.every(c=>/^[\u4e00-\u9fff():]{2,14}$/.test(c)&&/名称|编号|金额|日期|时间|单价|单号|税额|号码|合计|数量|流水号|余额|用途|账号|规格|型号|单位|税率|内容|类型|收款人/.test(c));
  if(headers)cells.forEach((h,j)=>chunks.push(h+':'+next[j]));
  if(!headers)chunks.push(rows[i].replace(/\t+|\|/g,' '));
  if(cells.length===1&&/^[\u4e00-\u9fff():¥]{2,18}$/.test(rows[i])&&next.length===1)chunks.push(rows[i]+':'+next[0])
 }
 const cash=/^(?:人民币|RMB|CNY)?[¥￥:]? *(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?万?)(?![\dA-Za-z.,%年月日万])/i;
 const number=/^([A-Za-z0-9][\w./-]{1,59})(?![\w./-])/;
 const date=/^(20\d\d)[年./-]?(\d{1,2})[月./-]?(\d{1,2})(?!\d)/;
 const name=/^([^:;，,\n。| ]{2,70}?)(?=合同编号|签订日期|开票日期|合同金额|税号|统一社会信用代码|[,;。 ]|$)/;
 function find(key,labels,pattern,convert=m=>m[1]){
  for(const label of labels){
   const hits=new Map();
   const re=new RegExp(label,'g');
   for(const row of chunks){
    re.lastIndex=0;
    let match;
    while((match=re.exec(row))){
     if(/不含税|未含税|未税/.test(row.slice(Math.max(0,match.index-4),re.lastIndex))&&(key==='amount'||key==='limit'))continue;
     const rest=row.slice(re.lastIndex).replace(/^[ :为是]+/,'');
     if((key==='name'||key==='detail')&&/^(规格型号|单价|数量|税率|税额|金额|发票号码|签订日期|合同编号|开票日期)(?: |:|$)/.test(rest))continue;
     if(key==='amount'&&/(?:不含税|未税|税额|手续费|余额|单价|预付|首付|保证金)[^: ]{0,4}$/.test(row.slice(0,match.index)))continue;
     const m=rest.match(pattern);if(!m)continue;
     const value=convert(m);
     if(value)hits.set(value,match[0].trim()+' '+m[0])
    }
   }
   if(!hits.size)continue;
   if(hits.size>1){conflicts.add(key);notes.push('发现多个'+fields[t].find(a=>a[0]===key)?.[1]+'，请手动核对。');return}
   const [v,line]=hits.entries().next().value;
   values[key]=v;evidence[key]=line;return
  }
 }
 const amountLabels={
  1:['含税合同总价|合同含税总价|合同总金额\\(含税\\)|合同总价\\(含税\\)|含税总金额|含税总价|价税总计|价税合计','合同总金额|合同总价款?|合同总额|合同价款|合同金额|签约合同价','(?:^| )总价款?|(?:^| )总金额'],
  5:['价税合计(?:\\(小写\\))?|\\(?小写\\)?|含税合计|含税金额','发票金额|开票金额'],
  3:['实际到账金额|交易金额|转账金额|汇款金额|支付金额|实付金额|实收金额|入账金额|到账金额|本次付款金额|本次收款金额','(?:^| )金额(?:\\(小写\\))?|\\(小写\\)'],
  4:['信用额度|授信额度'],
  10:['报销总额|报销合计|合计金额|费用合计|报销金额|实报金额','(?:^| )合计|费用金额']
 };
 const dateLabels={1:['签订日期|签约日期|签署日期|签订时间|签订日'],5:['开票日期|开票时间'],3:['交易日期|交易时间|转账时间|付款时间|到账时间|入账日期|记账日期|付款日期|收款日期'],6:['立项日期|立项时间'],10:['发生日期|费用日期|消费日期','报销日期']};
 const iso=m=>m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 if(!mismatch){
  if(amountLabels[type])find(t===4?'limit':'amount',amountLabels[type],cash,m=>{
   const v=m[1].replace(/,/g,'');return numericSpeech(v)>0?numericSpeech(v).toFixed(2):''
  });
  if(type===5&&!conflicts.has('amount')){
   const upper=new Map();
   for(const row of chunks){
    const m=row.match(/价税合计[ :(]*大写[ ):]*(?:人民币)?([零壹贰叁肆伍陆柒捌玖拾佰仟万亿元圆整正角分]+)/);
    if(m&&uppercaseTotal(m[1]))upper.set(uppercaseTotal(m[1]),m[1])
   }
   if(upper.size>1||upper.size===1&&values.amount&&!upper.has(values.amount)){
    delete values.amount;notes.push('发票大写和小写金额不一致，请核对原件后手动填写。')
   }else if(upper.size===1){
    const [v,line]=upper.entries().next().value;
    if(!values.amount){values.amount=v;evidence.amount='价税合计（大写）'+line}
    else evidence.amount+=' · 大小写一致'
   }
  }
  if(dateLabels[type])find('date',dateLabels[type],date,iso)
 }
 if(t===1&&!mismatch){
  find('name',['合同名称|合同标题|协议名称'],name);
  if(!values.name&&!conflicts.has('name')){
   const title=rows.find(s=>/^[^:。;,\t]{2,35}(?:合同|协议书)$/.test(s));
   if(title)values.name=evidence.name=title
  }
  find('code',['合同编号|合同号码|合同号|协议编号','^编号'],number);
  const sides=rows.filter(r=>/^(?:业务方向:?)?(采购|销售)(合同|$)/.test(r));
  if(sides.length===1){values.side=sides[0].includes('采购')?'采购':'销售';evidence.side=sides[0]}
  else if(!sides.length&&values.name&&/采购$|销售$/.test(values.name)){values.side=values.name.slice(-2);evidence.side=values.name}
 }
 if(t===5&&!mismatch){
  find('name',['发票号码|发票编号|发票号|票据号码'],/^([A-Za-z0-9-]{4,32})(?![A-Za-z0-9-])/);
  find('detail',['发票内容|开票内容|项目名称|货物名称'],name)
 }
 if(t===3&&!mismatch){
  find('ref',['银行流水号|交易流水号|业务流水号|交易序号|交易单号|银行参考号|流水号','回单编号|凭证号'],number);
  find('name',['交易用途|付款用途|用途|附言|交易摘要|摘要'],name)
 }
 if(t===10&&!mismatch){
  find('name',['费用名称|报销项目|杂费名称|费用项目|报销事由|项目名称|用途'],name);
  find('payee',['收款人(?:名称|户名)?|报销人|销售方名称'],name);
  find('category',['费用类别|杂费类型|报销类别'],/^(运费|差旅|人工|服务费|报销|其他)/)
 }
 if(t===4&&!mismatch){
  find('name',['单位名称|公司名称|企业名称|供应商名称|客户名称','^名称'],name);
  find('role',['单位类型|业务类型'],/^(客户及供应商|供应商|客户)/)
 }
 if(t===6&&!mismatch){
  find('name',['项目名称|工程名称'],name);
  find('code',['项目编号|立项编号|工程编号'],number)
 }
 if((t===5||t===3)&&!mismatch){
  find('contract',['合同编号|合同号码|合同号|关联合同编号'],number);
  if(!values.contract&&!conflicts.has('contract')){
   const hits=list(1).filter(c=>c.name.length>=4&&raw.includes(c.name.replace(/\s/g,'')));
   if(hits.length===1)values.contract=evidence.contract=hits[0].name
  }
 }
 if((t===1||t===6)&&!mismatch){
  const matches=list(4).filter(o=>o.name.length>=2&&raw.includes(o.name.replace(/\s/g,''))&&(t!==6||projectRole(o)));
  if(matches.length===1){
   values.org=matches[0].name;evidence.org=rows.find(r=>r.includes(values.org.replace(/\s/g,'')))?.slice(0,80)
  }else if(matches.length>1)notes.push('匹配到多家往来单位，请手动确认。')
 }
 if(conflicts.has('name')&&t===5||conflicts.has('code')&&t===1||conflicts.has('ref')&&t===3){
  for(const key of Object.keys(values))delete values[key];
  notes.push('请一次导入一份单据，避免不同单据的字段混在一起。')
 }
 const hints=validHints(t,values);
 if(values.contract&&!hints.contract)notes.push('合同「'+values.contract+'」未唯一匹配，请手动选择。');
 const missing=profile.keys.filter(k=>!hints[k]&&$('f_'+k)?.type!=='hidden'&&(k==='amount'||k==='date'||k==='contract'||k==='org'||k==='name'&&t!==3));
 return {values,evidence,notes,missing,kind:documentRules[kind]?.label||'按'+importLabels[t]+'字段识别'}
}
