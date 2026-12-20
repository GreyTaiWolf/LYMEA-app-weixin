'use strict'
// 在项目根目录运行 node tests/v3.test.js。仅使用内存中的示例目录副本，不写入磁盘。
const assert = require('node:assert/strict')
const catalogPath = require.resolve('../miniprogram/data/catalog')
const storePath = require.resolve('../miniprogram/data/store')
const submitPath = require.resolve('../miniprogram/data/submit')
const pagePath = require.resolve('../miniprogram/pages/store/index')
const original = require(catalogPath)
const clone = value => JSON.parse(JSON.stringify(value))
const ids = items => items.map(p => p.id)
const sku = (p, i, n = 1) => ({key:p.opts[i].key, n, selected:true})
const event = (dataset, value) => ({currentTarget:{dataset}, detail:{value}, type:'input'})

// 模拟不同版本的小程序启动，每次重新加载业务代码，让目录索引和分享指纹重新计算。
function launch(data, saved = {}, args = {}) {
  require.cache[catalogPath].exports = clone(data)
  delete require.cache[storePath]
  delete require.cache[submitPath]
  delete require.cache[pagePath]
  const store = require(storePath)
  let config
  const device = {saved:clone(saved)}
  global.Page = options => { config = options }
  global.wx = {
    getWindowInfo:()=>({statusBarHeight:32}),
    getMenuButtonBoundingClientRect:()=>({top:38,height:32}),
    nextTick:fn=>fn(),
    getStorageSync:()=>clone(device.saved),
    setStorageSync:(_, value)=>{ device.saved=clone(value) },
    showToast:opt=>{ device.toast=opt.title },
    showModal:opt=>{ device.modal=opt.title },
    setClipboardData:opt=>{ device.clipboard=opt.data; opt.success() }
  }
  require(pagePath)
  const page = Object.assign({}, config, {
    data:clone(config.data),
    setData(patch, callback) { Object.assign(this.data,patch); if(callback)callback() }
  })
  page.onLoad(args)
  return {store,page,device}
}

