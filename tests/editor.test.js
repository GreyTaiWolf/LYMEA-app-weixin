'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

// 使用随项目交付的真实图片和模板。加载当前源码，不依赖浏览器或本机商家草稿。
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const embedded = read('商品维护.html').match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]
const {images, catalog} = JSON.parse(embedded)
const document = {
  getElementById: () => ({textContent:embedded}),
  createElement(tag) {
    assert.equal(tag,'canvas')
    return {
      getContext:()=>({drawImage(){}}),
      toDataURL() {
        assert.equal(this.width,384)
        assert.equal(this.height,192)
        return images[2]
      }
    }
  }
}
class Image {
  async decode() {this.naturalWidth=512; this.naturalHeight=256}
}
const context = vm.createContext({document,window:{},Image,TextEncoder,Blob,atob,URL})
for(const file of ['editor/data-tools.js','editor/export-tools.js']) vm.runInContext(read(file),context)
const {LyExports:X,LyData:D} = context.window
const sample = () => JSON.parse(JSON.stringify(catalog))

async function unpack(blob) {
  const zip = Buffer.from(await blob.arrayBuffer())
  const files = new Map()
  let offset = 0
  while(zip.readUInt32LE(offset)===0x04034b50) {
    assert.equal(zip.readUInt16LE(offset+8),0)
    const length = zip.readUInt32LE(offset+18)
    const nameSize = zip.readUInt16LE(offset+26)
    const start = offset+30+nameSize
    const file = zip.toString('utf8',offset+30,start)
    assert.match(file,/^LYMEA-Store\/(project\.config\.json|miniprogram\/.+)$/)
    const name = file.slice('LYMEA-Store/'.length)
    assert(!files.has(name))
    files.set(name,zip.subarray(start,start+length))
    offset = start+length
  }
  assert.equal(zip.readUInt32LE(offset),0x02014b50)
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50)
  assert.equal(zip.readUInt16LE(zip.length-12),files.size)
  assert.equal(zip.readUInt32LE(zip.length-6),offset)
  return files
}

test('公开版仅含上架信息，清理空小类、隐藏图和失效横幅，保留共享图片',async()=>{
  const data = sample()
  const product = id => data.products.find(p=>p.id===id)
  for (const p of data.products) p.hidden=true
  Object.assign(product('color'), {pic:1000, sku:'SECRET_SKU'})
  Object.assign(product('gel'), {hidden:false, internal:'SECRET_COST'})
  const oil = product('oil')
  Object.assign(oil, {hidden:false, soldOut:true, pic:product('gel').pic})
  const paid = product('gel')
  paid.options[0].note='SECRET_NOTE'
  paid.desc='</script><script>1</script> /* LYMEA_JSON_END */'
  data.photos={1000:images[1]}
  data.categories[0].groups.push({id:'secret',name:'SECRET_GROUP'})
  data.categories.find(c=>c.id==='wax').tagline='SECRET_ZONE'
  const files = await unpack(X.zip(data))
  const web = await X.web(data).text()
  const native = files.get('miniprogram/data/catalog.js').toString()
  for(const text of [web,native]) {
    assert.doesNotMatch(text,/SECRET_|<script>1<\/script>/)
    assert.equal(text.split('/* LYMEA_JSON_END */').length,2)
  }
  for(const file of ['hero.jpg','oil.jpg','p1.jpg','p1000.jpg','p6.jpg','zone-wax.jpg','zone-beauty.jpg']) {
    assert(!files.has('miniprogram/assets/'+file))
    assert(!web.includes('"/assets/'+file+'":'))
  }
  for(const file of ['logo.png','gel.jpg','p9.jpg','zone-hair.jpg','zone-nails.jpg']) {
    assert(files.has('miniprogram/assets/'+file))
    assert(web.includes('"/assets/'+file+'":'))
  }
  const restored = D.parseFile(native,catalog,images).data
  assert.equal(restored.products.length,2)
  assert.equal(restored.products.find(p=>p.id==='gel').desc,paid.desc)
  assert(restored.categories.every(c=>c.groups.length))
  const stats = X.stats(data)
  assert.equal(stats.files,files.size-1)
  files.delete('project.config.json')
  assert.equal(stats.bytes,[...files.values()].reduce((s,b)=>s+b.length,0))
  assert.equal(product('color').sku,'SECRET_SKU')
})

