// LYMEA 微信页面的离线浏览器适配层。只实现当前项目用到的 API 和组件。
const $root = document.getElementById('app')
const $cache = Object.create(null)
function $load(id) {
  if ($cache[id]) return $cache[id].exports
  if (!$modules[id]) throw new Error('未打包组件 ' + id)
  const mod = $cache[id] = { exports: {} }
  $modules[id](mod, mod.exports, rel => {
    const parts = rel.startsWith('/') ? [] : id.split('/').slice(0, -1)
    for (const piece of rel.replace(/\.js$/, '').split('/')) {
      if (piece === '..') parts.pop()
      else if (piece && piece !== '.') parts.push(piece)
    }
    return $load(parts.join('/'))
  })
  return mod.exports
}

const $notice = document.getElementById('notice')
let $noticeTimer = 0
const $storage = new Map()
const $trial = window.self !== window.top && location.hash === '#merchant'
const $modal = document.getElementById('modal')
function $dialog(opts) {
  const box = $modal.querySelector('textarea')
  const no = $modal.querySelector('#no'), yes = $modal.querySelector('#yes')
  $modal.querySelector('h3').textContent = opts.title || '提示'
  $modal.querySelector('p').textContent = opts.content || ''
  box.hidden = !opts.manual
  box.value = opts.manual || ''
  no.hidden = opts.showCancel === false
  no.textContent = opts.cancelText || '取消'
  yes.textContent = opts.confirmText || '确定'
  yes.style.background = opts.confirmColor || ''
  const close = confirm => {
    $modal.close()
    const result = {confirm, cancel: !confirm}
    opts.success?.(result)
    opts.complete?.(result)
  }
  no.onclick = () => close(false)
  yes.onclick = () => close(true)
  $modal.oncancel = e => { e.preventDefault(); close(false) }
  $modal.showModal()
  if (opts.manual) { box.focus(); box.select() }
}

function $fallbackCopy(text) {
  const field = document.createElement('textarea')
  const active = document.activeElement
  field.value = text
  field.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px;'
  field.readOnly = true
  document.body.appendChild(field)
  field.focus()
  field.select()
  field.setSelectionRange(0, text.length)
  try {
    return document.execCommand('copy')
  } catch (_) {
    return false
  } finally {
    field.remove()
    active?.focus({preventScroll:true})
  }
}

const wx = {
  isPreview: true,
  // 仅本机联调入口接入收件箱。离线文件、维护工具、其他域名均不启用。
  localDemo: !$trial && location.hostname==='127.0.0.1' && location.pathname==='/lymea/demo/'
    ? {apiBase:location.origin+'/lymea',merchant:'本机测试收件箱',privacyContact:'仅供测试，请勿填写真实资料',demo:true} : null,
  async request(opts) {
    if(!wx.localDemo || opts.url!==wx.localDemo.apiBase+'/api/lists')return opts.fail()
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),opts.timeout)
    try {
      const res=await fetch(opts.url,{method:'POST',headers:opts.header,body:JSON.stringify(opts.data),signal:controller.signal})
      opts.success({statusCode:res.status,data:await res.json()})
    } catch(e) {opts.fail()} finally {clearTimeout(timer)}
  },
  getWindowInfo: () => ({statusBarHeight:0, windowWidth:$root.clientWidth, windowHeight:$root.clientHeight}),
  getSystemInfoSync: () => wx.getWindowInfo(),
  getMenuButtonBoundingClientRect: () => ({top:8,height:36,bottom:44,width:86,left:$root.clientWidth-94,right:$root.clientWidth-8}),
  getStorageSync(key) {
    if ($storage.has(key)) return JSON.parse($storage.get(key))
    if ($trial) return ''
    return JSON.parse(localStorage.getItem('lymea.web.' + key) || '""')
  },
  setStorageSync(key, value) {
    const raw = JSON.stringify(value)
    $storage.set(key, raw)
    if ($trial) return
    // 写入失败由页面控制器捕获，显示持续的本机存储警告。
    localStorage.setItem('lymea.web.' + key, raw)
  },
  removeStorageSync(key) {
    if (!$trial) localStorage.removeItem('lymea.web.' + key)
    $storage.set(key, '""')
  },
  showToast({title, duration}) {
    clearTimeout($noticeTimer)
    $notice.textContent = title
    $notice.hidden = false
    $noticeTimer = setTimeout(wx.hideToast, duration || 1600)
  },
  hideToast() { $notice.hidden = true },
  showModal: $dialog,
  async setClipboardData(opts) {
    let ok = false
    try {
      await navigator.clipboard.writeText(opts.data)
      ok = true
    } catch (_) {
      ok = $fallbackCopy(opts.data)
    }
    const result = {errMsg:'setClipboardData:' + (ok ? 'ok' : 'fail')}
    if (ok) {
      wx.showToast({title:'已复制到剪贴板'})
      opts.success?.(result)
    } else {
      opts.fail?.(result)
      if (!$modal.open) $dialog({
        title:'长按复制清单', content:'浏览器未允许自动复制，请选中下面的文字手动复制。',
        manual:opts.data, showCancel:false, confirmText:'关闭'
      })
    }
    opts.complete?.(result)
  },
  nextTick: fn => queueMicrotask(fn),
  hideKeyboard: () => document.activeElement?.blur()
}

