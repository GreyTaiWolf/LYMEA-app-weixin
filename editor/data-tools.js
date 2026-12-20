/* 维护数据与顾客目录的转换。导入始终按数据处理，不运行文件中的代码。 */
;(function () {
  'use strict'
  const clone = obj=>JSON.parse(JSON.stringify(obj))
  const requireThat=(ok,msg)=>{if(!ok)throw new Error(msg)}
  const has=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k)
  const money=n=>n==null?'':(n/100).toFixed(2)
  function isJPEG(url) {
    if(typeof url!=='string'||!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(url))return false
    const size=url.length-'data:image/jpeg;base64,'.length
    return size>=8&&size%4===0&&atob(url.slice(-8)).endsWith('\xff\xd9')
  }
  function cents(input) {
    const s=String(input==null?'':input).trim().replace(',','.')
    if(!s)return null
    if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(s)) return NaN
    const [u,f='']=s.split('.')
    const n=Number(u)*100+Number(f.padEnd(2,'0'))
    return n>0&&n<=99999999?n:NaN
  }
  function pathsFor(cats) {
    return new Map(cats.flatMap(c=>c.groups.map(g=>[c.id+'/'+g.id, c.name+' · '+g.name])))
  }
  function fromCatalog(data) {
    const rows=clone(data.products)
    rows.forEach(p=>{
      p.sku=p.sku||''
      p.it=p.it||''
      p.price=money(p.price)
      p.options.forEach(o=>{o.price=money(o.price);o.color=o.color||''})
    })
    return {categories:clone(data.categories),products:rows,photos:{...data.photos}}
  }
  function toCatalog(d) {
    const out={categories:clone(d.categories),products:[],photos:{}}
    for(const p of d.products) {
      const row={id:p.id,name:p.name.trim(),it:p.it.trim(),size:p.size.trim(),unit:p.unit.trim(),price:cents(p.price),pic:p.pic,options:[],desc:p.desc.trim(),paths:p.paths.slice()}
      if(p.sku.trim())row.sku=p.sku.trim()
      for(const field of ['hidden','featured','soldOut'])if(p[field])row[field]=true
      for(const o of p.options) {
        const v={name:o.name.trim(),color:o.color.trim().toUpperCase()}
        if(o.soldOut)v.soldOut=true
        const n=cents(o.price)
        if(n!=null)v.price=n
        row.options.push(v)
      }
      out.products.push(row)
      if(has(d.photos,p.pic))out.photos[p.pic]=d.photos[p.pic]
    }
    return out
  }
  const limits={name:40,it:100,size:32,unit:6,sku:40,desc:600}
  // 清单字段需要和收件服务的单行文字规则一致。u 模式仅匹配未配对的代理码元。
  const validLine=s=>!/[\u0000-\u001f\u007f\u2028\u2029\ud800-\udfff]/u.test(s)
  const copyName=name=>name.slice(0,35).replace(/[\ud800-\udbff]$/,'')+'（副本）'
  function check(p,d,images){
    const issues=[]
    const add=(field,msg,index)=>issues.push({field,msg,index})
    const paths=pathsFor(d.categories)
    if(!images[p.pic]&&!d.photos[p.pic])add('photo','请上传图片或从图库选择')
    if(!p.paths.length||p.paths.some(k=>!paths.has(k)))add('paths','请至少选择一个有效小类')
    for(const [k,v] of [['name','商品名称'],['size','容量或规格'],['unit','销售单位'],['sku','货号']]){
      if(k!=='sku'&&!p[k].trim())add(k,'请填写'+v)
      else if(!validLine(p[k]))add(k,v+'含换行、制表符或无效特殊字符，请重新输入')
    }
    for(const k of Object.keys(limits)) if(p[k].length>limits[k])add(k,'文字超过可填写长度，请缩短')
    if(p.sku.trim() && d.products.some(a=>a.id!==p.id && a.sku.trim().toLowerCase()===p.sku.trim().toLowerCase()))add('sku','货号已经使用，请换一个')
    if(Number.isNaN(cents(p.price)))add('price','价格需大于 0，最多六位整数和两位小数。询价请留空')
    const seen=new Set()
    p.options.forEach((o,i)=>{
      const n=o.name.trim().toLowerCase(),label='第 '+(i+1)+' 项规格'
      if(!validLine(o.name))add('optName',label+'含换行、制表符或无效特殊字符，请重新输入',i)
      else if(!n||seen.has(n)||o.name.length>48)add('optName',label+(!n?'缺少名称':seen.has(n)?'重名':'名称过长'),i)
      seen.add(n)
      if(o.color.trim()&&!/^#[a-f\d]{6}$/i.test(o.color.trim()))add('hex',label+'需要六位色值，例如 #92223C',i)
      if(Number.isNaN(cents(o.price)))add('optPrice',label+'的单价无效',i)
    })
    return issues
  }
  function cleanJSON(text){
    return JSON.parse(text,(key,value)=>{
      requireThat(!['__proto__','constructor','prototype'].includes(key),'不支持的字段')
      return value
    })
  }
  function parseFile(text,base,images){
    let raw=text.replace(/^\uFEFF/,'').trim().replace(/\r\n/g,'\n')
    if(!raw.startsWith('{')){
      const m=raw.match(/^(?:\/\/[^\n]*\n)?\s*module\.exports\s*=\s*\/\*\s*LYMEA_JSON_BEGIN\s*\*\/\s*([\s\S]*?)\s*\/\*\s*LYMEA_JSON_END\s*\*\/;?\s*$/)
      requireThat(m,'请导入 LYMEA 备份 JSON 或旧版 catalog.js')
      raw=m[1]
    }
    const input=cleanJSON(raw)
    requireThat(input&&Array.isArray(input.categories)&&Array.isArray(input.products),'未发现商品目录')
    const old=input.categories.length===10&&input.products.length===26
    let x=input
    if(old) {
      const map=new Map(input.products.map(p=>[p.id,p]))
      requireThat(map.size===26 && base.products.slice(0,26).every(p=>map.has(p.id)),'旧版商品编号不匹配')
      x=clone(base)
      for(const p of x.products) {
        const before=map.get(p.id)
        if(!before){p.hidden=true;continue}
        for(const k of ['name','it','price','size','unit','desc','options'])p[k]=before[k]
      }
    }
    requireThat(x.categories.length===4,'请保留四大专区')
    const validId=s=>typeof s==='string' && /^[a-z][a-z0-9-]{0,60}$/.test(s) && !['constructor','prototype'].includes(s)
    const cats=x.categories.map((c,i)=>{
      const ref=base.categories[i]
      requireThat(c.id===ref.id && c.name===ref.name && typeof c.tagline==='string' && c.tagline.length<=24 && Array.isArray(c.groups),'专区资料不完整')
      // 公开版目录会剔除没有上架商品的小类。重新编辑空专区时，恢复默认可选小类。
      if(!c.groups.length){
        requireThat(!x.products.some(p=>Array.isArray(p.paths)&&p.paths.some(k=>typeof k==='string'&&k.startsWith(c.id+'/'))),'商品引用了空专区')
        return {...ref,groups:clone(ref.groups),tagline:c.tagline||ref.tagline}
      }
      const names=new Set(),ids=new Set()
      const groups=c.groups.map(g=>{
        const key=typeof g.name==='string'&&g.name.trim().normalize('NFKC').toLowerCase()
        requireThat(validId(g.id)&&g.id!=='all'&&key&&g.name.length<=16&&!ids.has(g.id)&&!names.has(key),'小类编号或名称不正确')
        names.add(key);ids.add(g.id)
        return {id:g.id,name:g.name.trim()}
      })
      return {...ref,groups,tagline:c.tagline}
    })
    const photos={}
    for(const [id,url] of Object.entries(x.photos||{})){
      requireThat(/^[1-9]\d{0,8}$/.test(id)&&!has(images,id)&&isJPEG(url),'自定义图片数据异常')
      photos[id]=url
    }
    const prices=v=>v==null || (Number.isSafeInteger(v)&&v>0&&v<=99999999)
    const ids=new Set()
    const rows=x.products.map(p=>{
      requireThat(validId(p.id)&&!ids.has(p.id)&&Number.isSafeInteger(p.pic)&&p.pic>0&&Array.isArray(p.options)&&prices(p.price),'商品编号、图片或单价无效')
      ids.add(p.id)
      requireThat(Array.isArray(p.paths)&&new Set(p.paths).size===p.paths.length&&p.paths.every(v=>typeof v==='string'),'分类资料异常')
      for(const k of ['name','size','unit','desc'])requireThat(typeof p[k]==='string','请核对商品文字')
      for(const k of ['sku','it'])requireThat(p[k]==null||typeof p[k]==='string','货号或外文名格式不正确')
      for(const k of ['featured','hidden','soldOut'])requireThat(!has(p,k)||typeof p[k]==='boolean','上架、售罄或精选状态无效')
      for(const o of p.options)requireThat(typeof o.name==='string'&&typeof o.color==='string'&&prices(o.price)&&(!has(o,'soldOut')||typeof o.soldOut==='boolean'),'规格资料有误')
      return p
    })
    const d=fromCatalog({categories:cats,products:rows,photos})
    for(const p of d.products) {
      const err=check(p,d,images)[0]
      if(err)throw Error('「'+p.name+'」'+err.msg)
    }
    return {data:toCatalog(d),old}
  }
  // 本设备草稿保留原始输入，包括尚未填完整的新品。
  const dbId='lymea-merchant-v3',slot='draft-v3'
  function database(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(dbId,1)
      req.onupgradeneeded=()=>req.result.createObjectStore('work')
      req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('blocked'))
      req.onsuccess=()=>resolve(req.result)
    })
  }
  let db
  async function save(value){
    const conn=await (db||(db=database()))
    return new Promise((resolve,reject)=>{
      const tx=conn.transaction('work','readwrite')
      const store=tx.objectStore('work')
      if(value)store.put(value,slot)
      else store.delete(slot)
      tx.oncomplete=resolve
      tx.onabort=tx.onerror=()=>reject(tx.error)
    })
  }
  async function read(){
    const conn=await (db||(db=database()))
    return new Promise((resolve,reject)=>{
      const req=conn.transaction('work','readonly').objectStore('work').get(slot)
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
  }
  window.LyData={fromCatalog,toCatalog,check,pathsFor,parseFile,read,save,money,cents,clone,isJPEG,validLine,copyName}
})()
