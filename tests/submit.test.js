'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {once}=require('node:events')
const {createServer}=require('../server')
const M=require('../miniprogram/data/store')
const Submit=require('../miniprogram/data/submit')
const {serialize,deserialize}=require('node:v8')
const clone=v=>deserialize(serialize(v))
const evt=(dataset,value,type='input')=>({type,currentTarget:{dataset},detail:{value}})
let pageConfig
global.Page=options=>{pageConfig=options}
require('../miniprogram/pages/store/index')

function setup(initial={}) {
  const device={saved:clone(initial),calls:[]}
  global.wx={
    isPreview:true,localDemo:{apiBase:'http://127.0.0.1:4188/lymea',merchant:'测试店',privacyContact:'测试'},
    getStorageSync:()=>clone(device.saved),
    setStorageSync:(key,value)=>{device.saved=clone(value)},
    removeStorageSync:()=>{device.saved={}},
    onAppShow:fn=>{device.enter=fn},offAppShow:()=>{},
    nextTick:fn=>fn(),showModal:m=>{device.modal=m},showToast:m=>{device.toast=m.title},
    request:opts=>device.calls.push(opts)
  }
  device.load=(args={})=>{
    const p={...pageConfig,data:clone(pageConfig.data),setData(patch,done){Object.assign(this.data,clone(patch));if(done)done()}}
    p.onLoad(args)
    return p
  }
  return device
}
const row=(id,n,selected=true)=>({key:M.itemFor[id].opts[0].key,n,selected})
function draft(p) {
  p.updateCart([row('color',12),row('gel',1,false)])
  p.checkout()
  p.editDelivery()
}
function details(p) {
  for(const [field,value] of Object.entries({customer:'测试门店',phone:'+39 000 000 0000',address:'Via Prova 0, 20100 Milano MI',contact:'测试收货人'}))p.deliveryInput(evt({field},value))
}

test('同一商品从前台恢复保留数量，清空数量后立即点击不能提交旧值',()=>{
  const d=setup(),p=d.load({product:'color'})
  p.changeOption(evt({i:0},'12'))
  d.enter({path:'pages/store/index',query:{product:'color'}})
  assert.equal(p.data.choice.qty,12)
  p.changeOption(evt({i:0},''))
  p.add()
  assert.equal(p.data.cart.count,0)
  p.tidyInput(evt({i:0},'','blur'))
  assert.equal(p.data.choice.qty,0)
  p.updateCart([row('oil',7)])
  p.cartQty(evt({i:0},''))
  p.checkout()
  assert.equal(p.data.history.length,0)
  p.normalizeCart(evt({i:0},'','blur'))
  assert.equal(p.data.cart.qty,1)
})

test('离线网页与收到的分享卡片不代发清单，未填写和未确认均不发送',()=>{
  const d=setup()
  wx.localDemo=null
  const offline=d.load()
  draft(offline)
  assert.equal(offline.data.panel,'receipt')
  assert.equal(offline.data.canSend,false)
  const device=setup(),p=device.load({s:M.encode([row('color',1)])})
  assert.equal(p.data.canSend,false)
  draft(p)
  p.submitList()
  assert.match(p.data.sendError,/门店/)
  details(p)
  p.submitList()
  assert.match(p.data.sendError,/确认/)
  p.deliveryInput(evt({field:'phone'},'123'))
  p.toggleConsent()
  p.submitList()
  assert.match(p.data.sendError,/电话/)
  assert.equal(device.calls.length,0)
})

test('配送资料不出现在分享卡片，连续发送只有一次请求，成功后清理已选商品及本机配送资料',()=>{
  const d=setup(),p=d.load()
  draft(p)
  details(p)
  p.toggleConsent()
  p.submitList()
  p.submitList()
  assert.equal(d.calls.length,1)
  const call=d.calls[0]
  assert.deepEqual(call.data.rows,[{key:row('color',12).key,n:12}])
  assert.equal(call.data.consent,true)
  assert.equal(call.data.price,undefined)
  assert.equal(p.onShareAppMessage({from:'menu'}).path,'/pages/store/index')
  call.success({statusCode:200,data:{id:'ABCDEF123456',createdAt:new Date().toISOString()}})
  assert.equal(p.data.receipt.sentId,'ABCDEF123456')
  assert.deepEqual(p.rows,[row('gel',1,false)])
  assert.doesNotMatch(JSON.stringify(d.saved),/Prova|测试收货人|000 000|测试门店/)
  assert.doesNotMatch(JSON.stringify(p.onShareAppMessage({from:'button'})),/Prova|测试收货人|000 000|测试门店/)
  const next=d.load()
  next.viewHistory(evt({i:0}))
  assert.equal(next.data.canSend,false)
  next.clearLocal()
  d.modal.success({confirm:false})
  assert.equal(next.data.history.length,1)
  next.clearLocal()
  d.modal.success({confirm:true})
  assert.deepEqual(d.saved,{})
  assert.equal(next.data.history.length,0)
})