// 模板在 Python 构建时编译，来自顾客的文本只会写入文本节点与输入框。
const $k = (idx, path) => idx + ':' + JSON.stringify(path)
const $s = val => val == null ? '' : String(val)
const $text = (key, val) => ({key,tag:'#',text:$s(val)})
const $v = (key, tag, attrs, children) => ({key,tag,attrs,children})
const $for = (src, fn) => Array.isArray(src) ? src.map(fn) : []
const $tags = {view:'div',text:'span',image:'img','scroll-view':'div',swiper:'div','swiper-item':'div',input:'input',button:'button',textarea:'textarea'}
const $class = {'scroll-view':'wx-scroll',swiper:'wx-swiper','swiper-item':'wx-slide'}
const $bool = v => !!v && v !== 'false'
const $css = str => str.replace(/(-?(?:\d*\.)?\d+)rpx\b/g,'calc(var(--rpx) * $1)')
const $camel = key => key.replace(/-([a-z])/g, (_,c) => c.toUpperCase())
let $page, $pending = false, $callbacks = [], $effects = []

function $fire(el, name, detail={}, ev) {
  const attrs = el._attrs
  if ($bool(attrs.disabled)) return
  const stop = attrs['catch' + name] || attrs['catch:' + name]
  if (stop) ev?.stopPropagation()
  const fn = stop || attrs['bind' + name] || attrs['bind:' + name]
  if (!fn) return
  if (typeof $page[fn] !== 'function') throw new Error('未实现页面事件 ' + fn)
  const self = {id:el.id, dataset:el._data}
  return $page[fn]({
    type:name, detail, currentTarget:self,
    target:ev?.target ? {id:ev.target.id, dataset:ev.target._data || {}} : self
  })
}

function $listeners(el, tag, a) {
  if (a.bindtap || a.catchtap || a['bind:tap'] || a['catch:tap']) {
    el.onclick = ev => $fire(el,'tap',{x:ev.clientX,y:ev.clientY},ev)
    if (!['input','textarea','button'].includes(tag)) {
      el.tabIndex = 0
      el.setAttribute('role','button')
      el.onkeydown = ev => {
        if (ev.target === el && (ev.key === 'Enter' || ev.key === ' ')) {
          ev.preventDefault()
          ev.stopPropagation()
          el.click()
        }
      }
    }
  }
  if (tag === 'input' || tag === 'textarea') {
    const detail = () => ({value:el.value,cursor:el.selectionStart})
    el.oninput = ev => {
      if (ev.isComposing) return
      if (el._attrs.type === 'number' && /\D/.test(el.value)) el.value = el.value.replace(/\D/g,'')
      const changed = $fire(el,'input',detail(),ev)
      if (typeof changed === 'string') el.value = changed
    }
    el.oncompositionend = ev => el.oninput(ev)
    el.onblur = ev => $fire(el,'blur',detail(),ev)
    el.onfocus = ev => $fire(el,'focus',detail(),ev)
    el.onkeydown = ev => {
      if (ev.key === 'Enter' && !ev.isComposing && (tag === 'input' || a.bindconfirm)) {
        ev.preventDefault()
        $fire(el,'confirm',detail(),ev)
      }
    }
  }
  if (tag === 'swiper') $enableSwiper(el)
}

