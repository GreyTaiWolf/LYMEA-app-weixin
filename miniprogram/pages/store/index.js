const M = require('../../data/store')
const Submit = require('../../data/submit')
const blankDelivery=()=>({customer:'',phone:'',address:'',contact:''})
const tabs = [
  {id:'home',name:'首页',icon:'home'}, {id:'category',name:'分类',icon:'grid'},
  {id:'cart',name:'购物车',icon:'cart'}, {id:'me',name:'个人中心',icon:'user'}
]
const slides = [
  {id:'color',image:'hero',en:'HAIR COLOR',title:'经典染发系列',sub:(M.itemFor.color?M.itemFor.color.size:'')+'   ·   沙龙专业染膏',action:'挑选色号'},
  {id:'gel',image:'gel',en:'GEL POLISH',title:'光疗甲油胶',sub:'从日常裸色到浓郁酒红',action:'挑选色号'},
  {id:'oil',image:'oil',en:'HAIR CARE',title:'沙龙护发精油',sub:'发尾护理与造型系列',action:'查看商品'}
].filter(s=>M.itemFor[s.id] && !M.itemFor[s.id].soldOut).map(s=>Object.assign({},s,{title:M.itemFor[s.id].name}))
const sections={all:'全部商品',favorites:'我的收藏',history:'历史清单',search:'搜索商品',help:'选品须知',privacy:'隐私与本机记录'}
const available=M.items.filter(p=>!p.soldOut)
const marked=available.filter(p=>p.featured)
const featured=marked.length?marked:available.slice(0,6)
const zones=M.categories.filter(c=>c.groups.length)
const words=[]
// 每个专区轮流选取有商品的分类，避免改名、下架后热词失效。
for(let i=0;words.length<8 && zones.some(z=>z.groups[i]);i++) {
  for(const z of zones) {
    const g=z.groups[i]
    if(g && words.length<8 && !words.includes(g.name)) words.push(g.name)
  }
}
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
    sku:p.sku,catalogId:p.catalogId,soldOut:p.soldOut,mixed:p.mixed,variable:p.variable,quoted:p.minPrice==null,
    liked:favs.indexOf(p.id)!==-1,swatch:p.swatch}
}
function sameSelection(a,b) {
  return a.revision===b.revision && a.note===b.note && a.rows.length===b.rows.length &&
    a.rows.every((row,i)=>row && b.rows[i] && row.key===b.rows[i].key && row.n===b.rows[i].n && row.selected===b.rows[i].selected)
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
    tabs,slides,slide:0,tab:'home',sub:'',title:'首页',categories:zones,category:zones.length?zones[0].id:'hair',group:'all',groups:[],shelves:[],
    query:'',words,gridTop:0,delivery:blankDelivery(),service:null,sending:false,consent:false,sendError:'',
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
    const favs=Array.isArray(saved.favs)?saved.favs.filter((id,i,all)=>typeof id==='string' && M.itemFor[id] && all.indexOf(id)===i):[]
    const history=Array.isArray(saved.history)?saved.history.filter(r=>r && typeof r.text==='string' && r.text.trim() && Array.isArray(r.rows)).slice(0,20):[]
    const service=Submit.settings()
    let cleaned=Array.isArray(saved.history) && history.length!==saved.history.length
    for(const entry of history) {
      if(entry.pending && !Submit.canRetry(entry,service)) {
        delete entry.pending
        entry.uncertain=true
        cleaned=true
      }
    }
    this.setData({service,preview:!!wx.isPreview,top,barHeight,cart:M.describe(this.rows),favs,history,storageIssue})
    if(removed || cleaned)this.persist()
    this.refresh()
    // 从后台点开另一张微信分享卡片时，页面可能已存在。
    if(wx.onAppShow && wx.offAppShow) {
      this.handleEnter=entry=>{
        const q=entry.query||{}
        if(entry.path && entry.path!=='pages/store/index') return
        const d=this.data
        if(d.sending || d.panel==='delivery')return
        if(q.s) {
          if(d.panel==='receipt' && d.source==='received' && d.shareCode===q.s)return
          this.receive(q.s)
        } else if(typeof q.product==='string' && M.itemFor[q.product]) {
          if(d.panel==='detail' && d.detail.id===q.product)return
          this.openDetail(q.product)
        }
      }
      wx.onAppShow(this.handleEnter)
    }
    if(args && args.s) this.receive(args.s)
    else if(args && typeof args.product==='string' && M.itemFor[args.product]) this.openDetail(args.product)
    else if(args && args.product)toast('商品已下架，请重新选品')
    else if(removed)toast('已移除不可选规格，请核对购物车')
    else if(saved.revision && saved.revision!==M.revision && this.rows.length) toast('目录已更新，请核对购物车中的规格和价格')
  },
  onUnload() {if(this.handleEnter && wx.offAppShow)wx.offAppShow(this.handleEnter)},
  onShareAppMessage(e) {
    const d=this.data
    if(e && e.from==='button' && d.panel==='receipt' && d.shareCode) {
      return {title:'LYMÉA 选品清单 · '+d.receipt.kinds+' 种规格 / '+d.receipt.qty+' 件',path:'/pages/store/index?s='+d.shareCode,imageUrl:'/assets/logo.png'}
    }
    if(d.panel==='detail' && d.detail) {
      return {title:'LYMÉA · '+d.detail.name+' '+d.detail.size,path:'/pages/store/index?product='+d.detail.id,imageUrl:'/assets/p'+d.detail.pic+'.jpg'}
    }
    return {title:'LYMÉA PROFESSIONAL · 沙龙选品',path:'/pages/store/index',imageUrl:'/assets/logo.png'}
  },
  persist(history=this.data.history) {
    try {
      wx.setStorageSync(key,{rows:this.rows,favs:this.data.favs,history,revision:M.revision})
      if(this.data.storageIssue)this.setData({storageIssue:false})
      return true
    } catch(e) {this.setData({storageIssue:true});return false}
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
    this.setData({sub,title:sections[sub],query:'',panel:'',gridTop:1},()=>wx.nextTick(()=>this.setData({gridTop:0})))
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
    this.pendingOption=null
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
    // 清空后继续输入时保持焦点，避免原生 input 的 blur 晚于加购事件。
    if(a.step==null && e.detail.value==='' && e.type==='input'){this.pendingOption=row.key;return}
    if(this.pendingOption===row.key)this.pendingOption=null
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
    if(this.pendingOption)return toast('请填写数量，取消选择请填 0')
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
    if(this.pendingCart && !this.rows.some(v=>v.key===this.pendingCart))this.pendingCart=null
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
    if(a.step==null && e.detail.value===''){this.pendingCart=v.key;return}
    if(this.pendingCart===v.key)this.pendingCart=null
    const n=a.step==null?Number(e.detail.value):v.n+Number(a.step)
    if(n>999)toast('每种规格最多 999 件')
    const qty=Number.isFinite(n)?Math.min(999,Math.max(1,Math.floor(n))):1
    this.updateCart(this.rows.map((row,j)=>i===j?Object.assign({},row,{n:qty}):row))
  },
  normalizeCart(e) {
    if(e.detail.value==='') {
      const i=Number(dataOf(e).i)
      if(!this.rows[i] || this.rows[i].key!==this.pendingCart)return
      this.pendingCart=null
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
    if(this.pendingCart)return toast('请先填写购物车数量')
    if(!this.data.cart.qty)return toast('请先勾选商品')
    const receipt=M.summary(this.rows,this.data.remark.trim())
    receipt.date=timestamp()
    receipt.revision=M.revision
    const previous=this.data.history.find(h=>sameSelection(h,receipt))
    if(previous && previous.pending)return this.showReceipt(previous,'old')
    if(previous && (previous.sentId || previous.uncertain)) {
      return wx.showModal({title:'已有相同清单',content:previous.sentId?'商家已收到清单 '+previous.sentId+'。如需再次补货，可生成新清单。':'原清单未取得回执，请先向商家核对，避免重复发送。',confirmText:'再次补货',cancelText:'查看原单',success:r=>{
        if(r.confirm)this.saveDraft(receipt)
        else this.showReceipt(previous,'old')
      }})
    }
    this.saveDraft(receipt)
  },
  saveDraft(receipt) {
    const history=[receipt].concat(this.data.history.filter(h=>h.sentId || h.pending || !sameSelection(h,receipt))).slice(0,20)
    if(this.data.history.some(h=>h.pending && !history.includes(h)))return toast('请先处理历史清单中未收到回执的记录')
    this.setData({history})
    this.persist()
    this.showReceipt(receipt,'new')
  },
  showReceipt(receipt,source) {
    if(!receipt)return
    const current=receipt.revision===M.revision
    const intact=receipt.rows.length>0 && receipt.rows.every(r=>r && r.selected===true) && M.compact(receipt.rows).length===receipt.rows.length
    const matches=current && intact && M.summary(receipt.rows,receipt.note).text===receipt.text
    const shareCode=(!receipt.note && matches)?M.encode(receipt.rows):''
    if(wx.hideToast)wx.hideToast()
    const displayLines=receipt.text.split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.replace(/[^\x00-\xff]/g,'XX').length/44)),0)
    const receiptHeight=displayLines*49+223
    const canReorder=intact && (!current || matches)
    const retry=Submit.canRetry(receipt,this.data.service)
    const canSend=!!(this.data.service && source!=='received' && !receipt.sentId && !receipt.uncertain && (receipt.pending?retry:matches))
    this.setData({receipt,source,shareCode,receiptHeight,canReorder,outdated:source==='old' && !matches,canSend,panel:'receipt',sendError:''})
  },
  editDelivery() {
    const d=this.data
    if(!d.canSend || d.sending)return
    const pending=d.receipt.pending
    const delivery=blankDelivery()
    if(pending) {
      for(const field of Object.keys(delivery))delivery[field]=pending.data[field]
    }
    this.setData({delivery,consent:false,panel:'delivery',sendError:''})
  },
  deliveryInput(e) {
    const field=dataOf(e).field
    if(this.data.sending || this.data.receipt.pending || !Object.prototype.hasOwnProperty.call(blankDelivery(),field))return
    const value=field==='address'?e.detail.value.replace(/[\r\n]+/g,' '):e.detail.value
    this.setData({delivery:Object.assign({},this.data.delivery,{[field]:value}),sendError:''})
  },
  toggleConsent() {if(!this.data.sending)this.setData({consent:!this.data.consent,sendError:''})},
  privacyInfo() {
    wx.showModal({title:'发送与隐私说明',content:this.data.service.merchant+' 接收门店、收货人、电话、地址、规格、数量及备注，用于联系、核对报价和配送。请确认有权提供这些资料。未获回执时可在 48 小时内重试，收到回执或过期后下次打开时清除本机待重试资料。收件箱默认保留 90 天。查阅、更正或删除请联系 '+this.data.service.privacyContact+'。',showCancel:false})
  },
  replaceReceipt(next) {
    const history=this.data.history.slice()
    const i=history.findIndex(h=>h===this.data.receipt || (h.date===next.date && !h.sentId && sameSelection(h,next)))
    if(i===-1)return false
    history[i]=next
    // 保存失败时仍允许修改尚未发送的地址。已有回执时即使写盘失败也清除内存中的配送资料。
    const saved=this.persist(history)
    if(saved || !next.pending)this.setData({history,receipt:next})
    return saved
  },
  submitList() {
    const d=this.data
    if(d.sending || d.panel!=='delivery' || !d.canSend || !d.service)return
    const error=Submit.validate(d.delivery)
    if(error || !d.consent)return this.setData({sendError:error || '请阅读发送说明并确认后再发送'})
    if(d.receipt.pending && !Submit.canRetry(d.receipt,d.service))return this.setData({sendError:'重试已过期，请先向商家核对。'})
    if(d.receipt.rows.length>500)return this.setData({sendError:'一次最多发送 500 种规格，请返回购物车分批勾选。'})
    const pending=d.receipt.pending || {apiBase:d.service.apiBase,time:Date.now(),data:Submit.prepare(d.receipt,d.delivery)}
    const receipt=Object.assign({},d.receipt,{pending})
    // 请求发出前先保存重试标识。即使中途退出，仍可用同一编号确认结果。
    if(!this.replaceReceipt(receipt))return this.setData({sendError:'本机存储异常，本次未发出请求。请检查存储空间。'})
    this.setData({sending:true,sendError:''})
    Submit.send(pending.data,result=>{
      this.setData({sending:false})
      if(result.uncertain) {
        // 商家可能已经处理或删除原记录，不能把冲突当作一次全新的发送。
        delete receipt.pending
        receipt.uncertain=true
        this.replaceReceipt(receipt)
        this.setData({delivery:blankDelivery(),consent:false,canSend:false,panel:'receipt',source:'old'})
        return
      }
      if(result.error) {
        if(!result.retry) {
          delete receipt.pending
          this.replaceReceipt(receipt)
        }
        return this.setData({sendError:result.error})
      }
      delete receipt.pending
      receipt.sentId=result.id
      receipt.sentAt=result.createdAt
      // 只移除本次已发送且数量未改的勾选项，保留其余购物车内容。
      if(d.source==='new') {
        this.rows=this.rows.filter(v=>!v.selected || !receipt.rows.some(r=>r.key===v.key && r.n===v.n))
        this.setData({cart:M.describe(this.rows),remark:''})
      }
      const saved=this.replaceReceipt(receipt)
      this.setData({delivery:blankDelivery(),consent:false,canSend:false,panel:'receipt',source:'sent'})
      if(!saved)wx.showModal({title:'商家已收到',content:'请记下编号 '+result.id+'。本机存储异常，恢复后请清除本机记录。',showCancel:false})
    })
  },
  viewHistory(e) {this.showReceipt(this.data.history[Number(dataOf(e).i)],'old')},
  receive(code) {
    const rows=M.decode(code)
    if(!rows) return wx.showModal({title:'无法读取清单',content:'目录版本已更改或清单不完整，请让对方复制清单文字发送。',showCancel:false})
    this.showReceipt(Object.assign(M.summary(rows,''),{revision:M.revision}),'received')
  },
  copy() {
    const prefix=this.data.outdated?'【历史清单，目录已更新，请按最新价格和库存重新核对】\n':''
    wx.setClipboardData({data:prefix+this.data.receipt.text,success:()=>toast('已复制，请粘贴到聊天中发送'),fail:()=>toast('请长按清单文字手动复制')})
  },
  reorder() {
    if(!this.data.canReorder)return toast('清单已更改或含缺货规格，请重新选品')
    const m=M.merge(this.rows,this.data.receipt.rows)
    if(m.error)return toast(m.error)
    this.updateCart(m.rows)
    this.go('cart')
    toast('已加到购物车，请核对数量')
  },
  clearHistory() {
    wx.showModal({title:'清空历史清单？',content:'将删除本机记录及待重试资料，购物车和商家收到的清单不变。',confirmColor:'#971d38',confirmText:'清空',success:r=>{
      if(r.confirm) {
        const history=this.data.history
        this.setData({history:[]})
        if(!this.persist()){this.setData({history});toast('清除失败，请稍后重试')}
      }
    }})
  },
  clearLocal() {
    wx.showModal({title:'清除本机记录？',content:'将删除本机的收藏、购物车、历史清单及待重试资料。不会撤回已发给商家的内容。',confirmColor:'#971d38',confirmText:'清除',success:r=>{
      if(!r.confirm)return
      try {wx.removeStorageSync(key)} catch(e) {
        this.setData({storageIssue:true})
        return toast('清除失败，请稍后重试')
      }
      this.rows=[]
      this.pendingCart=this.pendingOption=null
      this.setData({history:[],favs:[],cart:M.describe([]),remark:'',storageIssue:false,receipt:null,shareCode:'',choice:null,detail:null,cards:[],shelves:[],panel:''})
      toast('已清除本机记录')
    }})
  },
  close() {
    if(this.data.sending)return toast('清单发送中，请稍候')
    if(this.data.panel==='delivery')return this.setData({panel:'receipt',delivery:blankDelivery(),consent:false,sendError:''})
    this.setData({panel:'',receipt:null,shareCode:''})
  },
  noop() {}
})
