const M = require('../../data/store')
const tabs = [
  {id:'home',name:'首页',icon:'home'}, {id:'category',name:'分类',icon:'grid'},
  {id:'cart',name:'购物车',icon:'cart'}, {id:'me',name:'个人中心',icon:'user'}
]
const slides = [
  {id:'color',image:'hero',en:'HAIR COLOR',title:'经典染发系列',sub:(M.itemFor.color?M.itemFor.color.size:'')+'   ·   沙龙专业染膏',action:'挑选色号'},
  {id:'gel',image:'gel',en:'GEL POLISH',title:'光疗甲油胶',sub:'从日常裸色到浓郁酒红',action:'挑选色号'},
  {id:'oil',image:'oil',en:'HAIR CARE',title:'沙龙护发精油',sub:'发尾护理与造型系列',action:'查看商品'}
].filter(s=>M.itemFor[s.id] && !M.itemFor[s.id].soldOut)
const sections={all:'全部商品',favorites:'我的收藏',history:'历史清单',search:'搜索商品',help:'选品须知'}
const available=M.items.filter(p=>!p.soldOut)
const marked=available.filter(p=>p.featured)
const featured=marked.length?marked:available.slice(0,6)
const key='lymea.shop.v1'
const dataOf=e=>e.currentTarget.dataset
const toast=t=>wx.showToast({title:t,icon:'none',duration:1850})
const pad=n=>('0'+n).slice(-2)
function timestamp() {
  const d=new Date()
  return d.getFullYear()+'/'+pad(d.getMonth()+1)+'/'+pad(d.getDate())+'  '+pad(d.getHours())+':'+pad(d.getMinutes())
}
function card(p,favs) {
  return {id:p.id,name:p.name,pic:p.pic,size:p.size,it:p.it,label:p.label,priceText:p.priceText,
    sku:p.sku,soldOut:p.soldOut,mixed:p.mixed,variable:p.variable,quoted:p.minPrice==null,
    liked:favs.indexOf(p.id)!==-1,swatch:p.swatch}
}
function tokens(q) {return q.toLowerCase().replace(/[,，]/g,'.').split(/\s+/).filter(Boolean)}
// i 始终对应当前商品的完整选项列表。切换搜索词时只重算可见行，不丢失已选数量。
function rowsForPanel(options,query,onlyPicked) {
  const terms=tokens(query)
  const visible=options.filter(o=>(!onlyPicked || o.n>0) && terms.every(t=>o.spec.toLowerCase().indexOf(t)!==-1))
  const batch=M.describe(options.filter(o=>o.n>0))
  return {options,visible,query,onlyPicked,qty:batch.qty,kinds:batch.chosen.length,
    unknown:batch.unknown,mixed:!!batch.sum && !!batch.unknown,total:batch.priceText}
}
Page({
  data:{
    tabs,slides,slide:0,tab:'home',sub:'',title:'首页',categories:M.categories,category:'hair',group:'all',groups:[],shelves:[],
    query:'',words:['染漂','6.0','双氧奶','甲油胶','脱毛蜡','洗护','美容工具','一次性用品'],
    cards:[],catTop:0,railTop:0,optionTop:0,cart:M.describe([]),favs:[],history:[],panel:'',detail:null,choice:null,
    receipt:null,shareCode:'',preview:false,top:0,barHeight:52,remark:'',storageIssue:false
  },
  onLoad(args) {
    let saved={}, top=0,barHeight=52,storageIssue=false
    try {
      const win=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()
      const menu=wx.getMenuButtonBoundingClientRect()
      top=win.statusBarHeight||0
      if(menu && menu.height>0) barHeight=Math.max(44,Math.min(64,(menu.top-top)*2+menu.height))
    } catch(e) { /* 支持无胶囊的开发环境 */ }
    try { saved=wx.getStorageSync(key)||{} } catch(e) {storageIssue=true}
    this.rows=M.compact(saved.rows)
    const removed=Array.isArray(saved.rows) && this.rows.length!==saved.rows.length
    const favs=Array.isArray(saved.favs)?saved.favs.filter(id=>typeof id==='string' && M.itemFor[id]):[]
    const history=Array.isArray(saved.history)?saved.history.filter(r=>r && typeof r.text==='string' && Array.isArray(r.rows)).slice(0,20):[]
    this.setData({preview:!!wx.isPreview,top,barHeight,cart:M.describe(this.rows),favs,history,storageIssue})
    if(removed)this.persist()
    this.refresh()
    // 从后台点开另一张微信分享卡片时，页面可能已存在。
    if(wx.onAppShow && wx.offAppShow) {
      this.handleEnter=entry=>{
        const q=entry.query||{}
        if(entry.path && entry.path!=='pages/store/index') return
        if(q.s)this.receive(q.s)
        else if(q.product && M.itemFor[q.product])this.openDetail(q.product)
      }
      wx.onAppShow(this.handleEnter)
    }
    if(args && args.s) this.receive(args.s)
    else if(args && M.itemFor[args.product]) this.openDetail(args.product)
    else if(removed)toast('已移除不可选规格，请核对购物车')
    else if(saved.revision && saved.revision!==M.revision && this.rows.length) toast('目录已更新，请核对购物车中的规格和价格')
  },
  onUnload() {if(this.handleEnter && wx.offAppShow)wx.offAppShow(this.handleEnter)},
  onShareAppMessage(e) {
    const d=this.data
    if(e && e.from==='button' && d.panel==='receipt' && d.shareCode) {
      return {title:'LYMÉA 选品清单 · '+d.receipt.kinds+' 种规格 / '+d.receipt.qty+' 件',path:'/pages/store/index?s='+d.shareCode,imageUrl:'/assets/hero.jpg'}
    }
    if(d.panel==='detail' && d.detail) {
      return {title:'LYMÉA · '+d.detail.name+' '+d.detail.size,path:'/pages/store/index?product='+d.detail.id,imageUrl:'/assets/p'+d.detail.pic+'.jpg'}
    }
    return {title:'LYMÉA PROFESSIONAL · 沙龙选品',path:'/pages/store/index',imageUrl:'/assets/hero.jpg'}
  },
  persist() {
    try {
      wx.setStorageSync(key,{rows:this.rows,favs:this.data.favs,history:this.data.history,revision:M.revision})
      if(this.data.storageIssue)this.setData({storageIssue:false})
    } catch(e) {this.setData({storageIssue:true})}
  },
  refresh() {
    const d=this.data
    const toCard=p=>card(p,d.favs)
    if(d.sub==='search') this.setData({cards:d.query.trim()?M.findItems(d.query).map(toCard):[]})
    else if(d.sub==='all') this.setData({cards:M.items.map(toCard)})
    else if(d.sub==='favorites') this.setData({cards:d.favs.map(id=>toCard(M.itemFor[id]))})
    else if(d.tab==='home') this.setData({cards:featured.map(toCard)})
    else if(d.tab==='category') {
      const result=M.listZone(d.category,d.group)
      const shelves=result.sections.map(g=>({id:g.id,name:g.name,products:g.products.map(toCard)}))
      this.setData({category:result.zone.id,group:result.group,groups:result.zone.groups,shelves})
    }
  },
  nav(e) {this.go(dataOf(e).id)},
  go(id,cat) {
    if(wx.hideToast)wx.hideToast()
    const tab=tabs.find(t=>t.id===id)
    const change={tab:id,title:tab.name,sub:'',query:'',panel:''}
    if(cat) {change.category=cat;change.group='all'}
    this.setData(change)
    this.refresh()
    if(id==='category')this.resetList(true)
  },
  back() {
    if(this.data.panel) return this.close()
    if(!this.data.sub) return this.go('home')
    this.setData({sub:'',query:'',title:tabs.find(t=>t.id===this.data.tab).name})
    this.refresh()
  },
  section(e) {
    const sub=dataOf(e).id
    this.setData({sub,title:sections[sub],query:'',panel:''})
    this.refresh()
  },
  typing(e) {this.setData({query:e.detail.value});this.refresh()},
  keyword(e) {this.setData({query:dataOf(e).word||''});this.refresh()},
  categoryTap(e) {this.go('category',dataOf(e).id)},
  groupTap(e) {
    this.setData({group:dataOf(e).id})
    this.refresh()
    this.resetList(false)
  },
  resetList(resetRail) {
    this.setData(resetRail?{catTop:1,railTop:1}:{catTop:1},()=>wx.nextTick(()=>this.setData(resetRail?{catTop:0,railTop:0}:{catTop:0})))
  },
  slideChange(e) {this.setData({slide:e.detail.current})},
  slideTo(e) {this.setData({slide:Number(dataOf(e).index)})},
  like(e) {
    const id=dataOf(e).id, d=this.data
    const was=d.favs.indexOf(id)!==-1
    const favs=was?d.favs.filter(i=>i!==id):[id].concat(d.favs)
    const patch={favs}
    if(d.panel==='detail') patch.detail=Object.assign({},d.detail,{liked:!was})
    this.setData(patch)
    this.refresh();this.persist()
    toast(was?'已取消收藏':'已收藏')
  },
  product(e) {this.openDetail(dataOf(e).id)},
  openDetail(id) {
    if(wx.hideToast)wx.hideToast()
    const p=M.itemFor[id]
    if(!p) return
    const detail=Object.assign(card(p,this.data.favs),{unit:p.unit,desc:p.desc,multiple:p.opts.length>1,searchable:p.opts.length>5})
    const terms=this.data.sub==='search'?tokens(this.data.query):[]
    const opts=p.opts.map(o=>({spec:o.spec,color:o.color,key:o.key,soldOut:o.soldOut,priceText:o.priceText,
      n:p.opts.length===1 && !o.soldOut?1:0,match:terms.some(t=>o.spec.toLowerCase().indexOf(t)!==-1)}))
    const order=opts.filter(o=>o.match).concat(opts.filter(o=>!o.match))
    order.forEach((o,i)=>{o.i=i})
    this.setData({panel:'detail',detail,optionTop:0,choice:rowsForPanel(order,'',false)})
  },
  filterOptions(e) {this.filterChoice(e.detail.value,this.data.choice.onlyPicked)},
  clearOptionSearch() {this.filterChoice('',this.data.choice.onlyPicked)},
  showPicked() {this.filterChoice('',!this.data.choice.onlyPicked)},
  resetOptions() {this.filterChoice('',false)},
  filterChoice(query,onlyPicked) {
    const c=this.data.choice
    this.setData({choice:rowsForPanel(c.options,query,onlyPicked),optionTop:1},()=>wx.nextTick(()=>this.setData({optionTop:0})))
  },
  changeOption(e) {
    const a=dataOf(e),i=Number(a.i), c=this.data.choice
    if(!c || !c.options[i] || this.data.panel!=='detail')return
    const row=c.options[i]
    if(row.soldOut)return toast('该规格暂时缺货')
    if(a.step==null && e.detail.value==='' && e.type==='input')return
    let next=a.step==='toggle'?(row.n?0:1):a.step!=null?row.n+Number(a.step):Number(e.detail.value)
    if(!Number.isFinite(next))next=0
    if(next>999)toast('每种规格最多 999 件')
    const options=c.options.slice()
    options[i]=Object.assign({},row,{n:Math.max(0,Math.min(999,Math.floor(next)))})
    this.setData({choice:rowsForPanel(options,c.query,c.onlyPicked)})
  },
  tidyInput(e) {
    if(e.detail.value==='') this.changeOption(e)
  },
  add() {
    if(this.data.panel!=='detail' || !this.data.choice)return
    if(this.data.detail.soldOut)return toast('该商品暂时缺货')
    const rows=this.data.choice.options.filter(v=>v.n>0)
    if(!rows.length) return toast('请先选择规格和数量')
    const result=M.merge(this.rows,rows)
    if(result.error) return toast(result.error)
    this.updateCart(result.rows)
    toast('已加入购物车 · '+this.data.choice.qty+' 件')
    this.close()
  },
  updateCart(rows) {
    this.rows=M.compact(rows)
    this.setData({cart:M.describe(this.rows),remark:this.rows.length?this.data.remark:''})
    this.persist()
  },
  toggleAll() {
    this.updateCart(this.rows.map(v=>Object.assign({},v,{selected:!this.data.cart.all})))
  },
  cartToggle(e) {
    const i=Number(dataOf(e).i)
    this.updateCart(this.rows.map((v,j)=>j===i?Object.assign({},v,{selected:!v.selected}):v))
  },
  cartQty(e) {
    const a=dataOf(e),i=Number(a.i),v=this.rows[i]
    if(!v)return
    if(a.step==null && e.detail.value==='')return
    const n=a.step==null?Number(e.detail.value):v.n+Number(a.step)
    if(n>999)toast('每种规格最多 999 件')
    const qty=Number.isFinite(n)?Math.min(999,Math.max(1,Math.floor(n))):1
    this.updateCart(this.rows.map((row,j)=>i===j?Object.assign({},row,{n:qty}):row))
  },
  normalizeCart(e) {
    if(e.detail.value==='') {
      const i=Number(dataOf(e).i)
      if(!this.rows[i])return
      this.updateCart(this.rows.map((v,j)=>j===i?Object.assign({},v,{n:1}):v))
    }
  },
  remove(e) {
    const a=dataOf(e), row=this.rows[Number(a.i)]
    wx.showModal({title:row?'移除这个规格？':'清空购物车？',content:row?'其余选品不会改变。':'将移除全部商品，已生成的历史清单会保留。',confirmColor:'#971d38',confirmText:'移除',success:r=>{
      if(r.confirm) this.updateCart(row?this.rows.filter(v=>v.key!==row.key):[])
    }})
  },
  note(e) {this.setData({remark:e.detail.value.slice(0,100)})},
  checkout() {
    if(!this.data.cart.qty)return toast('请先勾选商品')
    const receipt=M.summary(this.rows,this.data.remark.trim())
    receipt.date=timestamp()
    receipt.revision=M.revision
    const history=[receipt].concat(this.data.history.filter(h=>h.text!==receipt.text)).slice(0,20)
    this.setData({history})
    this.persist()
    this.showReceipt(receipt,'new')
  },
  showReceipt(receipt,source) {
    const shareCode=(!receipt.note && receipt.revision===M.revision)?M.encode(receipt.rows):''
    if(wx.hideToast)wx.hideToast()
    const displayLines=receipt.text.split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.replace(/[^\x00-\xff]/g,'XX').length/44)),0)
    const receiptHeight=displayLines*49+223
    const canReorder=!!receipt.rows.length && M.compact(receipt.rows).length===receipt.rows.length
    this.setData({receipt,source,shareCode,receiptHeight,canReorder,panel:'receipt'})
  },
  viewHistory(e) {this.showReceipt(this.data.history[Number(dataOf(e).i)],'old')},
  receive(code) {
    const rows=M.decode(code)
    if(!rows) return wx.showModal({title:'无法读取清单',content:'目录版本已更改或清单不完整，请让对方复制清单文字发送。',showCancel:false})
    this.showReceipt(Object.assign(M.summary(rows,''),{revision:M.revision}),'received')
  },
  copy() {
    wx.setClipboardData({data:this.data.receipt.text,success:()=>toast('已复制，请粘贴到微信聊天'),fail:()=>toast('请长按清单文字手动复制')})
  },
  reorder() {
    const m=M.merge(this.rows,this.data.receipt.rows)
    if(m.error)return toast(m.error)
    this.updateCart(m.rows)
    this.go('cart')
    toast('已加到购物车，请核对数量')
  },
  clearHistory() {
    wx.showModal({title:'清空历史清单？',content:'将删除本机保存的选品记录，购物车会保留。',confirmColor:'#971d38',confirmText:'清空',success:r=>{
      if(r.confirm){this.setData({history:[]});this.persist()}
    }})
  },
  close() {this.setData({panel:''})},
  noop() {}
})