test('AppID 只写入用户指定的那份工程，缺少图片和空目录不能导出',async()=>{
  const data = sample()
  const appid = 'wx0123456789abcdef'
  const project = files => JSON.parse(files.get('project.config.json'))
  assert.equal(project(await unpack(X.zip(data,' '+appid+' '))).appid,appid)
  assert.equal(project(await unpack(X.zip(data))).appid,'touristappid')
  assert(!(await X.web(data).text()).includes(appid))
  assert.throws(()=>X.zip(data,'bad-id'),/AppID/)
  data.products[0].pic=9999
  assert.throws(()=>X.web(data),/JPEG/)
  data.products.forEach(p=>{p.hidden=true})
  assert.throws(()=>X.zip(data),/上架/)
})

test('商家配置仅进入本次微信工程，不会进入离线顾客页或下次下载',async()=>{
  const data = sample()
  const settings = {apiBase:'https://shop.example.com/lymea/',merchant:'店铺 </script> A',privacyContact:'privacy@example.com'}
  const files = await unpack(X.zip(data,'wx0123456789abcdef',settings))
  const config = files.get('miniprogram/data/config.js').toString()
  assert(files.has('miniprogram/data/submit.js'))
  assert(!config.includes('</script>'))
  const parse = text => JSON.parse(text.slice('module.exports = '.length))
  assert.deepEqual(parse(config),{...settings,apiBase:'https://shop.example.com/lymea'})
  const bytes = [...files.entries()].filter(([name])=>name.startsWith('miniprogram/')).reduce((n,[,b])=>n+b.length,0)
  assert.equal(bytes,X.stats(data,settings).bytes)
  const fresh = await unpack(X.zip(data))
  assert.deepEqual(parse(fresh.get('miniprogram/data/config.js').toString()),{apiBase:'',merchant:'',privacyContact:''})
  const web = await X.web(data).text()
  assert(!web.includes('shop.example.com') && !web.includes('privacy@example.com'))
  assert(web.includes('module.exports = {"apiBase":"","merchant":"","privacyContact":""}'))
  for (const apiBase of ['http://shop.example.com/lymea','https://shop.example.com/other','https://127.0.0.1/lymea',
    'https://localhost/lymea','https://demo.local/lymea','https://shop.example.com:8080/lymea',
    'https://guest@shop.example.com/lymea','https://shop.example.com/lymea?key=test','https://shop.example.com/lymea#top']) {
    assert.throws(()=>X.zip(data,'',{...settings,apiBase}),e=>e.field==='apiBase')
  }
  for (const merchant of ['   ','店'.repeat(81)]) {
    assert.throws(()=>X.zip(data,'',{...settings,merchant}),e=>e.field==='merchant')
  }
  for (const privacyContact of ['','a@b','a@b..com','a@@example.com']) {
    assert.throws(()=>X.zip(data,'',{...settings,privacyContact}),e=>e.field==='privacyContact')
  }
})

test('压缩仅作用于导出副本，处理共享图后更新大小',async()=>{
  const data = sample()
  assert.equal(X.stats(data).large,false)
  assert.equal((await X.shrink(data)).count,0)
  const large = 'data:image/jpeg;base64,/9j/'+'AAAA'.repeat(600000)+'/9k='
  data.photos={1001:large}
  data.products[0].pic=data.products[1].pic=1001
  assert.equal(X.stats(data).large,true)
  const result = await X.shrink(data)
  assert.equal(result.count,1)
  assert.equal(result.large,false)
  assert.equal(result.data.photos[1001],images[2])
  assert.equal(data.photos[1001],large)
  const files = await unpack(X.zip(result.data))
  assert.equal(files.get('miniprogram/assets/p1001.jpg').toString('base64'),images[2].split(',')[1])
})

test('拒绝重复分类、引用空专区、失效图片和非法价格，合法备份可往返',()=>{
  const parse = data => D.parseFile(JSON.stringify(data),catalog,images).data
  const data = sample()
  data.products[0].pic=1001
  data.photos={1001:images[1]}
  assert.equal(parse(data).photos[1001],images[1])
  for (const suffix of ['AAA','AAAA']) {
    data.photos[1001]='data:image/jpeg;base64,/9j/'+suffix
    assert.throws(()=>parse(data),/自定义图片/)
    assert.throws(()=>X.zip(data),/JPEG/)
  }
  for(const mutate of [
    c=>{c.groups[0].id='all'},
    c=>{c.groups[0].name='NAME';c.groups[1].name='ｎａｍｅ'},
    c=>{c.groups=[]}
  ]) {
    const d = sample()
    mutate(d.categories[0])
    assert.throws(()=>parse(d),/小类|空专区/)
  }
  const d = sample()
  d.products[0].price=0
  assert.throws(()=>parse(d),/单价/)
})
