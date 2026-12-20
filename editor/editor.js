/* 商家维护页。所有商品、图片、草稿和文件均在当前浏览器处理。 */
;(function () {
  'use strict'
  const $=id=>document.getElementById(id)
  const {catalog,images}=JSON.parse($('data').textContent)
  const D=window.LyData, X=window.LyExports
  const fields=['name','it','size','unit','sku','price','desc']
  const rows=new Map(),history=[]
  const emptyImage='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
  const compactScreen=()=>matchMedia('(max-width:820px)').matches
  let d,p,paths,shown=[],filterKey='all',listY=0,lastToken='',dirty=0,saved=0,persistTimer,toastTime
  let modalOK=null,previewURL=null,canStore=true
  function el(tag,cls,text) {
    const node=document.createElement(tag)
    if(cls)node.className=cls
    if(text!=null)node.textContent=text
    return node
  }
  function toast(msg){
    $('toast').textContent=msg
    $('toast').hidden=false
    clearTimeout(toastTime)
    toastTime=setTimeout(()=>$('toast').hidden=true,2500)
  }
  function dialog(title,msg,label,action,content) {
    if($('modal').open)$('modal').close()
    $('title').textContent=title
    $('message').textContent=msg
    $('extra').replaceChildren()
    if(content)$('extra').append(content)
    $('ok').textContent=label||'知道了'
    $('cancel').hidden=!action
    $('modal').querySelector('footer').hidden=label===false
    modalOK=action
    $('modal').showModal()
  }
  $('ok').onclick=()=>{
    const action=modalOK
    $('modal').close()
    if(action)action()
  }
  $('dismiss').onclick=$('cancel').onclick=()=>$('modal').close()
  function status(msg,kind){
    $('status').textContent=msg
    $('status').dataset.kind=kind||''
  }
  function snapshot() {
    return {categories:D.clone(d.categories),products:D.clone(d.products),photos:{...d.photos}}
  }
  function before(token) {
    if(token&&token===lastToken)return
    history.push({draft:snapshot(),id:p&&p.id})
    if(history.length>18)history.shift()
    lastToken=token||''
    highlightUndo()
  }
  function pending() {
    dirty++
    if(!canStore)return
    status('正在保存')
    clearTimeout(persistTimer)
    persistTimer=setTimeout(persist,260)
  }
  async function persist(){
    if(!canStore||dirty===saved)return
    const v=dirty
    try {
      await D.save({v:3,data:snapshot(),id:p&&p.id,stamp:Date.now()})
      saved=Math.max(v,saved)
      if(saved===dirty)status('本机已保存','ok')
    } catch(e) {
      status('请手动备份','warn')
      if(canStore)toast('本机保存失败，请导出备份后再关闭')
      canStore=false
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()})
  window.addEventListener('pagehide',persist)
  window.addEventListener('beforeunload',e=>{
    if(dirty!==saved){persist();e.preventDefault();e.returnValue=''}
  })
  function imageFor(pic){return d.photos[pic]||images[pic]||emptyImage}
  const outOfStock=item=>!!item.soldOut||!!(item.options.length&&item.options.every(o=>o.soldOut))
  function updateRow(item){
    const row=rows.get(item.id)
    row.querySelector('img').src=imageFor(item.pic)
    row.querySelector('strong').textContent=item.name.trim()||'新建商品'
    const n=D.cents(item.price)
    const price=n===null?'询价':isNaN(n)?'核对价格':'€'+D.money(n)
    const variation=item.options.some(v=>v.price!=='')?' · 分规格价':''
    row.querySelector('small').textContent=[item.size,price+variation].filter(Boolean).join(' · ')
    const badge=row.querySelector('i')
    badge.textContent=item.hidden?'隐藏':outOfStock(item)?'售罄':item.featured?'精选':''
    badge.className=!item.hidden?'hot':''
  }
  function refreshGroups(old){
    const zone=d.categories.find(c=>c.id===$('category').value)
    $('group').replaceChildren(new Option('全部小类',''))
    $('group').disabled=!zone
    if(zone)for(const g of zone.groups)$('group').add(new Option(g.name,zone.id+'/'+g.id))
    if(old&&paths.has(old))$('group').value=old
  }
  function init(data,id,reset){
    d=data
    paths=D.pathsFor(d.categories)
    const c=reset?'':$('category').value,g=reset?'':$('group').value
    if(reset){$('search').value='';filterKey='all'}
    $('category').replaceChildren(new Option('全部专区',''))
    for(const z of d.categories)$('category').add(new Option(z.name,z.id))
    $('category').value=c
    refreshGroups(g)
    rows.clear()
    const frag=document.createDocumentFragment()
    for(const item of d.products){
      const row=$('rowTpl').content.firstElementChild.cloneNode(true)
      row.dataset.id=item.id
      row.onclick=()=>select(item,true)
      rows.set(item.id,row)
      updateRow(item)
      frag.append(row)
    }
    $('list').replaceChildren(frag)
    select(d.products.find(item=>item.id===id)||d.products[0])
    filter()
    highlightUndo()
  }
  function highlightUndo(){
    $('undo').disabled=!history.length
    $('emptyUndo').disabled=!history.length
    $('undoList').disabled=!history.length
  }
  function filter(choose) {
    const cat=$('category').value,group=$('group').value
    const q=$('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const labels={all:'全部',live:'上架',out:'售罄',off:'隐藏',star:'精选'}
    const counts={all:0,live:0,out:0,off:0,star:0}
    shown=[]
    for(const item of d.products) {
      const inGroup=group?item.paths.includes(group):!cat||item.paths.some(k=>k.startsWith(cat+'/'))
      const words=[item.name,item.it,item.sku,item.id,item.size,...item.options.map(o=>o.name),...item.paths.map(k=>paths.get(k))].join(' ').toLowerCase()
      const valid=inGroup&&q.every(t=>words.includes(t))
      const match={all:true,live:!item.hidden,out:outOfStock(item),off:!!item.hidden,star:!!item.featured}
      if(valid)for(const k in counts)if(match[k])counts[k]++
      const show=valid&&match[filterKey]
      rows.get(item.id).hidden=!show
      if(show)shown.push(item)
    }
    $('quick').replaceChildren()
    for(const k in labels){
      const btn=el('button','',labels[k]+' '+counts[k])
      btn.setAttribute('aria-pressed',String(filterKey===k))
      btn.onclick=()=>{filterKey=k;filter(true)}
      $('quick').append(btn)
    }
    $('count').textContent=shown.length+' / '+d.products.length
    $('nothing').hidden=shown.length>0
    $('bulk').disabled=!shown.length
    if(choose){
      if(shown.length&&!shown.includes(p))select(shown[0])
      $('list').scrollTop=0
    }
  }
  function clearFilters(){
    $('category').value='';$('search').value='';filterKey='all';refreshGroups();filter(true)
  }
  $('reset').onclick=clearFilters
  $('category').onchange=()=>{refreshGroups();filter(true)}
  $('group').onchange=$('search').oninput=()=>filter(true)
  function showEditor(){
    if(compactScreen()){
      if(!document.body.classList.contains('detail'))listY=scrollY
      document.body.classList.add('detail')
    }
    window.scrollTo(0,0)
  }
  $('back').onclick=()=>{
    document.body.classList.remove('detail')
    window.scrollTo(0,listY)
  }
  function select(next,open){
    if(p&&rows.has(p.id))rows.get(p.id).setAttribute('aria-pressed','false')
    p=next;lastToken=''
    $('empty').hidden=!!p
    $('edit').hidden=!p
    if(!p){document.body.classList.remove('detail');return}
    rows.get(p.id).setAttribute('aria-pressed','true')
    fields.forEach(k=>$(k).value=p[k])
    drawPaths()
    drawOptions()
    updateHeading()
    validate()
    if(open)showEditor()
  }
  function updateHeading(){
    $('heading').textContent=p.name.trim()||'新建商品'
    const badge=$('state')
    badge.dataset.kind=p.hidden?'hidden':outOfStock(p)?'out':'live'
    badge.textContent=p.hidden?'已隐藏':outOfStock(p)?'已售罄':'已上架'
    for(const k of ['sale','featured','soldOut'])$(k).setAttribute('aria-checked',String(k==='sale'?!p.hidden:!!p[k]))
    $('pathCount').textContent='已选 '+p.paths.length+' 项'
    $('image').src=imageFor(p.pic)
    $('photo').classList.toggle('emptyPhoto',!p.pic)
  }
  function validate(){
    const errors=D.check(p,d,images)
    $('edit').querySelectorAll('[aria-invalid]').forEach(n=>n.removeAttribute('aria-invalid'))
    let first=null
    for(const e of errors) {
      const n=e.index==null?$(e.field):$('rows').children[e.index]?.querySelector('.'+e.field)
      if(n){n.setAttribute('aria-invalid','true');if(!first)first=n}
    }
    $('errors').textContent=errors.slice(0,3).map(e=>e.msg).join('。')
    $('errors').hidden=!errors.length
    return first
  }
  function change(){
    updateHeading();updateRow(p);filter();validate();pending()
  }
  function validData(includeHidden=false){
    // 未完成的隐藏草稿不影响顾客版本，完整备份与批量编辑仍检查所有商品。
    const source=includeHidden?d:{...d,products:d.products.filter(item=>!item.hidden)}
    const bad=source.products.find(item=>D.check(item,source,images).length)
    if(bad){
      clearFilters();select(bad,true)
      const n=validate()
      n?.focus({preventScroll:true})
      n?.scrollIntoView({block:'center'})
      toast(D.check(bad,source,images)[0].msg)
      return null
    }
    if(!includeHidden&&!source.products.length){toast('请先上架至少一款商品');return null}
    return D.toCatalog(source)
  }
  function drawPaths(){
    $('paths').replaceChildren()
    for(const c of d.categories){
      const row=el('div','zone'),chips=el('div','chips')
      row.append(el('strong','',c.name),chips)
      for(const g of c.groups){
        const id=c.id+'/'+g.id,btn=el('button','chip',g.name)
        btn.dataset.path=id
        btn.setAttribute('aria-label',paths.get(id))
        btn.setAttribute('aria-pressed',String(p.paths.includes(id)))
        btn.onclick=()=>{
          before()
          const selected=new Set(p.paths)
          if(selected.has(id))selected.delete(id);else selected.add(id)
          p.paths=Array.from(paths.keys()).filter(k=>selected.has(k))
          btn.setAttribute('aria-pressed',String(selected.has(id)));change()
        }
        chips.append(btn)
      }
      $('paths').append(row)
    }
  }
  for(const field of fields)$(field).oninput=()=>{before(p.id+'/'+field);p[field]=$(field).value;change()}
  for(const k of ['sale','featured','soldOut'])$(k).onclick=()=>{
    before()
    const prop=k==='sale'?'hidden':k
    p[prop]=!p[prop]
    change()
  }
  function drawOptions(){
    const wrap=$('rows')
    wrap.replaceChildren()
    $('optionCount').textContent=p.options.length+' 项'
    $('noOptions').hidden=!!p.options.length
    $('optHeader').hidden=!p.options.length
    const frag=document.createDocumentFragment()
    p.options.forEach((v,i)=>{
      const row=$('varTpl').content.firstElementChild.cloneNode(true)
      const f=cls=>row.querySelector('.'+cls)
      const name=f('optName'),price=f('optPrice'),sw=f('swatch'),color=f('hex'),stock=f('stock'),del=f('del'),clear=f('clear')
      for(const [a,title] of [[name,'规格名称'],[price,'规格单价'],[sw,'选择颜色'],[color,'颜色值'],[stock,'售罄'],[del,'删除规格'],[clear,'去掉颜色']])a.setAttribute('aria-label',title+' '+(i+1))
      name.value=v.name;price.value=v.price;stock.checked=!!v.soldOut
      function drawColor(){
        const ok=/^#[0-9a-f]{6}$/i.test(v.color)
        color.value=v.color
        sw.value=ok?v.color:'#ffffff'
        sw.style.outline=ok?'':'1px dashed #c5b7bc'
        clear.disabled=!v.color
      }
      drawColor()
      const update=(k,x)=>{before(p.id+'/'+i+'/'+k);v[k]=x;change()}
      name.oninput=()=>update('name',name.value)
      price.oninput=()=>update('price',price.value)
      color.oninput=()=>{update('color',color.value);drawColor()}
      sw.oninput=()=>{update('color',sw.value.toUpperCase());drawColor()}
      clear.onclick=()=>{update('color','');drawColor()}
      stock.onchange=()=>{before();v.soldOut=stock.checked;change()}
      del.onclick=()=>{
        const remove=()=>{before();p.options.splice(i,1);drawOptions();change()}
        if(!v.name.trim()&&!v.price&&!v.color)remove()
        else dialog('删除规格','移除「'+v.name+'」后，顾客需要重新选择相关规格。','删除',remove)
      }
      frag.append(row)
    })
    wrap.append(frag)
  }
  $('add').onclick=()=>{
    before()
    p.options.push({name:'',price:'',color:''})
    drawOptions();change()
    $('rows').lastElementChild.querySelector('.optName').focus()
  }
  $('paste').onclick=()=>{
    const area=el('textarea')
    area.placeholder='6.0 深金\t#896345\t1.90\n7.0 自然金\t#A87F56\t2.10'
    area.setAttribute('aria-label','粘贴多行规格')
    function ask(note){
      dialog('批量添加规格',note||'每行一个规格。可以从表格复制三列，用制表符分开规格名、颜色值和欧元价。后两列可以留空。','添加到末尾',()=>{
        const lines=area.value.split(/\r?\n/).filter(v=>v.trim())
        if(!lines.length)return ask('请至少粘贴一行。')
        const seen=new Set(p.options.map(v=>v.name.trim().toLowerCase())),rows=[]
        for(const [i,line] of lines.entries()) {
          const columns=line.split('\t').map(s=>s.trim())
          const [name,color='',price='']=columns
          if(!D.validLine(name))return ask('第 '+(i+1)+' 行规格名含无效特殊字符，请重新输入。')
          if(!name||name.length>48||seen.has(name.toLowerCase())||columns.length>3||(color&&!/^#[a-f\d]{6}$/i.test(color))||Number.isNaN(D.cents(price)))
            return ask('第 '+(i+1)+' 行有误。请检查重名、色值或价格。三列之间请用制表符。')
          seen.add(name.toLowerCase());rows.push({name,color,price})
        }
        before();p.options.push(...rows);drawOptions();change();toast('已添加 '+rows.length+' 个规格')
      },area)
      area.focus()
    }
    ask()
  }
  function insert(copy) {
    before()
    const cat=$('category').value
    const path=$('group').value||(cat?cat+'/'+d.categories.find(c=>c.id===cat).groups[0].id:'')
    const entry=copy?D.clone(p):{name:'',it:'',sku:'',size:'',unit:'件',price:'',pic:0,options:[],desc:'',paths:path?[path]:[]}
    entry.id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)
    if(copy){
      entry.sku=''
      entry.name=D.copyName(entry.name)
      delete entry.featured
    }
    d.products.unshift(entry)
    init(d,entry.id,true)
    $('list').scrollTop=0;showEditor()
    $('name').focus({preventScroll:true});$('name').select()
    pending()
  }
  $('new').onclick=$('emptyAdd').onclick=()=>insert(false)
  $('duplicate').onclick=()=>insert(true)
  $('delete').onclick=()=>dialog('删除商品','将从本机草稿移除「'+(p.name||'未命名商品')+'」和全部规格。如果只是暂时停售，可以关闭上架展示。','确认删除',()=>{
    before()
    const index=d.products.indexOf(p)
    d.products.splice(index,1)
    init(d,d.products[Math.min(index,d.products.length-1)]?.id,true)
    $('back').click();pending();toast('商品已移除，可撤销')
  })
  $('undoList').onclick=$('emptyUndo').onclick=$('undo').onclick=()=>{
    if(!history.length)return
    const h=history.pop()
    init(h.draft,h.id,true);pending()
    if(!p)document.body.classList.remove('detail')
    toast('已撤销上次修改')
  }
  $('bulk').onclick=()=>{
    const data=validData(true)
    if(!data||!shown.length)return
    const ids=shown.map(x=>x.id)
    window.LyBulk.open({data,ids,commit:products=>{
      before()
      init(D.fromCatalog({...data,products}),p?.id,false)
      pending();toast('已应用批量修改，可撤销')
    }})
  }
  $('groups').onclick=$('manage').onclick=()=>{
    // 分类调整可在填写新品途中进行，价格输入保留原始字符串。
    const data=snapshot()
    window.LyGroups.open({data,commit:(categories,products)=>{
      before();init({categories,products,photos:d.photos},p?.id,true)
      pending();toast('已更新二级分类')
    }})
  }
  $('gallery').onclick=()=>{
    const grid=el('div','gallery')
    const labels=new Map(catalog.products.concat(d.products).map(item=>[item.pic,item.name]))
    for(const id of Object.keys({...images,...d.photos}).map(Number).reverse()){
      const btn=el('button'),img=el('img')
      img.src=imageFor(id);img.alt=labels.get(id)||'自定义图片 '+id
      btn.title=img.alt;btn.dataset.pic=id
      btn.setAttribute('aria-pressed',String(p.pic===id))
      btn.onclick=()=>{$('modal').close();before();p.pic=id;change()}
      btn.append(img);grid.append(btn)
    }
    dialog('选择商品图','选择后只改变当前商品的图片。',false,null,grid)
  }
  $('photo').onclick=()=>$('photoInput').click()
  $('photoInput').onchange=async()=>{
    const file=$('photoInput').files[0],target=p
    $('photoInput').value=''
    if(!file)return
    if(!['image/jpeg','image/webp','image/png'].includes(file.type))return toast('请选用 JPG、PNG 或 WebP 图片')
    const url=URL.createObjectURL(file)
    $('photo').disabled=true
    try {
      const img=new Image()
      img.src=url
      await img.decode()
      if(!img.naturalWidth||!img.naturalHeight)throw Error('无图片')
      const canvas=document.createElement('canvas'),s=512
      canvas.width=canvas.height=s
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,s,s)
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
      const ratio=s/Math.max(img.naturalWidth,img.naturalHeight)
      const w=img.naturalWidth*ratio,h=img.naturalHeight*ratio
      ctx.drawImage(img,(s-w)/2,(s-h)/2,w,h)
      let jpeg=canvas.toDataURL('image/jpeg',.86)
      if(jpeg.length>115000)jpeg=canvas.toDataURL('image/jpeg',.72)
      if(p!==target)return toast('当前商品已切换，请重新选择图片')
      let id=Object.keys(d.photos).find(k=>d.photos[k]===jpeg)
      if(!id){id=1000;while(d.photos[id]||images[id])id++}
      before();d.photos[id]=jpeg;p.pic=Number(id);change();toast('商品图已更新')
    }catch{toast('图片读取失败，请换一张 JPG 或 PNG 图片')}
    finally{$('photo').disabled=false;URL.revokeObjectURL(url)}
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob)
    const link=el('a')
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }
  function stamp(){
    const t=new Date()
    return [t.getFullYear(),t.getMonth()+1,t.getDate(),t.getHours(),t.getMinutes()].map(n=>String(n).padStart(2,'0')).join('')
  }
  $('backup').onclick=()=>{
    const data=validData(true)
    if(!data)return
    download(new Blob([JSON.stringify({version:3,...data},null,2)],{type:'application/json;charset=utf-8'}),'LYMEA-商品备份-'+stamp()+'.json')
    if(!canStore)saved=dirty
    toast('已请求下载备份，含隐藏商品及在用的自定义图片')
  }
  $('import').onclick=()=>$('file').click()
  $('file').onchange=async()=>{
    const file=$('file').files[0]
    $('file').value=''
    if(!file)return
    try {
      const result=D.parseFile(await file.text(),catalog,images)
      await Promise.all(Object.values(result.data.photos).map(async url=>{
        const img=new Image();img.src=url;await img.decode()
        if(!img.naturalWidth||!img.naturalHeight)throw Error('图片内容无效')
      }))
      const extra=result.old?'新版补充的 12 款示例用品将暂时隐藏。':''
      dialog('导入商品目录','文件内有 '+result.data.products.length+' 款商品、'+Object.keys(result.data.photos).length+' 张自定义图。'+extra+'\n导入会替换当前草稿，建议先备份。','确认导入',()=>{
        before();init(D.fromCatalog(result.data),null,true);pending()
        document.body.classList.remove('detail')
        toast('导入完成')
      })
    }catch(e){dialog('无法导入','请使用完整的商品备份 JSON，或旧版导出的 catalog.js。现有草稿已保留。\n'+e.message)}
  }
  $('preview').onclick=()=>{
    const data=validData()
    if(!data)return
    try{
      previewURL=URL.createObjectURL(X.web(data))
      $('phone').src=previewURL+'#merchant';$('device').showModal()
    }catch(e){dialog('无法预览',e.message)}
  }
  $('endPreview').onclick=()=>$('device').close()
  $('device').onclose=()=>{
    $('phone').removeAttribute('src')
    if(previewURL)URL.revokeObjectURL(previewURL)
    previewURL=null
  }
  $('export').onclick=()=>{
    const data=validData()
    if(!data)return
    try {
      const stats=X.stats(data)
      const choices=el('div')
      const size=bytes=>(bytes/1048576).toFixed(2)+' MiB'
      const inputs={}
      function field(id,title,placeholder,type='text'){
        const label=el('label','exportField',title)
        const node=el('input')
        node.id=id
        node.type=type
        node.placeholder=placeholder
        node.autocomplete='off'
        node.spellcheck=false
        node.autocapitalize='none'
        node.oninput=()=>node.setCustomValidity('')
        inputs[id]=node
        label.append(node)
        choices.append(label)
      }
      function project(catalog){
        return X.zip(catalog,inputs.appid.value,{
          apiBase:inputs.apiBase.value,merchant:inputs.merchant.value,privacyContact:inputs.privacyContact.value
        })
      }
      $('modal').addEventListener('close',()=>{
        for(const node of Object.values(inputs))node.value=''
      },{once:true})
      const add=(id,name,sub,make,filename)=>{
        const btn=el('button','sheetChoice')
        btn.id=id
        btn.append(el('strong','',name),el('small','',sub))
        btn.onclick=()=>{
          try{download(make(data),filename);$('modal').close();toast('已请求下载 '+filename)}
          catch(e){
            const node=inputs[e.field]
            if(!node)return dialog('导出失败',e.message)
            node.setCustomValidity(e.message)
            node.reportValidity()
          }
        }
        choices.append(btn)
      }
      add('web','顾客选品页 · HTML','可离线打开，不向商家后台发送清单。',X.web,'LYMEA-选品体验.html')
      choices.append(el('h3','exportTitle','微信工程配置'))
      choices.append(el('small','','下方信息仅写入本次下载的 ZIP。请勿填写 AppSecret 或后台密码。'))
      field('appid','小程序 AppID（选填）','wx 开头的 18 位 AppID')
      field('apiBase','商家后台地址（选填）','https://域名/lymea','url')
      choices.append(el('small','','地址留空时不启用后台提交。填写地址后，请同时填写商家主体和隐私联系邮箱。'))
      field('merchant','商家主体名称（最多 80 字）','对外公示的完整名称')
      field('privacyContact','隐私联系邮箱','用于接收顾客的隐私请求','email')
      add('zip','微信小程序 · ZIP','解压后导入微信开发者工具。AppID 留空将使用测试占位值。',project,'LYMEA-微信工程.zip')
      const visible=data.products.length
      let info='上架 '+visible+' 款，已排除 '+(d.products.length-visible)+' 款隐藏商品。请另存「备份」以便继续编辑。\n微信工程代码与图片约 '+size(stats.bytes)+'，请在开发者工具核对实际包体。'
      if(data.products.every(outOfStock))info+='\n全部上架商品均已售罄，顾客暂时无法选品。'
      if(stats.large){
        const warning=el('p','sizeWarning','工程较大，可压缩商品图后下载。只处理导出副本，原图和草稿会保留。')
        warning.setAttribute('role','status')
        const shrink=el('button','','压缩商品图')
        shrink.id='shrink'
        choices.append(warning,shrink)
        shrink.onclick=async()=>{
          shrink.disabled=true
          shrink.textContent='正在压缩…'
          try{
            const result=await X.shrink(data)
            shrink.remove()
            warning.textContent=result.count?'已压缩 '+result.count+' 张，工程约 '+size(result.bytes)+'。':'未找到可进一步压缩的图片。'
            if(result.large)warning.textContent+=' 工程仍较大，请考虑减少图片数量。'
            if(result.count)add('compactZip','下载压缩图片版 · ZIP','导入后请在真机核对图片清晰度及包体。',()=>project(result.data),'LYMEA-微信工程-精简版.zip')
          }catch{
            shrink.remove()
            warning.textContent='图片压缩失败，请检查图片或下载上方原版 ZIP。'
          }
        }
      }
      dialog('导出最新目录',info,false,null,choices)
    }catch(e){dialog('暂时无法导出',e.message)}
  }
  $('help').onclick=()=>dialog('如何维护商品','新增或复制商品，可以上传照片或选择图库。选择一个或多个二级分类，再填写规格与单价。默认价留空表示询价，规格价留空则沿用默认价。\n\n批量管理针对列表筛选出的商品，可用 CSV 交换价格和状态。清单不自动扣减库存。\n\n草稿保存在当前浏览器。用「备份」保存含自定义图片的 JSON，换设备时用「导入」恢复。\n\n预览通过后，可分别导出顾客 HTML 和微信工程 ZIP。修改后要重新导出，已发出的文件不会同步更新。')
  async function boot(){
    init(D.fromCatalog(catalog),null,true)
    try{
      const data=await D.read()
      if(!dirty&&data?.v===3&&Array.isArray(data.data?.products)) {
        init(data.data,data.id,true);status('已恢复本机草稿','ok')
      } else if(!dirty)status('本机草稿','ok')
    }catch{
      canStore=false
      status('请手动备份','warn')
    }
  }
  boot()
})()
