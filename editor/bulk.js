/* 商品级批量管理。所有修改先留在模态框内，确认时仅写回价格、上架、售罄和推荐状态。 */
;(function () {
  'use strict'
  const flags = {
    hidden:   ['上架', '已上架', '已隐藏'],
    soldOut:  ['库存', '有货', '已售罄'],
    featured: ['推荐', '普通', '已推荐']
  }
  const keys = Object.keys(flags)
  const maxPrice = 99999999
  const euros = n => n == null ? '' : (n / 100).toFixed(2)
  const money = n => n == null ? '询价' : '€' + euros(n)
  function cents(input) {
    const text = input.trim().replace(',', '.')
    if (!text) return null
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return NaN
    const [whole, fraction=''] = text.split('.')
    const n = Number(whole + fraction.padEnd(2, '0'))
    return n >= 1 && n <= maxPrice ? n : NaN
  }
  const priceError = '单价应在 €0.01 至 €999999.99 之间，最多两位小数。留空表示询价。'
  function changes(r) {
    const list = []
    const price = cents(r.text)
    if (r.p.price !== price) list.push(['单价', money(r.p.price), money(price)])
    for (const k of keys) {
      const [,off,on] = flags[k]
      if (!!r.p[k] !== r[k]) list.push([flags[k][0], r[k] ? off : on, r[k] ? on : off])
    }
    return list
  }
  // 只接收当前目录中的固定商品编号，名称须与模板吻合。导出文本不可被表格软件当成公式。
  const header = ['商品编号','商品名称','单价EUR','上架','售罄','推荐']
  const csvID = p => 'ID/' + p.id
  function csvName(p) {
    const s = p.name.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
    return /^[=+@\-＝＋＠－]/u.test(s) ? '品名 ' + s : s
  }
  function exportRows(rows) {
    const values = rows.map(r => [csvID(r.p),csvName(r.p),euros(cents(r.text)),+!r.hidden,+r.soldOut,+r.featured])
    const csv = [header,...values].map(line => line.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
    a.download = 'LYMEA-商品批改.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href),30000)
  }
  function readRows(text,rows) {
    const lines = text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').split('\n')
    while (lines.length && !lines[lines.length-1].trim()) lines.pop()
    if (lines.length < 2) throw Error('文件中没有商品行。')
    const sep = lines[0].includes(';') ? ';' : ','
    // 模板的每个商品只占一行。禁止多行单元格、异常引号及列数不符。
    function parse(line, i) {
      const cells = []
      for (let j = 0; j <= line.length;) {
        let v = ''
        if (line[j] === '"') {
          j++
          while (true) {
            if (j === line.length) throw Error('第 ' + i + ' 行引号不完整。')
            if (line[j] !== '"') v += line[j++]
            else if (line[++j] === '"') v += line[j++]
            else break
          }
        } else {
          while (j < line.length && line[j] !== sep) {
            if (line[j] === '"') throw Error('第 ' + i + ' 行含有异常引号。')
            v += line[j++]
          }
        }
        if (j < line.length && line[j] !== sep) throw Error('第 ' + i + ' 行分隔符错误。')
        cells.push(v)
        j++
      }
      if (cells.length !== header.length) throw Error('第 ' + i + ' 行应为 6 列。')
      return cells
    }
    if (parse(lines[0],1).some((v,i)=>v!==header[i])) throw Error('表头不匹配。请先导出本页的 CSV 模板。')
    const allowed = new Map(rows.map(r => [csvID(r.p),r]))
    return lines.slice(1).map((line,i) => {
      const [id,name,salePrice,visible,sold,recommended] = parse(line,i+2)
      const row = allowed.get(id), prefix = '第 ' + (i+2) + ' 行'
      if (!row || csvName(row.p)!==name) throw Error(prefix + '编号不在勾选范围内、重复或名称已变更。')
      allowed.delete(id)
      const value = cents(salePrice)
      if (Number.isNaN(value)) throw Error(prefix + '价格错误。' + priceError)
      if (![visible,sold,recommended].every(v => v==='0' || v==='1')) throw Error(prefix + '状态只能填 1 或 0。')
      return [row,{text:euros(value),hidden:visible==='0',soldOut:sold==='1',featured:recommended==='1'}]
    })
  }
  const style = `
:host{all:initial}
*{box-sizing:border-box}
[hidden]{display:none!important}
dialog{--red:#911d38;--line:#eae5e6;--ink:#221c20;--muted:#756c6e;--soft:#fcf1f3;
 width:min(990px,96vw);height:min(880px,94vh);height:min(880px,94dvh);max-width:100%;max-height:100%;padding:0;border:0;border-radius:18px;background:white;color:var(--ink);
 font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;box-shadow:0 12px 64px #29142242}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:#21151a60}
h2,h3,p{margin:0}
h2{font-size:20px}
h3{font-size:15px}
small,.small{font-size:12px;color:var(--muted)}
button,input,select{font:inherit;color:inherit;background:white;margin:0;padding:7px 10px;border:1px solid #ded7da;border-radius:8px;min-width:0;min-height:37px}
button{cursor:pointer;white-space:nowrap}
button:hover{background:#faf4f5}
button[disabled]{opacity:.46;cursor:default}
.primary{color:white;background:var(--red);border-color:var(--red);font-weight:550}
.primary:hover{background:#78132a}
input[type=checkbox]{cursor:pointer;accent-color:var(--red);width:17px;height:17px;min-height:17px;flex-shrink:0}
:focus-visible{outline:2px solid #cc8696;outline-offset:1px}
header,footer,.row,.tools,.columns,.change,.toolbar{display:flex;align-items:center;gap:8px}
header,footer{padding:16px 22px;flex:none;justify-content:space-between}
header{border-bottom:1px solid var(--line)}
footer{border-top:1px solid var(--line)}
header p{margin-top:4px}
#close{font:23px/1 Arial;width:36px;border:0;background:#f7f5f5;border-radius:50%}
.scroll{overflow:auto;overscroll-behavior:contain;flex:1;min-height:0;scrollbar-width:thin}
#edit,#review{padding:16px 22px 4px}
.toolbar{justify-content:space-between;flex-wrap:wrap}
#query{max-width:100%;width:250px}
.tools{flex-wrap:wrap;gap:10px;padding:14px;border:1px solid var(--line);border-radius:11px;background:#faf9f8;margin:13px 0 8px;align-items:flex-end}
.tools label{display:grid;gap:4px;font-size:12px;color:var(--muted);flex:1;min-width:94px}
.tools select,.tools input{color:var(--ink);font-size:13px;width:100%;padding-inline:7px}
.tools label:first-child{min-width:117px}
.tools #amountLabel{max-width:146px}
#csv,#upload,#apply{font-size:13px}
#apply{border-color:#d5a5b1;color:var(--red);font-weight:600}
#selection{margin:12px 0 0;background:white;justify-content:space-between;padding:9px 0;color:var(--muted);font-size:13px;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:1}
#selection label{color:var(--ink);padding:4px 0;cursor:pointer}
.columns{padding:13px 0;border-bottom:1px solid var(--line);gap:10px}
.columns:last-child{border-bottom:none}
.columns>.row{flex:1;min-width:0;gap:12px;cursor:pointer}
.item{min-width:0;overflow-wrap:anywhere;line-height:1.55}
.item small{display:block}
strong{font-weight:580}
.changed strong{color:var(--red)}
.changed strong:after{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--red);margin:0 0 2px 6px}
#products .actions{display:grid;grid-template-columns:125px 78px 78px 78px;align-items:center;gap:8px}
.price{display:flex;align-items:center;min-width:0;gap:5px;color:var(--muted)}
.price input{color:var(--ink);width:100%;text-align:right;padding-inline:6px;font-variant-numeric:tabular-nums}
.price input[aria-invalid=true]{border-color:#bd1739;background:#fff2f3}
.actions button{font-size:13px;padding:6px}
.actions button[aria-pressed=true]{color:var(--red);background:var(--soft);border-color:#ebcbd2}
#message{font-size:13px;background:#f4f6ef;color:#3e542a;padding:8px 22px;max-height:100px;overflow:auto;flex:none}
#message.error{background:var(--soft);color:var(--red)}
#summary{font-size:13px;color:var(--red)}
#empty{text-align:center;padding:32px 0;color:var(--muted)}
#review .row{border-bottom:1px solid var(--line);justify-content:space-between;padding:14px 0;gap:16px}
.change{font-size:13px;gap:10px;margin:5px 0;justify-content:flex-end;white-space:nowrap;font-variant-numeric:tabular-nums}
.change span{color:var(--muted)}
.change b{min-width:76px;color:var(--red);text-align:right;font-weight:600}
.warn{padding:12px 14px;border-radius:9px;background:var(--soft);font-size:13px;color:var(--red)}
@media(max-width:740px){
 dialog{width:100vw;height:100vh;height:100dvh;border-radius:0}
 header,footer{padding:12px 14px}
 footer{padding-bottom:calc(12px + env(safe-area-inset-bottom))}
 h2{font-size:18px}
 #edit,#review{padding:12px 14px 0}
 .tools{padding:10px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
 .tools label,.tools label:first-child{min-width:0}
 .tools #amountLabel{max-width:none}
 .tools #apply{grid-column:1/-1}
 .tools select,.tools input{font-size:13px;padding:6px 3px}
 #query{width:100%;flex:1;min-width:160px}
 .columns{align-items:stretch;flex-direction:column}
 #products .actions{grid-template-columns:minmax(88px,1.3fr) repeat(3,minmax(0,1fr));gap:6px}
 #products .actions button,.price input{font-size:13px;padding:5px 2px}
 #review .row{display:block}
 .change{justify-content:flex-start}
 .change b{min-width:0}
 #message{padding:7px 14px}
 button{font-size:13px;padding:7px 9px}
}
@media(max-width:415px){
 #query{min-width:100%}
 .tools{grid-template-columns:repeat(2,minmax(0,1fr))}
 .tools #apply{grid-column:auto}
 .tools label:first-child:last-of-type{grid-column:1/-1}
 .tools:has(#amountLabel[hidden]) label:first-child{grid-column:1/-1}
 .tools:has(#amountLabel[hidden]) #apply{grid-column:auto}
 #summary{max-width:85px}
 .row{gap:6px}
 header p{line-height:1.35}
}
`
  const html = `
<dialog aria-labelledby="heading">
 <header><div><h2 id="heading">批量管理</h2><p class="small" id="context"></p></div><button id="close" aria-label="关闭">×</button></header>
 <div class="scroll">
  <section id="edit">
   <div class="toolbar">
    <input id="query" type="search" placeholder="搜索商品名、货号或编号" aria-label="搜索商品">
    <div class="row"><button id="csv">导出勾选 CSV</button><button id="upload">导入 CSV</button><input id="file" type="file" accept=".csv" hidden></div>
   </div>
   <div class="tools">
    <label>商品单价<select id="op"><option value="">保持原价</option><option value="set">统一定价</option><option value="up">涨价 %</option><option value="down">降价 %</option><option value="clear">改为询价</option></select></label>
    <label id="amountLabel" hidden><span id="amountUnit">金额 €</span><input id="amount" inputmode="decimal" placeholder="如 1.90"></label>
    <label>上架状态<select id="hidden"><option value="">不变</option><option value="0">上架</option><option value="1">隐藏</option></select></label>
    <label>库存状态<select id="soldOut"><option value="">不变</option><option value="0">有货</option><option value="1">售罄</option></select></label>
    <label>推荐状态<select id="featured"><option value="">不变</option><option value="1">推荐</option><option value="0">取消推荐</option></select></label>
    <button id="apply">应用到勾选</button>
   </div>
   <p class="small">批量调整只影响当前搜索结果中勾选的商品。也可逐行修改，单价留空表示询价。规格的独立价格和售罄设置会保留。</p>
   <div id="selection" class="row"><label class="row"><input type="checkbox" id="all">全选当前结果</label><span id="selected"></span></div>
   <div id="products"></div><p id="empty" hidden>没有匹配的商品</p>
  </section>
  <section id="review" hidden></section>
 </div>
 <div id="message" hidden role="status"></div>
 <footer><span id="summary" role="status"></span><div class="row"><button id="back">取消</button><button id="next" class="primary">预览修改</button></div></footer>
</dialog>`
  let active = false
  function open({data, ids, commit}) {
    if (active) return
    const included = new Set(ids == null ? data.products.map(p => p.id) : ids)
    const rows = data.products.filter(p=>included.has(p.id)).map(p=>({
      p, text:euros(p.price), hidden:!!p.hidden, soldOut:!!p.soldOut, featured:!!p.featured,
      search:[p.name,p.it,p.sku,p.id].join(' ').toLowerCase()
    }))
    const host = document.createElement('div')
    const root = host.attachShadow({mode:'open'})
    root.innerHTML = '<style>' + style + '</style>' + html
    const $ = id => root.getElementById(id)
    const dlg = root.querySelector('dialog'), scroll = root.querySelector('.scroll')
    let reviewing = false, previousScroll = 0
    const visible = () => rows.filter(r=>!r.node.hidden)
    const selection = () => visible().filter(r=>r.checkbox.checked)
    const changed = () => rows.filter(r=>changes(r).length)
    const pending = () => !!$('op').value || keys.some(k => $(k).value !== '')
    function el(parent,tag,cls,text) {
      const n = document.createElement(tag)
      if (cls) n.className = cls
      if (text != null) n.textContent = text
      parent.append(n)
      return n
    }
    function note(message='',error=false) {
      $('message').hidden = !message
      $('message').className = error ? 'error' : ''
      $('message').textContent = message
    }
    function updateSummary() {
      const n = changed().length, subset = visible(), s = selection().length
      $('all').checked = s > 0 && s === subset.length
      $('all').indeterminate = s > 0 && s < subset.length
      $('selected').textContent = '已选 ' + s + ' / ' + subset.length + ' 款'
      $('summary').textContent = '已改 ' + n + ' 款'
      $('next').disabled = !n && !pending()
      $('apply').disabled = !s || !pending()
      $('csv').disabled = $('upload').disabled = !s
      $('empty').hidden = !!subset.length
    }
    function render(r) {
      if (r.input.value !== r.text) r.input.value = r.text
      r.input.setAttribute('aria-invalid',String(Number.isNaN(cents(r.text))))
      r.node.classList.toggle('changed',changes(r).length>0)
      for (const k of keys) {
        const button = r.buttons[k]
        const label = flags[k][r[k] ? 2 : 1]
        button.textContent = label
        button.setAttribute('aria-pressed',String(k==='hidden' ? !r.hidden : r[k]))
        button.setAttribute('aria-label',r.p.name + ' · ' + label + '，点击切换')
      }
    }
    function itemInfo(parent,r) {
      const p=r.p, item=el(parent,'div','item')
      el(item,'strong','',p.name)
      const details=[p.sku || p.id,p.size]
      const overrides=p.options.filter(o=>Number.isInteger(o.price)).length
      const off=p.options.filter(o=>o.soldOut).length
      if (overrides) details.push(overrides + ' 个规格独立定价')
      if (off) details.push(off + ' 个规格售罄')
      el(item,'small','',details.join(' · '))
    }
    for (const r of rows) {
      const box = r.node = el($('products'),'div','columns')
      const label = el(box,'label','row')
      const checkbox = r.checkbox = el(label,'input')
      checkbox.type = 'checkbox'
      checkbox.checked = true
      checkbox.onchange = updateSummary
      itemInfo(label,r)
      const actions = el(box,'div','actions')
      const price = el(actions,'label','price','€')
      const input = r.input = el(price,'input')
      input.inputMode = 'decimal'
      input.placeholder = '询价'
      input.setAttribute('aria-label',r.p.name + ' 单价')
      input.oninput = () => {
        r.text = input.value
        render(r)
        updateSummary()
        note(Number.isNaN(cents(r.text)) ? priceError : '',true)
      }
      input.onblur = () => {
        const val=cents(r.text)
        if (!Number.isNaN(val)) { r.text = euros(val); render(r) }
      }
      r.buttons = {}
      for (const k of keys) {
        const btn = r.buttons[k] = el(actions,'button',k)
        btn.onclick = () => { r[k] = !r[k]; render(r); updateSummary(); note() }
      }
      render(r)
    }
    function filter() {
      const q = $('query').value.toLowerCase().trim()
      for (const r of rows) r.node.hidden = !r.search.includes(q)
      updateSummary()
    }
    $('query').oninput = filter
    $('all').onchange = () => { visible().forEach(r=>{r.checkbox.checked=$('all').checked}); updateSummary() }
    function options() {
      const op = $('op').value
      $('amountLabel').hidden = !op || op==='clear'
      $('amountUnit').textContent = op==='set' ? '金额 €' : '幅度 %'
      $('amount').placeholder = op==='set' ? '如 1.90' : '如 10'
      updateSummary()
      note()
    }
    $('op').onchange = () => { $('amount').value = ''; options() }
    keys.forEach(k => { $(k).onchange = options })
    function valid(list) {
      const bad = list.find(r=>Number.isNaN(cents(r.text)))
      if (!bad) return true
      if (bad.node.hidden) { $('query').value=''; filter() }
      bad.input.focus()
      bad.input.scrollIntoView({block:'center'})
      note(bad.p.name + ' 的' + priceError,true)
      return false
    }
    $('apply').onclick = () => {
      const subset = selection(), op = $('op').value
      if (!subset.length || !valid(subset)) return
      const val = cents($('amount').value)
      if (!$('amountLabel').hidden && !val) return note(op==='set'?priceError:'请输入正数百分比，最多保留两位小数。',true)
      if (op==='down' && val>=10000) return note('降幅须小于 100%。',true)
      let skipped=0
      const updates=[]
      for (const r of subset) {
        let n=cents(r.text)
        if (op==='set') n=val
        if (op==='clear') n=null
        if (op==='up' || op==='down') {
          if (n===null) skipped++
          else n=Math.round(n*(10000+(op==='up'?val:-val))/10000)
        }
        if (n!==null && (n<1 || n>maxPrice)) return note(r.p.name+' 调整后超出价格范围，未应用本次操作。',true)
        const patch={text:euros(n)}
        for (const k of keys) if ($(k).value!=='') patch[k]=$(k).value==='1'
        updates.push([r,patch])
      }
      for (const [r,patch] of updates) { Object.assign(r,patch); render(r) }
      ;['op','amount',...keys].forEach(k=>{$(k).value=''})
      options()
      note('已在草稿中处理 ' + subset.length + ' 款。' + (skipped?'其中 '+skipped+' 款询价商品跳过调价。':'') + '请预览后确认。')
    }
    const csvNote='用表格软件打开 CSV，仅修改单价和三列状态，1 表示是，0 表示否。请保留表头、商品编号和名称，以 UTF-8 保存。'
    $('csv').onclick = () => {
      const list=selection()
      if (!valid(list)) return
      exportRows(list)
      note(csvNote)
    }
    $('upload').onclick = () => {
      if (pending()) return note('请先应用上方的调整，或把批量选项设回「不变」和「保持原价」。',true)
      $('file').click()
    }
    $('file').onchange = async () => {
      const file=$('file').files[0]
      $('file').value=''
      if (!file) return
      try {
        if (file.size>2*1024*1024) throw Error('文件超过 2 MB。')
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
        if (!host.isConnected || reviewing) return
        const edits=readRows(text,selection())
        for (const [r,patch] of edits) { Object.assign(r,patch);render(r) }
        updateSummary()
        note('已将 '+edits.length+' 款商品导入草稿。请预览后确认。')
      } catch(e) { note('未导入。'+(e instanceof TypeError ? '请核对文件编码。' : e.message) + ' ' + csvNote,true) }
    }
    function review() {
      if (pending()) return note('上方的统一调整还未应用，请点击「应用到勾选」或重设批量选项。',true)
      if (!valid(rows) || !changed().length) return
      const pane=$('review')
      pane.replaceChildren()
      el(pane,'p','warn','确认后，以下修改会写入本机草稿。独立设置的规格价格与售罄状态将保留。请重新导出顾客页或微信工程。')
      for (const r of changed()) {
        const line=el(pane,'div','row')
        itemInfo(line,r)
        const patch=el(line,'div')
        for (const [label,oldValue,newValue] of changes(r)) {
          const field=el(patch,'div','change')
          el(field,'span','',label)
          el(field,'span','',oldValue)
          el(field,'span','','→')
          el(field,'b','',newValue)
        }
      }
      previousScroll=scroll.scrollTop
      stage(true)
    }
    function stage(confirming) {
      reviewing=confirming
      $('edit').hidden=confirming
      $('review').hidden=!confirming
      $('heading').textContent=confirming?'核对修改':'批量管理'
      $('context').textContent=confirming?'仅列出实际发生变化的内容。':'当前目录范围共 '+rows.length+' 款，可逐行编辑或批量调整。'
      $('back').textContent=confirming?'返回编辑':'取消'
      $('next').textContent=confirming?'确认修改':'预览修改'
      note()
      scroll.scrollTop=confirming?0:previousScroll
    }
    function finish() { dlg.close();host.remove();active=false }
    function cancel() {
      if ((pending() || changed().length) && !window.confirm('放弃本次批量修改？尚未确认的内容将丢失。')) return
      finish()
    }
    $('close').onclick=cancel
    $('back').onclick=()=>reviewing?stage(false):cancel()
    $('next').onclick=()=>{
      if (!reviewing) return review()
      const edits=new Map(changed().map(r=>[r.p.id,r]))
      const products=JSON.parse(JSON.stringify(data.products))
      for (const p of products) {
        const r=edits.get(p.id)
        if (!r) continue
        p.price=cents(r.text)
        for (const k of keys) if (r[k]!==!!p[k]) {
          if (r[k]) p[k]=true
          else delete p[k]
        }
      }
      try {
        commit(products)
        finish()
      } catch(e) { note(e.message || '未能应用更改，请返回重试。',true) }
    }
    dlg.oncancel=e=>{e.preventDefault();if (reviewing)stage(false);else cancel()}
    stage(false)
    filter()
    document.body.append(host)
    dlg.showModal()
    active=true
  }
  window.LyBulk = {open}
})()