function run() {
  const base = launch(original)
  assert.equal(base.store.items.length,38)
  assert.equal(base.store.itemFor.color.priceText,'€1.90')
  assert.equal(base.store.itemFor.gel.priceText,'询价')
  assert.deepEqual(ids(base.page.data.cards),ids(original.products.filter(p=>p.featured)))
  const data = clone(original)
  const product = id => data.products.find(p=>p.id===id)
  for(const p of data.products) p.featured=['color','gel','developer','color-free','oil'].includes(p.id)
  product('color').sku='LY-H-008'
  product('color').pic=1042
  product('color').options[0].price=400
  product('color').options[1].price=90
  product('color').options[1].soldOut=true
  product('color').options[2].price=null
  product('gel').sku='LY-G-502'
  product('gel').options[0].price=210
  product('gel').options[1].soldOut=true
  product('developer').options.forEach(o=>{o.soldOut=true})
  product('color-free').soldOut=true
  product('oil').hidden=true
  product('oil').sku='HIDDEN-912'
  const {store:M,page} = launch(data)
  const {color,gel,developer} = M.itemFor

  // 货号匹配、上下架和精选。短色号不能被其他商品的货号尾数干扰。
  assert.deepEqual(ids(M.findItems('lyh008')),['color'])
  assert.deepEqual(ids(M.findItems('LY-G-502')),['gel'])
  assert.deepEqual(ids(M.findItems('008')),['gel'])
  assert.deepEqual(M.findItems('hidden-912'),[])
  assert.equal(M.itemFor.oil,undefined)
  assert(!M.listZone('hair').sections.some(s=>s.products.some(p=>p.id==='oil')))
  assert.deepEqual(ids(page.data.slides),['color','gel'])
  assert.deepEqual(ids(page.data.cards),['color','gel'])
  assert.equal(page.data.cards[0].pic,1042)
  assert(developer.soldOut && M.itemFor['color-free'].soldOut)
  assert.equal(color.priceText,'€1.90 起')
  assert.equal(color.opts[0].price,400)
  assert.equal(color.opts[2].price,190)
  assert.equal(color.opts[4].price,190)
  assert.equal(gel.minPrice,210)
  assert(gel.mixed && gel.opts[3].price===null)

  // 不可购规格不能混入批量加购、分享或清单。金额不采用购物车传入的旧价格。
  const paid=sku(gel,0,5), quote=sku(gel,3,7), valid=[paid,quote]
  const blocked=[sku(color,1),sku(developer,0),sku(M.itemFor['color-free'],0),sku(base.store.itemFor.oil,0)]
  const stale=valid.concat(blocked)
  assert.deepEqual(M.compact(stale),valid)
  for(const invalid of blocked) {
    assert(M.merge([], [paid,invalid]).error)
    assert.equal(M.encode([paid,invalid]),'')
  }
  const cart=M.describe([{...paid,price:1},quote])
  assert.equal(cart.sum,1050)
  assert.equal(cart.unknown,1)
  assert.equal(cart.qty,12)
  const receipt=M.summary(stale,'')
  assert.deepEqual(receipt.rows,valid)
  assert(receipt.text.includes(gel.sku) && !receipt.text.includes(color.name))
  assert.match(receipt.text,/已标价小计 €10.50\n待询价 1 项/)
  const code=M.encode(valid)
  assert.deepEqual(M.decode(code),valid)

  // 老购物车和收藏在恢复时剔除不可见数据。历史清单保留原文，但不能部分重选。
  const old={rows:stale,history:[{rows:stale,text:'历史原文',revision:'old'}],favs:['oil','gel']}
  const {page:customer,device}=launch(data,old)
  assert.deepEqual(device.saved.rows,valid)
  assert.deepEqual(customer.data.favs,['gel'])
  customer.viewHistory(event({i:0}))
  assert.equal(customer.data.canReorder,false)
  customer.reorder()
  assert.match(device.toast,/缺货/)
  assert.deepEqual(customer.rows,valid)
  customer.openDetail('developer')
  customer.changeOption(event({i:0,step:1}))
  customer.add()
  assert.deepEqual(customer.rows,valid)

  // 在商品内切换色号搜索和仅看已选，确认单价、数量和所选规格都没有串行。
  customer.openDetail('color')
  assert.equal(customer.data.detail.sku,'LY-H-008')
  customer.changeOption(event({i:1,step:1}))
  assert.equal(customer.data.choice.qty,0)
  for(const [term,n] of [['6,0','11'],['1.0','5']]) {
    customer.filterOptions(event({},term))
    assert.equal(customer.data.choice.visible.length,1)
    customer.changeOption(event({i:customer.data.choice.visible[0].i},n))
  }
  customer.showPicked()
  assert.deepEqual(customer.data.choice.visible.map(v=>v.n),[5,11])
  assert.equal(customer.data.choice.total,'€40.90')
  customer.resetOptions()
  customer.add()
  assert.equal(customer.data.cart.sum,5140)
  customer.checkout()
  customer.copy()
  assert(device.clipboard.includes('LY-H-008') && device.clipboard.includes('€51.40'))
  const history=clone(customer.data.history)
  const share=customer.data.shareCode
  const received=launch(data,{}, {s:share})
  assert.equal(received.page.data.receipt.text,device.clipboard)
  assert.equal(received.page.data.cart.count,0)
  received.page.reorder()
  assert.equal(received.page.data.cart.count,28)

  // 只调整文案、图片及对象字段顺序，分享仍可读取；调价后重选须按新价格。
  const revised=clone(data)
  revised.products=revised.products.map(p=>Object.fromEntries(Object.entries(p).reverse()))
  revised.products[0].pic=1
  revised.products[1].desc='新版商品说明'
  revised.products[2].featured=true
  const equivalent=launch(revised).store
  assert.equal(equivalent.revision,M.revision)
  assert.deepEqual(equivalent.decode(code),valid)
  revised.products.find(p=>p.id==='color').options[0].price=500
  const changed=launch(revised,{history})
  assert.notEqual(changed.store.revision,M.revision)
  assert.equal(changed.store.decode(share),null)
  changed.page.viewHistory(event({i:0}))
  assert.equal(changed.page.data.canReorder,true)
  changed.page.reorder()
  assert.equal(changed.page.data.cart.sum,5640)

  // 同名同规格的无货号商品，不能取回另一款商品的待重试收货资料。
  const twins=clone(original)
  twins.products.push({...twins.products.find(p=>p.id==='oil'),id:'oil-second',it:'Altro olio',pic:2})
  const pair=launch(twins)
  const firstOil=sku(pair.store.itemFor.oil,0),secondOil=sku(pair.store.itemFor['oil-second'],0)
  const selection=pair.page
  selection.data.service=wx.localDemo={apiBase:'http://127.0.0.1:4188/lymea',merchant:'测试店',privacyContact:'测试'}
  wx.isPreview=true
  wx.request=opt=>opt.fail()
  selection.updateCart([firstOil])
  selection.checkout()
  const firstText=selection.data.receipt.text
  selection.editDelivery()
  selection.data.delivery={customer:'测试门店',phone:'+39 000 000 0000',address:'Via Prova 0, Milano',contact:''}
  selection.toggleConsent()
  selection.submitList()
  assert(selection.data.receipt.pending)
  selection.close()
  selection.close()
  selection.updateCart([secondOil])
  selection.checkout()
  assert.deepEqual(selection.data.receipt.rows,[secondOil])
  assert.notEqual(selection.data.receipt.text,firstText)
  assert(selection.data.receipt.text.includes('oil-second'))
  assert.equal(selection.data.history.length,2)
  selection.editDelivery()
  assert.equal(selection.data.delivery.customer,'')
  assert.equal(selection.data.receipt.pending,undefined)

  // 不再保留任何内置商品编号或精选标记时，首页仍可打开自动推荐的在售商品。
  const custom=clone(data)
  custom.products.forEach((p,i)=>{p.id='custom-'+i; delete p.featured})
  const fresh=launch(custom)
  assert.deepEqual(fresh.page.data.slides,[])
  assert.deepEqual(ids(fresh.page.data.cards),ids(fresh.store.items.filter(p=>!p.soldOut).slice(0,6)))
  fresh.page.openDetail(fresh.page.data.cards[0].id)
  assert.equal(fresh.page.data.panel,'detail')
  custom.products.forEach(p=>{p.hidden=true})
  const empty=launch(custom)
  assert.deepEqual(empty.page.data.cards,[])
  assert.equal(empty.store.listZone('hair').count,0)
  console.log('通过 V3 测试：默认与自定义目录、搜索、精选、分规格价格、缺货与下架、筛选保留数量、购物车恢复、分享与历史重选。')
}

const savedGlobals={Page:global.Page,wx:global.wx}
const savedModules=[require.cache[storePath],require.cache[pagePath],require.cache[submitPath]]
try { run() } finally {
  require.cache[catalogPath].exports=original
  for(const [i,path] of [storePath,pagePath,submitPath].entries()) {
    if(savedModules[i])require.cache[path]=savedModules[i]
    else delete require.cache[path]
  }
  for(const [name,value] of Object.entries(savedGlobals)) {
    if(value===undefined)delete global[name]
    else global[name]=value
  }
}
