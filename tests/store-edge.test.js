'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const M = require('../miniprogram/data/store')

const ids = word => M.findItems(word).map(p=>p.id)
const key = M.itemFor.color.opts[0].key
const row = {key,n:2,selected:true}

test('容量、尺寸和浓度按完整数值搜索，兼容单位间空格及中文单位', ()=>{
  assert.deepEqual(ids('1 L'),['developer','shampoo'])
  assert.deepEqual(ids('10 升'),['refill'])
  assert.deepEqual(ids('15 ml'),['gel','base','top'])
  assert.deepEqual(ids('50ml'),[])
  assert.deepEqual(ids('50 毫升'),[])
  assert(ids('毫升').includes('oil'))
  assert.deepEqual(ids('1 公斤'),['beads'])
  assert.deepEqual(ids('25 毫米'),['brush'])
  assert.deepEqual(ids('5mm'),[])
  assert.deepEqual(ids('双氧奶 20 Vol 6%'),['developer'])
  assert.deepEqual(ids('双氧奶 20 Vol 9%'),[])
  assert.deepEqual(ids('美甲区 · 底胶与封层'),['base','top'])
})

test('损坏缓存不误选、不部分加购、不生成不完整的分享卡片', ()=>{
  const second = {key:M.itemFor.refill.opts[0].key,n:1}
  assert.deepEqual(M.compact([second]),[{...second,selected:true}])
  for(const invalid of [null,{...second,key:{toString:42}},{...second,selected:'false'},
    {...second,selected:0},{...second,n:'2'},{...second,n:1.5},{...second,n:1000}]) {
    const rows = [row, invalid]
    assert.deepEqual(M.compact(rows),[row])
    assert.equal(M.summary(rows).qty,2)
    assert.equal(M.encode(rows),'')
    assert(M.merge([],rows).error)
  }
  const cart = [{...second,n:998,selected:false}]
  assert(M.merge(cart,[row,{...second,n:2}]).error)
  assert.deepEqual(cart,[{...second,n:998,selected:false}])
  assert.deepEqual(M.merge(cart,[second]).rows,[{...second,n:999,selected:true}])
})

test('历史记录和复制文字使用同一份备注，长度截断时保留完整字符', ()=>{
  const note = 'a'.repeat(99)
  const receipt = M.summary([row],'  '+note+'📦  ')
  assert.equal(receipt.note,note)
  assert(receipt.text.includes('备注　'+note+'\n'))
  assert.equal(M.summary([row],'   ').note,'')
  assert(!M.summary([row],'   ').text.includes('备注'))
})

test('购物车快照的价格和库存字段不参与当前报价，取消勾选的规格不随卡片发出', ()=>{
  const rows = [{...row,price:1,soldOut:true},{key:M.itemFor.refill.opts[0].key,n:7,selected:false}]
  assert.equal(M.describe(rows).sum,380)
  const code = M.encode(rows)
  assert.deepEqual(M.decode(code),[row])
  assert.equal(M.decode(code.slice(0,-1)+'3'),null)
  assert.equal(M.encode([row,row]),'')
})

test('改容量和价格后使用新目录，超出分享编码范围时不截断或串号', ()=>{
  const catalogPath = require.resolve('../miniprogram/data/catalog')
  const storePath = require.resolve('../miniprogram/data/store')
  const original = require(catalogPath)
  const saved = require.cache[storePath]
  const data = JSON.parse(JSON.stringify(original))
  const refill = data.products.find(p=>p.id==='refill')
  refill.size='2,5 升'
  refill.price=890
  data.products.push({...refill,id:'extra',options:Array.from({length:1300},(_,i)=>({name:'型号 '+i}))})
  try {
    require.cache[catalogPath].exports=data
    delete require.cache[storePath]
    const changed = require(storePath)
    const old = [{key:M.itemFor.refill.opts[0].key,n:2}]
    assert.equal(changed.decode(M.encode(old)),null)
    assert.equal(changed.describe(old).sum,1780)
    assert.deepEqual(changed.findItems('10 L'),[])
    assert.deepEqual(changed.findItems('5 L'),[])
    assert.equal(changed.findItems('2.5 L').length,2)
    const rows = changed.itemFor.extra.opts.map(o=>({key:o.key,n:999,selected:true}))
    const first = rows.slice(0,100)
    assert.deepEqual(changed.decode(changed.encode(first)),first)
    assert.equal(changed.encode(rows.slice(0,101)),'')
    assert.equal(changed.encode(rows.slice(-1)),'')
    assert.equal(changed.summary(rows).qty,1300*999)
  } finally {
    require.cache[catalogPath].exports=original
    require.cache[storePath]=saved
  }
})
