// 用 node tests/store.test.js 检查随附示例。更换目录后，请按正式商品修改预期值。
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const M = require('../miniprogram/data/store')
const ids = q => M.findItems(q).map(p=>p.id)
assert.deepEqual(M.categories.map(c=>c.name),['美发区','美甲区','脱毛区','美容区'])
assert.equal(M.categories.reduce((n,c)=>n+c.groups.length,0),18)
const paths=new Set()
for(const z of M.categories) {
  assert(fs.existsSync(path.join(__dirname,'../miniprogram/assets/zone-'+z.id+'.jpg')))
  assert(z.groups.some(g=>g.name==='一次性用品'))
  assert(z.groups.some(g=>g.name.includes('工具')))
  const all=M.listZone(z.id).sections.flatMap(g=>g.products.map(p=>p.id))
  assert.equal(new Set(all).size,all.length)
  const union=new Set()
  for(const g of z.groups){
    const pathId=z.id+'/'+g.id
    paths.add(pathId)
    const result=M.listZone(z.id,g.id)
    assert.equal(result.group,g.id)
    assert(result.count>0)
    assert.equal(result.sections.length,1)
    for (const p of result.sections[0].products) {
      assert(p.paths.includes(pathId))
      union.add(p.id)
    }
  }
  assert.deepEqual(new Set(all),union)
  assert(ids(z.name+'一次性用品').includes('gloves'))
}
assert.deepEqual(ids('美发区染漂'),['color','color-free','powder','powder-cool','powder-black','developer'])
assert.deepEqual(ids('美发工具'),['brush','bowl'])
assert(ids('脱毛区一次性用品').includes('strips'))
assert(!ids('美甲区一次性用品').includes('strips'))
assert(ids('美容区一次性用品').includes('headband'))
assert(ids('洗护').includes('refill'))
assert.equal(ids('一次性用品').filter(v=>v==='gloves').length,1)
assert.equal(M.items.length,38)
assert.equal(Object.keys(M.byKey).length,89)
assert.equal(new Set(M.items.map(p=>p.pic)).size,38)
for(const p of M.items) {
  assert(p.paths.length && p.paths.every(k=>paths.has(k)))
  assert(fs.existsSync(path.join(__dirname,'../miniprogram/assets/p'+p.pic+'.jpg')))
  assert(p.price===null || (Number.isSafeInteger(p.price) && p.price>0))
}
assert.deepEqual(ids('6,0'),['color','color-free'])
assert.deepEqual(ids('008'),['gel'])
assert.deepEqual(ids('20 vol'),['developer'])
assert.deepEqual(ids('ossidante'),['developer'])
assert.deepEqual(ids('10升'),['refill'])
assert.deepEqual(ids('senza ammoniaca'),['color-free'])
assert.deepEqual(ids('不存在'),[])
const sku=(id,i,n)=>({key:M.itemFor[id].opts[i].key,n,selected:true})
const first=[sku('color',4,13),sku('developer',1,2),sku('refill',0,1)]
const second=M.merge(first,[sku('color',4,2),sku('color',0,3)]).rows
assert.equal(first[0].n,13)
assert.equal(second[0].n,15)
assert.equal(second.length,4)
assert(M.merge(second,[sku('color',4,999)]).error)
assert(M.merge(second,[{key:'removed',n:1}]).error)
assert.equal(M.compact([{key:'__proto__',n:1},sku('gel',0,1.5),sku('gel',3,0)]).length,0)
assert.equal(M.describe(second).priceText,'€50.20')
assert.equal(M.describe(second).unknown,1)
assert.equal(M.describe(second).qty,21)
assert.equal(M.describe([sku('gel',0,1)]).priceText,'待询价')
assert.match(M.summary(first,'门店补货').text,/已标价小计 €40.70\n待询价 1 项\n备注　门店补货/)
second[1].selected=false
assert.equal(M.describe(second).unknown,0)
assert(!M.summary(second,'').text.includes('双氧奶'))
assert.deepEqual(M.decode(M.encode(second)),second.filter(x=>x.selected))
const full=Object.keys(M.byKey).map((key,i)=>({key,n:i===0?999:i+1,selected:true}))
const encoded=M.encode(full)
assert(encoded.length<400)
assert.deepEqual(M.decode(encoded),full)
assert.equal(M.decode(encoded+'0001'),null)
assert.equal(M.decode('xx_0000'),null)
assert.equal(M.decode(''),null)
assert.equal(M.decode('1_'+'ab'.repeat(5000)),null)
let config,wxStore={},appShow,warning,clipboard
global.Page=options=>{config=options}
global.wx={
 getStorageSync:k=>wxStore[k],setStorageSync:(k,v)=>{wxStore[k]=JSON.parse(JSON.stringify(v))},
 nextTick:fn=>fn(),showToast:()=>{},showModal:m=>{warning=m.title},
 setClipboardData:o=>{clipboard=o.data;o.success()},
 onAppShow:fn=>{appShow=fn},offAppShow:fn=>{if(fn===appShow)appShow=null},
 getWindowInfo:()=>({statusBarHeight:32}),getMenuButtonBoundingClientRect:()=>({top:38,height:32})
}
require('../miniprogram/pages/store/index')
function load(args={}) {
 const page={...config,data:JSON.parse(JSON.stringify(config.data)),setData(obj,cb){Object.assign(this.data,obj);if(cb)cb()}}
 page.onLoad(args)
 return page
}
const evt=(dataset,value)=>({currentTarget:{dataset},detail:{value},type:'input'})
const customer=load()
customer.section(evt({id:'search'}))
customer.typing(evt({},'6.0'))
customer.openDetail('color')
assert.equal(customer.data.choice.options[0].spec,'6.0 深金')
customer.changeOption(evt({i:0},'13'))
customer.add()
customer.go('category','hair')
customer.groupTap(evt({id:'dye'}))
assert.equal(customer.data.shelves[0].products.length,6)
customer.openDetail('developer')
customer.changeOption(evt({i:1},'2'))
customer.add()
customer.go('cart')
customer.checkout()
assert.equal(customer.data.receipt.qty,15)
assert.equal(customer.data.history.length,1)
const share=customer.onShareAppMessage({from:'button'})
assert(share.path.startsWith('/pages/store/index?s='))
assert(!share.path.includes('6.0'))
customer.copy()
assert.equal(clipboard,customer.data.receipt.text)
assert.equal(load().data.cart.count,15)
const q={s:share.path.split('=')[1]}
wxStore={}
const merchant=load(q)
assert.equal(merchant.data.receipt.text,clipboard)
assert.equal(merchant.data.cart.count,0)
assert.equal(merchant.data.history.length,0)
merchant.close()
appShow({path:'pages/store/index',query:q})
assert.equal(merchant.data.panel,'receipt')
merchant.reorder()
assert.equal(merchant.data.cart.count,15)
merchant.note(evt({},'整箱报价'))
merchant.checkout()
assert.equal(merchant.data.shareCode,'')
assert.equal(merchant.onShareAppMessage({from:'button'}).path,'/pages/store/index')
assert(merchant.data.receipt.text.includes('整箱报价'))
merchant.close()
merchant.receive('broken')
assert.equal(warning,'无法读取清单')
merchant.onUnload()
assert.equal(appShow,null)
wxStore={}
const repeat=load()
for(const z of M.categories) {
  repeat.categoryTap(evt({id:z.id}))
  assert.equal(repeat.data.group,'all')
  repeat.groupTap(evt({id:'disposable'}))
  assert.equal(repeat.data.shelves[0].name,'一次性用品')
  const glove=repeat.data.shelves[0].products.find(p=>p.id==='gloves')
  repeat.openDetail(glove.id)
  repeat.changeOption(evt({i:1,step:1}))
  repeat.add()
}
assert.equal(repeat.data.cart.count,4)
assert.equal(repeat.data.cart.lines.length,1)
assert.equal(repeat.data.cart.lines[0].option,'M')
console.log('通过：四区十八小类、跨区加购、目录、搜索、按规格计价、混合询价、勾选、库存目录失配、转发与接收、历史记录、备注和本机留存。')