function $update(el, node) {
  const {tag,attrs:a} = node
  if (tag === '#') {
    if (el.data !== node.text) el.data = node.text
    return
  }
  const old = el._attrs || {}
  if (!el._attrs) $listeners(el,tag,a)
  el._attrs = a
  el._data = {}
  for (const key of Object.keys(a)) {
    if (key.startsWith('data-')) el._data[$camel(key.slice(5))] = a[key]
    if ((key.startsWith('aria-') || key.startsWith('data-') || key === 'id') && old[key] !== a[key]) {
      el.setAttribute(key,$s(a[key]))
    }
  }
  const cls = [a.class,$class[tag]].filter(Boolean).join(' ')
  if (el.className !== cls) el.className = cls
  if (a.style !== old.style) el.style.cssText = $css($s(a.style))
  if (el.hidden !== $bool(a.hidden)) el.hidden = $bool(a.hidden)
  if (tag === 'text' && (a['user-select'] || a.selectable)) {
    el.style.webkitUserSelect = 'text'
    el.style.userSelect = 'text'
    el.style.whiteSpace = 'pre-wrap'
  }
  if (tag === 'image' && (old.src !== a.src || old.mode !== a.mode || old.style !== a.style)) {
    const src = '/' + $s(a.src).replace(/^(?:\.\.\/|\.\/|\/)*/,'')
    if ($assets[src]) el.src = $assets[src]
    else if (a.src) console.warn('缺少图片',src)
    el.style.objectFit = ({aspectFit:'contain',aspectFill:'cover',scaleToFill:'fill'})[a.mode] || 'fill'
    if (a.mode === 'widthFix') el.style.height = 'auto'
    el.draggable = false
    el.alt = a['aria-label'] || ''
  }
  if (tag === 'input' || tag === 'textarea') {
    if (old.placeholder !== a.placeholder) el.placeholder = $s(a.placeholder)
    if (old.type !== a.type) el.inputMode = ['number','digit'].includes(a.type) ? 'numeric' : 'text'
    if (old.maxlength !== a.maxlength) {
      if (Number(a.maxlength) >= 0) el.maxLength = Number(a.maxlength)
      else el.removeAttribute('maxlength')
    }
    if (a['confirm-type']) el.enterKeyHint = a['confirm-type']
    if (el.disabled !== $bool(a.disabled)) el.disabled = $bool(a.disabled)
    const value = $s(a.value)
    const editingEmpty = a.type === 'number' && document.activeElement === el && el.value === ''
    if (!editingEmpty && value !== el.value && (a.value !== old.value || document.activeElement !== el)) {
      const cursor = el.selectionStart
      el.value = value
      if (document.activeElement === el && cursor != null) el.setSelectionRange(cursor,cursor)
    }
    if ($bool(a.focus) && !$bool(old.focus)) $effects.push(() => el.focus({preventScroll:true}))
  }
  if (tag === 'button') el.disabled = $bool(a.disabled)
  if (tag === 'scroll-view') {
    if (a['scroll-top'] !== old['scroll-top']) $effects.push(() => {el.scrollTop = Number(a['scroll-top']) || 0})
    if (a['scroll-into-view'] && a['scroll-into-view'] !== old['scroll-into-view']) {
      $effects.push(() => document.getElementById(a['scroll-into-view'])?.scrollIntoView({block:'nearest'}))
    }
  }
  $patch(el, node.children)
  if (tag === 'swiper') el._moveTo(a.current || 0)
}

// 保留同一 wx:key 的 DOM 节点，编辑数量、切换收藏时不重建输入框和滚动区域。
function $patch(parent, children) {
  const before = new Map(Array.from(parent.childNodes, el => [el._key,el]))
  const nodes = children.flat(Infinity).filter(Boolean)
  const keys = new Set(nodes.map(n => n.key))
  for (const [k,el] of before) if (!keys.has(k)) el.remove()
  let next = parent.firstChild
  for (const node of nodes) {
    let el = before.get(node.key)
    if (!el) {
      el = node.tag === '#' ? document.createTextNode('') : document.createElement($tags[node.tag] || 'div')
      el._key = node.key
    }
    before.delete(node.key)
    if (el !== next) parent.insertBefore(el,next)
    $update(el,node)
    next = el.nextSibling
  }
}

