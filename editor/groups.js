'use strict'
;(function () {
  const css = `
    :host{--accent:#911d38;--line:#eae5e6;--grey:#756c70;--tint:#fbf2f4;color-scheme:light}
    *{box-sizing:border-box}
    dialog{margin:auto;border:0;border-radius:18px;background:#fff;color:#241e21;padding:0;width:min(600px,95vw);max-width:100%;max-height:92vh;max-height:92dvh;box-shadow:0 24px 80px #30141e33;overflow:hidden;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
    dialog[open]{display:flex;flex-direction:column}
    dialog::backdrop{background:#24191d66}
    dialog.ask{width:min(420px,92vw);border-radius:16px}
    .ask::backdrop{background:#27171e40}
    .ask main{padding:24px}
    .ask p{margin:12px 0 0;color:#544b50;line-height:1.75;overflow-wrap:anywhere}
    .ask label{display:block;font-weight:600;margin:18px 0 6px}
    .ask select{width:100%}
    button,input,select{font:inherit;color:inherit;background:#fff;border:1px solid #ded9db;border-radius:8px;outline:none}
    button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:8px 16px;cursor:pointer;white-space:nowrap;transition:background .12s}
    button:disabled{color:#c6c1c3;cursor:default}
    button:focus-visible,input:focus,select:focus{border-color:#b77786;box-shadow:0 0 0 3px #8b193616}
    button:hover:not(:disabled){background:#f8f6f7}
    button.primary{color:white;background:var(--accent);border-color:var(--accent);font-weight:600}
    button.primary:hover:not(:disabled){background:#75142c}
    button.primary:disabled{background:#ba929d;border-color:#ba929d}
    input,select{min-width:0;height:41px;padding:7px 11px}
    input[aria-invalid=true]{border-color:#ad2541;background:#fff7f9}
    input::placeholder{color:#9e9799}
    svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    h2,h3,p{margin:0}
    h2{font-size:20px;font-weight:600}
    h3{font-size:16px;font-weight:600}
    small{font-size:12px;font-weight:400;color:var(--grey)}
    header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:10px}
    header{padding:15px 20px 10px 24px}
    header,nav,footer{flex:none}
    nav{display:grid;grid-template-columns:repeat(4,1fr);margin:0 24px;padding:4px;background:#f6f4f3;border-radius:11px}
    nav button{border:1px solid transparent;color:#665c60;background:none;min-height:38px;padding:6px}
    nav button[aria-pressed=true],nav button[aria-pressed=true]:hover{background:#fff;font-weight:600;color:var(--accent);box-shadow:0 1px 5px #34222612}
    main{padding:20px 24px 24px;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
    .tag{display:grid;align-items:center;grid-template-columns:auto minmax(0,1fr);gap:14px;border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:15px}
    .tag label{font-weight:600}
    .tag small{display:block;margin-top:2px}
    .tag .field{position:relative}
    .tag input{width:100%;padding-right:45px}
    .counter{position:absolute;right:11px;top:11px;font-variant-numeric:tabular-nums}
    .add{padding:6px 12px;color:var(--accent);border-color:#dbc4cb;min-height:36px;font-weight:550}
    .list{display:grid;row-gap:10px;margin-top:14px}
    .group{display:grid;grid-template-columns:21px minmax(0,1fr) 58px 38px 38px 38px;align-items:center;column-gap:7px}
    .group>small{font-variant-numeric:tabular-nums}
    .count{text-align:center}
    .icon{min-height:38px;width:38px;padding:0;color:#63595d}
    .quiet{border-color:transparent}
    .danger:hover:not(:disabled){color:var(--accent);background:var(--tint)}
    .note{margin-top:16px;color:var(--grey);font-size:13px}
    .error{background:#fdf1f4;color:#9b1232;font-size:13px;padding:9px 13px;border-radius:8px;margin:0 24px 12px}
    .error:empty{display:none}
    footer{border-top:1px solid var(--line);padding:15px 24px;justify-content:flex-end}
    footer button{min-width:86px}
    @media(max-width:520px){
      .editor{width:100%;height:100vh;height:100dvh;max-height:100%;border-radius:0}
      header{padding:calc(10px + env(safe-area-inset-top)) 12px 9px 16px}
      h2{font-size:19px}
      nav{margin:0 14px}
      main{padding:17px 14px}
      .error{margin:0 14px 10px}
      footer{padding:13px 14px calc(13px + env(safe-area-inset-bottom))}
      .editor main{flex:1}
      .editor footer button{flex:1;min-height:44px}
      .tag{gap:9px;margin-bottom:13px;padding-bottom:16px}
      input,select{font-size:16px;height:44px;padding-inline:8px}
      .counter{top:13px}
      .group{grid-template-columns:minmax(0,1fr) 43px 38px 38px 38px;column-gap:4px}
      .index{display:none}
      .count{font-size:11px}
      .icon{min-height:42px}
      .ask main{padding:20px}
      .ask footer{padding:14px}
    }
    @media(max-width:359px){
      .icon{width:34px}
      .group{grid-template-columns:minmax(0,1fr) 38px 34px 34px 34px;column-gap:3px}
      .count{font-size:11px}
      .group input{padding-inline:6px}
    }
    @media(max-height:460px){
      header,footer{padding-block:5px}
      .editor{max-height:100dvh;border-radius:0}
      main{padding-block:12px}
    }
  `
  const shapes = {
    up:'M5 11 12 4 19 11 M12 4V20',
    down:'M5 13 12 20 19 13 M12 20V4',
    add:'M12 5V19 M5 12H19',
    close:'M6 6 18 18 M6 18 18 6',
    trash:'M3 6H21 M9 6V3H15V6 M5 6 6 21H18L19 6 M10 10V17 M14 10V17'
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    return node
  }
  function button(text, cls, handler, shape) {
    const b = el('button', cls, text)
    b.type = 'button'
    if (shape) {
      const ns = 'http://www.w3.org/2000/svg'
      const icon = document.createElementNS(ns, 'svg')
      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', shapes[shape])
      icon.setAttribute('viewBox', '0 0 24 24')
      icon.setAttribute('aria-hidden', 'true')
      icon.append(path)
      b.prepend(icon)
    }
    b.onclick = handler
    return b
  }
  function action(label, shape, handler, cls) {
    const b = button('', 'icon ' + (cls || ''), handler, shape)
    b.setAttribute('aria-label', label)
    b.title = label
    return b
  }
  const clean = s => s.trim()
  const key = s => clean(s).normalize('NFKC').toLowerCase()
  const size = s => Array.from(s).length
  const clone = obj => JSON.parse(JSON.stringify(obj))

  function open({ data, commit }) {
    const categories = clone(data.categories)
    const products = clone(data.products)
    const initial = JSON.stringify(categories)
    const usedIds = new Set(categories.flatMap(c => c.groups.map(g => g.id)))
    let next = 0
    function newId() {
      let id
      do { id = 'g' + Date.now().toString(36) + (++next).toString(36) } while (usedIds.has(id))
      usedIds.add(id)
      return id
    }
    const host = el('div')
    const root = host.attachShadow({ mode:'open' })
    const modal = el('dialog','editor')
    const ask = el('dialog','ask')
    const header = el('header')
    const nav = el('nav')
    const body = el('main')
    const error = el('p','error')
    const footer = el('footer')
    modal.setAttribute('aria-label','管理分类')
    nav.setAttribute('aria-label','选择专区')
    error.setAttribute('role','alert')
    const title = el('h2','','管理分类')
    const close = action('关闭','close',cancel,'quiet')
    header.append(title,close)
    footer.append(button('取消','',cancel),button('保存分类','primary',save))
    modal.append(header,nav,body,error,footer)
    root.append(el('style','',css),modal,ask)
    document.body.append(host)
    modal.oncancel = e => { e.preventDefault(); cancel() }
    modal.onclose = () => host.remove()

    // 删除与转移仅作用于此对话框的副本，最后统一保存。
    function confirm(title, message, label, apply, targets) {
      const main = el('main')
      main.append(el('h2','',title),el('p','',message))
      const back = button('返回','',() => ask.close())
      const select = el('select')
      const ok = button(label,'primary',() => {
        if (targets && !select.value) return
        ask.close()
        apply(select.value)
      })
      if (targets) {
        const caption = el('label','','将商品转到')
        caption.htmlFor = 'destination'
        select.id = caption.htmlFor
        select.add(new Option('请选择同一专区的分类',''))
        for (const t of targets) select.add(new Option(clean(t.name),t.id))
        ok.disabled = true
        select.onchange = () => { ok.disabled = !select.value }
        main.append(caption,select)
      }
      const foot = el('footer')
      foot.append(back,ok)
      ask.replaceChildren(main,foot)
      ask.setAttribute('aria-label',title)
      ask.showModal()
      ;(targets ? select : back).focus()
    }
    function cancel() {
      if (initial === JSON.stringify(categories)) { modal.close(); return }
      confirm('放弃分类修改？','本次调整的名称、顺序及商品归属都将恢复。','放弃修改',() => modal.close())
    }

    let zone = categories[0]
    let inputs = []
    function issues(c) {
      const msgs = []
      const tag = clean(c.tagline)
      if (!tag || size(tag) > 7) msgs.push([0,'专区短语需填写 1 至 7 个字'])
      const names = new Set()
      c.groups.forEach((g,i) => {
        const name = key(g.name)
        if (!name || size(clean(g.name)) > 6) msgs.push([i+1,'第 ' + (i+1) + ' 个分类需填写 1 至 6 个字'])
        else if (names.has(name)) msgs.push([i+1,'同一专区的分类名称不能重复'])
        names.add(name)
      })
      return msgs
    }
    function validate(focus) {
      const list = issues(zone)
      inputs.forEach(input => input.removeAttribute('aria-invalid'))
      for (const [i] of list) inputs[i].setAttribute('aria-invalid','true')
      error.textContent = list.length ? zone.name + ' · ' + list[0][1] : ''
      if (list.length && focus) inputs[list[0][0]].focus()
      return !list.length
    }
    function save() {
      for (const c of categories) {
        if (!issues(c).length) continue
        if (zone !== c) switchZone(c)
        validate(true)
        return
      }
      for (const c of categories) {
        c.tagline = clean(c.tagline)
        for (const g of c.groups) g.name = clean(g.name)
      }
      try {
        if (commit(clone(categories),clone(products)) === false) {
          error.textContent = '未能保存，请核对分类和商品归属。'
          return
        }
        modal.close()
      } catch (e) {
        error.textContent = '保存失败，修改仍保留在此窗口。' + (e.message || '')
      }
    }

    function remove(group, count) {
      if (zone.groups.length <= 1) return
      if (count && !validate(true)) return
      const name = clean(group.name)
      const targets = zone.groups.filter(g => g !== group)
      const apply = id => {
        if (count) {
          const old = zone.id + '/' + group.id
          const to = zone.id + '/' + id
          for (const p of products) {
            if (p.paths.includes(old)) p.paths = [...new Set(p.paths.map(k => k === old ? to : k))]
          }
        }
        const index = zone.groups.indexOf(group)
        zone.groups.splice(index,1)
        draw()
        inputs[Math.min(index + 1, zone.groups.length)].focus()
      }
      if (!count && !name) { apply(); return }
      if (!count) {
        confirm('删除空分类？','「' + name + '」下暂无商品。删除后可在保存前取消本次修改。','删除分类',apply)
        return
      }
      confirm('转移商品并删除分类？','「' + name + '」下的 ' + count + ' 款商品将转入下方所选分类。其他归属保持不变，重复归属会自动合并。','转移并删除',apply,targets)
    }
    function move(index, delta) {
      const i = index + delta
      if (i < 0 || i >= zone.groups.length) return
      const g = zone.groups.splice(index,1)[0]
      zone.groups.splice(i,0,g)
      draw()
      inputs[i+1].focus()
    }
    function add() {
      if (!validate(true)) return
      zone.groups.push({ id:newId(), name:'' })
      draw(true)
      inputs[inputs.length - 1].focus()
    }
    function draw(isAdding) {
      const prev = body.scrollTop
      const tag = el('div','tag')
      const label = el('label','','专区短语')
      label.htmlFor = 'shortline'
      label.append(el('small','','首页展示 · 最多 7 字'))
      const field = el('div','field')
      const tagline = el('input')
      tagline.id = label.htmlFor
      tagline.value = zone.tagline
      const counter = el('small','counter',size(clean(zone.tagline)) + '/7')
      tagline.oninput = () => {
        zone.tagline = tagline.value
        counter.textContent = size(clean(zone.tagline)) + '/7'
        validate()
      }
      field.append(tagline,counter)
      tag.append(label,field)
      inputs = [tagline]
      const heading = el('div','row')
      const h3 = el('h3','','商品分类')
      h3.append(el('small','','　' + zone.groups.length + ' 项'))
      heading.append(h3,button('添加分类','add',add,'add'))
      const list = el('div','list')
      const counts = new Map()
      for (const p of products) for (const path of p.paths) counts.set(path,(counts.get(path) || 0) + 1)
      zone.groups.forEach((g,i) => {
        const n = i + 1
        const row = el('div','group')
        const input = el('input')
        input.setAttribute('aria-label','第 ' + n + ' 个分类名称')
        input.placeholder = '分类名称'
        input.value = g.name
        input.oninput = () => { g.name = input.value; validate() }
        inputs.push(input)
        const count = counts.get(zone.id + '/' + g.id) || 0
        const up = action('上移第 ' + n + ' 个分类','up',() => move(i,-1))
        const down = action('下移第 ' + n + ' 个分类','down',() => move(i,1))
        const del = action('删除第 ' + n + ' 个分类','trash',() => remove(g,count),'quiet danger')
        up.disabled = i === 0
        down.disabled = i === zone.groups.length - 1
        del.disabled = zone.groups.length === 1
        if (del.disabled) del.title = '每个专区至少保留一个分类'
        row.append(el('small','index',String(n).padStart(2,'0')),input,el('small','count',count + ' 款'),up,down,del)
        list.append(row)
      })
      body.replaceChildren(tag,heading,list,el('p','note','分类名称最多 6 个字，每个专区至少保留一项。商品数包含已隐藏的商品。'))
      body.scrollTop = prev
      if (isAdding) error.textContent = ''
      else validate()
    }
    function switchZone(c) {
      zone = c
      Array.from(nav.children).forEach((b,i) => b.setAttribute('aria-pressed',String(categories[i] === c)))
      draw()
      body.scrollTop = 0
    }
    for (const c of categories) nav.append(button(c.name,'',() => switchZone(c)))
    switchZone(zone)
    modal.showModal()
    nav.firstElementChild.focus()
  }
  window.LyGroups = { open }
})()