test('真实服务已收件但客户端未获回执，重开后重试同一编号，不重复入库',async t=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'lymea-client-'))
  const adminPassword='LocalTest-password_42'
  const server=createServer({dataDir,adminPassword})
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    fs.rmSync(dataDir,{recursive:true,force:true})
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const d=setup()
  wx.localDemo.apiBase='http://127.0.0.1:'+server.address().port+'/lymea'
  const p=d.load()
  draft(p)
  details(p)
  p.toggleConsent()
  p.submitList()
  const headers={'content-type':'application/json'}
  const post=call=>fetch(call.url,{method:'POST',headers,body:JSON.stringify(call.data)}).then(r=>r.json())
  const result=await post(d.calls[0])
  assert.match(result.id,/^[A-F0-9]{12}$/)
  d.calls[0].fail()
  const retry=d.load()
  retry.viewHistory(evt({i:0}))
  retry.editDelivery()
  assert.equal(retry.data.delivery.customer,'测试门店')
  retry.toggleConsent()
  retry.submitList()
  assert.deepEqual(d.calls[0].data,d.calls[1].data)
  const receipt=await post(d.calls[1])
  assert.deepEqual(result,receipt)
  d.calls[1].success({statusCode:200,data:receipt})
  assert.doesNotMatch(JSON.stringify(d.saved),/Prova|测试收货人|000 000|测试门店/)
  const base=wx.localDemo.apiBase+'/api/admin/'
  const adminHeaders={...headers,'X-Lymea-Admin':'1'}
  const login=await fetch(base+'login',{method:'POST',headers:adminHeaders,body:JSON.stringify({password:adminPassword})})
  adminHeaders.cookie=login.headers.get('set-cookie').split(';')[0]
  const inbox=await fetch(base+'lists',{headers:adminHeaders}).then(r=>r.json())
  assert.equal(inbox.total,1)
  assert.equal(inbox.items[0].id,result.id)
  assert.match(inbox.items[0].text,/€22.80/)
  assert.equal(inbox.items[0].contact,'测试收货人')
})

test('本机存储失败时不发请求，过期或更换接收方后清除待重试资料',()=>{
  const d=setup(),p=d.load()
  draft(p)
  details(p)
  p.toggleConsent()
  const save=wx.setStorageSync
  wx.setStorageSync=()=>{throw Error('quota')}
  p.submitList()
  assert.equal(d.calls.length,0)
  wx.setStorageSync=save
  p.submitList()
  d.calls[0].fail()
  const old=clone(d.saved)
  d.saved.history[0].pending.time-=49*3600000
  const expired=d.load()
  expired.viewHistory(evt({i:0}))
  assert.equal(expired.data.canSend,false)
  assert.doesNotMatch(JSON.stringify(d.saved),/Prova/)
  const moved=setup(old)
  wx.localDemo.apiBase='https://other.example/lymea'
  moved.load()
  assert.doesNotMatch(JSON.stringify(moved.saved),/Prova/)
})

test('本机地址只在微信开发者工具开发版启用',()=>{
  const local=require('../miniprogram/data/config')
  local.apiBase='http://127.0.0.1:4188/lymea'
  global.wx={getDeviceInfo:()=>({platform:'ios'}),getAccountInfoSync:()=>({miniProgram:{envVersion:'develop'}})}
  assert.equal(Submit.settings(),null)
  wx.getDeviceInfo=()=>({platform:'devtools'})
  assert.equal(Submit.settings().demo,true)
  wx.getAccountInfoSync=()=>({miniProgram:{envVersion:'release'}})
  assert.equal(Submit.settings(),null)
  local.apiBase=''
})