// 左右拖动和触摸滑动共享一套事件。保留纵向页面滚动，拖动结束不触发商品点击。
function $enableSwiper(el) {
  let index = 0, drag = null, suppress = 0
  const place = (offset, animate, old = index) => {
    const n = el.children.length
    Array.from(el.children).forEach((slide,i) => {
      let delta = i - index
      if ($bool(el._attrs.circular) && n > 2) {
        if (delta > n/2) delta -= n
        if (delta < -n/2) delta += n
      }
      slide.style.transition = animate && (old === index || i === index || i === old)
        ? 'transform ' + (el._attrs.duration || 280) + 'ms ease' : 'none'
      slide.style.transform = 'translate3d(calc(' + (delta*100) + '% + ' + offset + 'px),0,0)'
      slide.inert = i !== index
    })
  }
  el._moveTo = value => {
    const prev = index
    index = Number(value)
    if (!drag) place(0, prev !== index, prev)
  }
  const go = step => {
    const n = el.children.length
    if (!n) return
    const next = $bool(el._attrs.circular) ? (index+step+n)%n : Math.min(n-1,Math.max(0,index+step))
    if (next === index) { place(0,true); return }
    el._moveTo(next)
    $fire(el,'change',{current:next,source:'touch'})
  }
  el.addEventListener('click', ev => {
    if (performance.now() < suppress) { ev.stopPropagation(); ev.preventDefault() }
  },true)
  el.onkeydown = ev => {
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      ev.preventDefault()
      go(ev.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  el.onpointerdown = ev => {
    if (ev.button !== 0 || !ev.isPrimary) return
    suppress = 0
    drag = {x:ev.clientX,y:ev.clientY,id:ev.pointerId,moved:false}
  }
  el.onpointermove = ev => {
    if (!drag || drag.id !== ev.pointerId) return
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y
    if (!drag.moved) {
      if (Math.abs(dy) > 8 && Math.abs(dx) < Math.abs(dy)) {drag = null;return}
      if (Math.abs(dx) < 7) return
      drag.moved = true
      el.setPointerCapture(ev.pointerId)
    }
    place(dx,false)
  }
  el.onpointerup = ev => {
    if (!drag || drag.id !== ev.pointerId) return
    const {x,moved} = drag
    drag = null
    if (moved) {
      suppress = performance.now() + 320
      const dx = ev.clientX - x
      if (Math.abs(dx) > Math.min(42,el.clientWidth/7)) go(dx < 0 ? 1 : -1)
      else place(0,true)
    }
  }
  el.onpointercancel = () => {drag = null;place(0,true)}
}

function $schedule() {
  if ($pending) return
  $pending = true
  queueMicrotask(() => {
    $pending = false
    const callbacks = $callbacks.splice(0)
    $patch($root,$render($page.data))
    $sheetFocus()
    $effects.splice(0).forEach(fn => fn())
    callbacks.forEach(fn => fn.call($page))
  })
}
// 商品、清单弹层打开后，键盘焦点不能穿透到背后的分类或加购按钮。
let $sheet = null, $beforeSheet = null
function $sheetFocus() {
  const sheet = $root.querySelector('.sheet')
  if (sheet === $sheet) return
  const app = $root.querySelector('.app')
  if (!app) return
  if (sheet) {
    $beforeSheet = document.activeElement
    sheet.setAttribute('role','dialog')
    sheet.setAttribute('aria-modal','true')
    sheet.setAttribute('aria-label',sheet.querySelector('.detailName,.headingTitle')?.textContent || '商品清单')
    sheet.tabIndex = -1
    sheet.focus({preventScroll:true})
  }
  for (const child of app.children) {
    if (child.classList.contains('shade')) child.tabIndex = -1
    else child.inert = !!sheet && child !== sheet
  }
  if (!sheet) {
    if ($beforeSheet?.isConnected) $beforeSheet.focus({preventScroll:true})
    $beforeSheet = null
  }
  $sheet = sheet
}
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape' || ev.isComposing || $modal.open) return
  if ($page.data.panel || $page.data.sub || $page.data.tab !== 'home') $page.back()
})
function Page(config) {
  $page = config
  $page.setData = (fields,cb) => {
    Object.assign($page.data,fields)
    if (cb) $callbacks.push(cb)
    $schedule()
  }
}
$load('pages/store/index')
$page.onLoad?.(Object.fromEntries(new URLSearchParams(location.search)))
$page.onShow?.()
$schedule()
queueMicrotask(() => $page.onReady?.())
