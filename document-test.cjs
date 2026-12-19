const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const rows=[{id:'customer01',t:4,name:'青山科技有限公司',role:'客户',files:[]},
 {id:'contract01',t:1,name:'网络采购',side:'销售',code:'CG-2026-123',org:'customer01',amount:2000000,files:[]}];
let writes=0;
const w=new JSDOM(fs.readFileSync('build/static/index.html','utf8'),{runScripts:'dangerously',beforeParse(w){
 w.scrollTo=()=>{};w.Phone={load:()=>JSON.stringify(rows),save:()=>writes++,discard:()=>{}}
}}).window;
const read=(t,s)=>w.documentFields(t,s),v=(t,s)=>read(t,s).values;
const invoice='电子发票（普通发票）\n发票代码：445566\n发票号码：00123456789012345678\t开票日期：2026年12月19日\n不含税金额：10000.00\t税额：1300.00\n价税合计（大写）壹万壹仟叁佰元整\t（小写）￥11,300.00\n备注：合同编号 CG-2026-123';
const got=v(5,invoice);
assert.equal(v(5,'价税合计（大写）壹万零伍元零陆分').amount,'10005.06');
assert.equal(v(5,'价税合计（大写）叁佰元整 （小写）￥30.00').amount,undefined);
assert.equal(v(1,'合同金额：1O00元').amount,undefined);
assert.equal(got.amount,'11300.00');assert.equal(got.name,'00123456789012345678');assert.equal(got.date,'2026-12-19');assert.equal(got.contract,'CG-2026-123');
assert.equal(v(5,'发票号码：00011122\n不含税金额：9876.00\n税额：21.00').amount,undefined);
assert.equal(v(5,'开票日期\t发票号码\t价税合计\n2026/1/2\t00011222\t￥22.11').amount,'22.11');
assert.equal(v(5,invoice+'\n发票号码：32109876').amount,undefined);
assert.equal(v(3,invoice).amount,undefined);
const c=v(1,'设备采购合同\n合同编号\tCG-2026-123\n甲方：青山科技有限公司\n单价：￥5500\n预付款金额：2000元\n合同总价（含税）：人民币 3.58万元\n签约日期：2026.10.04\n合同到期日：2030年1月1日');
assert.equal(c.amount,'35800.00');assert.equal(c.date,'2026-10-04');assert.equal(c.due,undefined);assert.equal(c.org,rows[0].name);
assert.equal(v(1,'合同金额：100元\n合同金额：200元').amount,undefined);
assert.equal(v(1,'合同总价：12,34.56').amount,undefined);
const b=v(3,'银行电子回单\n打印日期：2026-01-02\n账户余额：300000\n手续费：1.00\n交易金额\t交易日期\t交易流水号\n500.20\t20260101\t000ABC234\n用途：货款');
assert.equal(b.amount,'500.20');assert.equal(b.date,'2026-01-01');assert.equal(b.ref,'000ABC234');assert.equal(b.name,'货款');
assert.equal(v(10,'费用报销单\n报销合计：345.67\n借款金额：99').amount,'345.67');
assert.equal(v(10,invoice).amount,'11300.00');
assert.equal(v(4,'营业执照\n名称：青山科技有限公司\n注册资本：100万元').limit,undefined);
assert.equal(v(6,'项目名称：设备更新\n立项日期：2026年2月14日\n项目编号：X-102').code,'X-102');
w.edit(5);w.startSmart();w.smartResult({id:'temp',name:'test.png',type:'image/png'},invoice);
const q=s=>w.document.querySelector(s);
assert.match(q('.scanSummary').textContent,/发票/);assert.match(q('.scanSource').textContent,/001234/);
q('#smartReturn').click();assert.equal(q('#smartText').value,invoice);q('#parseLocal').click();q('#smartApply').click();
assert.equal(q('#f_contract').value,'contract01');assert.equal(q('#f_amount').value,'11,300.00');assert.equal(q('#f_date').value,'2026-12-19');
assert.equal(writes,0);w.close();console.log('PASS document fields, table headers, conflicting values, original text, zero saves')
