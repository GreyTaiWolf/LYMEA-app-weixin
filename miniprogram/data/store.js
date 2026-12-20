// 商品、搜索、按规格合计及分享编码。金额只在显示时换算成欧元。
const catalog = require('./catalog')
const products = catalog.products.filter(p=>!p.hidden)
const categories = catalog.categories.map(zone=>Object.assign({},zone,{
  groups:zone.groups.filter(group=>products.some(p=>p.paths.includes(zone.id+'/'+group.id)))
}))
const pathIndex = Object.create(null)
categories.forEach(zone=>zone.groups.forEach(group=>{
  pathIndex[zone.id+'/'+group.id] = {zone,group}
}))
const money = cents => '€' + (cents / 100).toFixed(2)
const norm = v => String(v || '').toLowerCase().replace(/[,，]/g, '.').replace(/\s+/g,'')
const units = {毫升:'ml',升:'l',千克:'kg',公斤:'kg',克:'g',毫米:'mm',厘米:'cm'}
const unitAlias = v => v.replace(/(\d)(毫升|升|千克|公斤|克|毫米|厘米)/g,(_,n,u)=>n+units[u])
const measurement = /^\d+(?:\.\d+)?(?:ml|l|kg|g|mm|cm|vol|%|片|卷|只|支|件)$/
function matchesTerm(value,t) {
  // “50 ml”不能命中“150 ml”，“5 mm”也不能命中“25 mm”。
  if(!measurement.test(t))return value.indexOf(t)!==-1
  value=unitAlias(value)
  let i=value.indexOf(t)
  while(i>0 && /[\d.]/.test(value[i-1]))i=value.indexOf(t,i+1)
  return i>=0
}
const serial = v => norm(v).replace(/[-_./]/g,'')
const validPrice = n => Number.isSafeInteger(n) && n > 0
function matchesSku(code,t) {
  const part=serial(t)
  if(!code || !part)return false
  // 短数字通常是色号，而非货号尾数，避免 008 匹配到所有带 008 的货号。
  if(measurement.test(t) || (/^[\d.]+$/.test(t) && part.length<5))return code===part
  return code.indexOf(part)!==-1
}
const hints = {
  color:'染膏 染发剂 染发霜 颜色 tinta 有氨', 'color-free':'染膏 染发剂 无氨 无氨染膏 tinta',
  developer:'双氧水 氧化剂 氧化乳 ossigeno developer', gel:'指甲油 甲油 uv 美甲 光疗胶 半永久 色胶',
  pomade:'男士 发泥', spray:'喷雾', mousse:'泡沫 摩丝 慕斯', refill:'大包装 补充装',
  'powder-black':'炭黑 活性炭', oil:'精华油', file:'搓条 磨条', lamp:'烤灯 照灯'
}
const skus = []
const byKey = Object.create(null)
const itemFor = Object.create(null)
// 货号可留空。只有同名同规格商品会混淆时才在清单及详情补充目录编号。
const labelKey=p=>JSON.stringify([norm(p.name),norm(p.size)])
const unlabelled=Object.create(null)
products.forEach(p=>{
  if(String(p.sku||'').trim())return
  const k=labelKey(p)
  unlabelled[k]=(unlabelled[k]||0)+1
})
const items = products.map(p => {
  const paths = p.paths.filter(k=>pathIndex[k])
  const labels = []
  paths.forEach(k=>{
    const {zone,group} = pathIndex[k]
    const shortName=zone.name.replace(/区$/,'')
    labels.push(zone.name,group.name,zone.name+group.name,shortName+group.name)
    if(group.id==='disposable')labels.push(shortName+'耗材',zone.name+'耗材','一次性耗材','日常耗材')
    if(group.id==='tools')labels.push(shortName+'工具',zone.name+'工具')
    if(group.id==='dye')labels.push('染发漂发','染漂用品')
    if(group.id==='care' && zone.id==='hair')labels.push('洗发护发')
  })
  const swatch = p.options.some(o=>o.color)
  const price = validPrice(p.price) ? p.price : null
  const opts = (p.options.length ? p.options : [{name:'',color:''}]).map(o=>{
    const key=p.id + '|' + o.name
    // 空白规格价沿用商品价。购物车永远以本地目录中该规格的价格和库存为准。
    const unitPrice=validPrice(o.price) ? o.price : price
    const sku = { key, code:skus.length, id:p.id, spec:o.name, color:o.color || '',
      price:unitPrice, priceText:unitPrice==null?'询价':money(unitPrice), soldOut:!!(p.soldOut || o.soldOut) }
    byKey[key]=sku
    skus.push(sku)
    return sku
  })
  const available=opts.filter(o=>!o.soldOut)
  const soldOut=!available.length
  const prices=available.map(o=>o.price).filter(n=>n!=null)
  const minPrice=prices.length ? prices.reduce((a,b)=>Math.min(a,b)) : null
  const mixed=!!prices.length && prices.length<available.length
  const variable=mixed || prices.some(n=>n!==minPrice)
  const priceText=soldOut?'暂时缺货':minPrice==null?'询价':money(minPrice)+(variable?' 起':'')
  const label = soldOut || !p.options.length ? '' : available.length + (swatch ? ' 色可选' : ' 款可选')
  const search = [p.name,p.it,p.size,p.id,hints[p.id],p.size.replace(/ ml/i,'毫升').replace(/ L/i,'升'),p.name.replace('染发膏','染膏')].concat(labels).map(norm)
  const item = {id:p.id,paths,name:p.name,it:p.it,size:p.size,unit:p.unit,price,pic:p.pic,desc:p.desc,
    catalogId:!String(p.sku||'').trim() && unlabelled[labelKey(p)]>1?p.id:'',
    sku:String(p.sku||'').trim(),featured:!!p.featured,soldOut,minPrice,mixed,variable,priceText,opts,swatch,label,search}
  itemFor[p.id]=item
  return item
})
// 同一商品可以关联多个小类。浏览某一专区的“全部”时，每件商品只出现一次。
function listZone(zoneId, groupId) {
  const zone=categories.find(c=>c.id===zoneId) || categories[0]
  const active=zone.groups.find(g=>g.id===groupId)
  const sections=[], seen=Object.create(null)
  const groups=active?[active]:zone.groups
  groups.forEach(g=>{
    const path=zone.id+'/'+g.id
    const list=items.filter(p=>p.paths.includes(path) && !seen[p.id])
    // 本区专用品排在跨区通用品之前。
    list.sort((a,b)=>a.paths.length-b.paths.length)
    list.forEach(p=>{seen[p.id]=true})
    if(list.length)sections.push({id:g.id,name:g.name,products:list})
  })
  return {zone,group:active?active.id:'all',sections,count:Object.keys(seen).length}
}
function findItems(word) {
  const terms = String(word||'').trim().toLowerCase()
    .replace(/(美发|美甲|脱毛|美容)区?[·/、›>\s]+/g,'$1 ')
    .replace(/(\d)\s+(?=(?:ml|l|kg|g|mm|cm|vol)\b|%|毫升|升|千克|公斤|克|毫米|厘米|片|卷|只|支|件)/g,'$1')
    .split(/\s+/).filter(Boolean).map(norm).map(unitAlias)
  const queryCode=serial(word)
  return items.filter(p=>{
    const code=serial(p.sku)
    if(code && queryCode===code)return true
    const remaining=terms.filter(t=>!matchesSku(code,t) && !p.search.some(v=>matchesTerm(v,t)))
    return !remaining.length || p.opts.some(s=>remaining.every(t=>matchesTerm(norm(s.spec),t)))
  })
}
function validQty(v) { return Number.isInteger(v) && v>0 && v<=999 }
function compact(rows) {
  if(!Array.isArray(rows)) return []
  const seen = Object.create(null)
  const list=[]
  rows.forEach(v=>{
    if(!v || typeof v.key!=='string' || !byKey[v.key] || byKey[v.key].soldOut || !validQty(v.n) || seen[v.key]) return
    // 旧版未保存勾选字段，沿用默认勾选。损坏的值不能误当成 true。
    if(v.selected!==undefined && typeof v.selected!=='boolean')return
    seen[v.key]=true
    list.push({key:v.key,n:v.n,selected:v.selected!==false})
  })
  return list
}
// 整批添加。如果有任何一项超过 999 或失效，不提交部分结果。
function merge(rows,add) {
  const next=compact(rows)
  if(Array.isArray(add) && add.some(v=>v && typeof v.key==='string' && byKey[v.key] && byKey[v.key].soldOut))return {error:'清单中有缺货规格，请重新选品'}
  if(!Array.isArray(add) || !add.length || compact(add).length!==add.length) return {error:'清单中有已更改的规格，请重新选品'}
  const existing=Object.create(null)
  next.forEach(row=>{existing[row.key]=row})
  for(let i=0;i<add.length;i++) {
    const v=add[i], old=existing[v.key]
    if(!old) next.push({key:v.key,n:v.n,selected:true})
    else {
      if(old.n+v.n>999) return {error:'同一规格最多选 999 件，请先调整购物车'}
      old.n+=v.n
      old.selected=true
    }
  }
  return {rows:next}
}
function describe(rows) {
  const lines=compact(rows).map(r=>{
    const sku=byKey[r.key], p=itemFor[sku.id]
    return Object.assign({},r,{id:p.id,name:p.name,sku:p.sku,catalogId:p.catalogId,pic:p.pic,unit:p.unit,size:p.size,option:sku.spec,color:sku.color,price:sku.price,
      priceText:sku.priceText,lineText:sku.price==null?'待询价':money(sku.price*r.n)})
  })
  const chosen=lines.filter(x=>x.selected)
  const sum=chosen.reduce((a,x)=>a+(x.price===null?0:x.price*x.n),0)
  const unknown=chosen.filter(x=>x.price===null).length
  const qty=chosen.reduce((n,x)=>n+x.n,0)
  const count=lines.reduce((n,x)=>n+x.n,0)
  const priceText=unknown && unknown===chosen.length ? '待询价' : money(sum)
  return {lines,chosen,sum,priceText,qty,count,unknown,all:!!lines.length && chosen.length===lines.length}
}
function summary(rows,note) {
  const r=describe(rows)
  const remark=typeof note==='string'?note.trim().slice(0,100).replace(/[\ud800-\udbff]$/,''):''
  const text=['LYMÉA PROFESSIONAL · 选品清单', '您好，请帮我确认以下商品的库存和报价。']
  r.chosen.forEach((v,i)=>{
    const ref=v.sku || (v.catalogId?'商品编号 '+v.catalogId:'')
    const heading=(i+1)+'. '+v.name+(ref?' ['+ref+']\n    ':' ')
    text.push(heading+v.size+(v.option?' / '+v.option:'')+' × '+v.n+v.unit+'  '+v.lineText)
  })
  text.push('共 '+r.chosen.length+' 种规格，'+r.qty+' 件')
  if(r.chosen.length>r.unknown) text.push((r.unknown?'已标价小计 ':'参考合计 ')+money(r.sum))
  if(r.unknown) text.push('待询价 '+r.unknown+' 项')
  if(remark) text.push('备注　'+remark)
  text.push('价格、优惠和运费以商家确认为准。')
  return {rows:compact(r.chosen),text:text.join('\n'),qty:r.qty,kinds:r.chosen.length,head:r.chosen.map(x=>x.name).filter((v,i,a)=>a.indexOf(v)===i).slice(0,3).join('、'),note:remark}
}
// 分享时只传 SKU 顺序号及数量。按目录指纹拒绝不兼容版本，接收方再按当前目录计算。
// 校验只用来检测损坏或版本不同。分享清单仅表达采购意向，不具有订单效力。
function hash(s) {
  let h=2166136261
  for(let i=0;i<s.length;i++) h=Math.imul(h^s.charCodeAt(i),16777619)>>>0
  return h.toString(36)
}
// 仅按实际清单内容和可购状态计算，改图片、文案或 JSON 字段顺序不会改变分享码。
// 商品与规格的排列决定分享序号，因此必须保留数组顺序。
const revision=hash(JSON.stringify(items.map(p=>[
  p.id,p.sku,p.name,p.size,p.unit,p.opts.map(o=>[o.spec,o.price,o.soldOut])
])))
const two=n=>('0'+n.toString(36)).slice(-2)
function encode(rows) {
  const clean=compact(rows)
  if(!Array.isArray(rows) || clean.length!==rows.length)return ''
  const valid=clean.filter(x=>x.selected)
  if(!valid.length || valid.length>100 || valid.some(r=>byKey[r.key].code>1295)) return ''
  const s=valid.map(v=>two(byKey[v.key].code)+two(v.n)).join('')
  return hash(revision+'.'+s)+'_'+s
}
function decode(s) {
  if(typeof s!=='string' || !/^[0-9a-z]{1,7}_([0-9a-z]{4}){1,100}$/.test(s)) return null
  const parts=s.split('_'), raw=parts[1], list=[]
  if(parts[0]!==hash(revision+'.'+raw)) return null
  for(let i=0;i<raw.length;i+=4) {
    const sku=skus[parseInt(raw.slice(i,i+2),36)],n=parseInt(raw.slice(i+2,i+4),36)
    if(!sku || sku.soldOut || !validQty(n)) return null
    list.push({key:sku.key,n,selected:true})
  }
  return compact(list).length===list.length?list:null
}
module.exports={categories,items,itemFor,listZone,findItems,byKey,merge,compact,describe,summary,encode,decode,money,revision}
