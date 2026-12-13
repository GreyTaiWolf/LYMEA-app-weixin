'use strict'

const $ = id => document.getElementById(id)
const filters = document.querySelectorAll('[data-filter]')
const labels = {all:'全部', new:'新到', confirmed:'已确认', done:'已发货'}
const date = new Intl.DateTimeFormat('zh-CN', {
  year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false
})
const stamp = item => date.format(new Date(item.createdAt))
let filter = 'all', page = 1, totalPages = 1
let generation = 0, writing = false, reading = false, pendingDelete = null, noticeTimer

async function request(path, method = 'GET', data) {
  const headers = {'X-Lymea-Admin':'1'}
  if (data) headers['Content-Type'] = 'application/json'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  let response, body
  try {
    response = await fetch('/lymea/api/admin/' + path, {
      method, headers, body:JSON.stringify(data), signal:controller.signal,
      credentials:'same-origin', mode:'same-origin', cache:'no-store', redirect:'error'
    })
    body = await response.json()
  } catch {
    throw Error('未能连接商家后台，请检查网络后重试。')
  } finally { clearTimeout(timer) }
  if (!response.ok) {
    throw Object.assign(Error(body.error || '请求失败，请稍后重试。'), {status:response.status})
  }
  return body
}

function notice(message) {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  noticeTimer = setTimeout(() => { $('notice').textContent = '' }, 2500)
}

function signIn(message) {
  generation++
  reading = false
  filter = 'all'
  page = totalPages = 1
  pendingDelete = null
  for (const modal of document.querySelectorAll('dialog[open]')) modal.close()
  $('rows').replaceChildren()
  $('target').textContent = $('copyText').value = $('password').value = ''
  $('notice').textContent = $('loadError').textContent = ''
  $('total').textContent = $('updated').textContent = $('retention').textContent = ''
  $('pager').hidden = true
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter))
  $('inbox').hidden = $('loading').hidden = $('logout').hidden = true
  $('login').hidden = false
  $('loginError').textContent = message
}

function lock(value) {
  writing = value
  if (value) {
    generation++ // 写入时忽略之前发出的刷新请求。
    reading = false
    $('refresh').textContent = '刷新'
  }
  for (const el of document.querySelectorAll('button:not(.summary),select,#password')) el.disabled = value
  $('prev').disabled = value || page <= 1
  $('next').disabled = value || page >= totalPages
}

$('login').onsubmit = async event => {
  event.preventDefault()
  if (writing) return
  lock(true)
  $('loginError').textContent = ''
  const result = request('login', 'POST', {password:$('password').value})
  $('password').value = ''
  try {
    await result
    $('login').hidden = true
    $('inbox').hidden = $('logout').hidden = false
    $('empty').hidden = false
    $('empty').textContent = '正在读取清单…'
  } catch (e) {
    signIn(e.message)
  } finally { lock(false) }
  if ($('login').hidden) load()
  else $('password').focus()
}

$('logout').onclick = async () => {
  lock(true)
  try {
    await request('logout', 'POST', {})
    signIn('')
  } catch (e) {
    if (e.status === 401) signIn('')
    else notice('退出未完成，请检查网络后重试。')
  } finally { lock(false) }
}

function packingSlip(item) {
  return ['清单编号　' + item.id, '接收时间　' + stamp(item), '门店　' + item.customer,
    '收货人　' + (item.contact || '未填写'), '联系电话　' + (item.phone || '未填写'),
    '收货地址　' + (item.address || '未填写'), '', item.text].join('\n')
}

async function copy(item) {
  const text = packingSlip(item)
  try {
    await navigator.clipboard.writeText(text)
    if (!$('inbox').hidden) notice('已复制配货单，含收货信息')
  } catch {
    if ($('inbox').hidden) return
    $('copyText').value = text
    $('manual').showModal()
    $('copyText').select()
  }
}
$('close').onclick = () => $('manual').close()
$('manual').onclose = () => { $('copyText').value = '' }

function updateStatus(row, item) {
  row.dataset.status = item.status
  row.querySelector('.status').textContent = labels[item.status]
  row.querySelector('select').value = item.status
}

function makeRow(item) {
  const row = $('row').content.firstElementChild.cloneNode(true)
  row.dataset.id = item.id
  const summary = row.querySelector('.summary')
  const detail = row.querySelector('.detail')
  detail.id = 'detail-' + item.id
  summary.setAttribute('aria-controls', detail.id)
  summary.onclick = () => {
    detail.hidden = !detail.hidden
    summary.setAttribute('aria-expanded', String(!detail.hidden))
  }
  for (const node of row.querySelectorAll('[data-key]')) {
    node.textContent = item[node.dataset.key] || '未填写'
  }
  row.querySelector('time').dateTime = item.createdAt
  row.querySelector('time').textContent = stamp(item)
  row.querySelector('.units').textContent = item.kinds + ' 种规格 · ' + item.qty + ' 件'
  row.querySelector('.copy').onclick = () => copy(item)
  row.querySelector('select').onchange = e => change(row, e.target.value)
  row.querySelector('.remove').onclick = () => {
    pendingDelete = row
    $('target').textContent = item.customer + ' · ' + item.id
    $('deletion').showModal()
  }
  updateStatus(row, item)
  return row
}

$('cancel').onclick = () => $('deletion').close()
$('deletion').onclose = () => { pendingDelete = null; $('target').textContent = '' }
$('confirm').onclick = () => {
  const row = pendingDelete
  $('deletion').close()
  if (row) change(row)
}

async function change(row, status) {
  lock(true)
  try {
    await request('lists/' + encodeURIComponent(row.dataset.id), status ? 'PATCH' : 'DELETE', status ? {status} : undefined)
    if (status && (filter === 'all' || filter === status)) updateStatus(row, {status})
    else row.remove()
    notice(status ? '状态已改为「' + labels[status] + '」' : '清单已删除')
  } catch (e) {
    row.querySelector('select').value = row.dataset.status
    if (e.status === 401) return signIn('登录已过期，请重新登录。')
    notice(e.message)
  } finally { lock(false) }
  load()
}

function render(data, status, automatic) {
  const list = $('rows')
  const sameView = page === data.page && filter === status
  const prior = new Map(Array.from(list.children, row => [row.dataset.id, row]))
  const ids = new Set(data.items.map(item => item.id))
  // 前台轮询时，如果新收件把展开记录挤到了下一页，等待商家主动刷新。
  if (automatic && data.total > page * data.pageSize && data.items.some(item => !prior.has(item.id)) &&
    Array.from(prior.values()).some(row =>
    !ids.has(row.dataset.id) && !row.querySelector('.detail').hidden)) {
    $('updated').textContent = '清单有变化，请刷新'
    return
  }
  if (!sameView) {
    list.replaceChildren()
    prior.clear()
  }
  for (const [id, row] of prior) if (!ids.has(id)) row.remove()
  // 服务器保留原始清单快照，仅状态会变。复用展开的节点，保留焦点和选区。
  let cursor = list.firstElementChild
  for (const item of data.items) {
    const row = prior.get(item.id) || makeRow(item)
    if (row.dataset.status !== item.status) updateStatus(row, item)
    if (row !== cursor) list.insertBefore(row, cursor)
    cursor = row.nextElementSibling
  }
  page = data.page
  filter = status
  totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))
  $('loading').hidden = true
  $('inbox').hidden = $('logout').hidden = false
  $('total').textContent = data.total + ' 份'
  $('updated').textContent = '上次刷新 ' + new Date().toLocaleTimeString('zh-CN', {hour12:false})
  $('empty').hidden = !!data.items.length
  $('empty').textContent = status === 'all' ? '还没有收到门店发来的清单' : '暂无「' + labels[status] + '」清单'
  $('retention').textContent = '清单最多保留 ' + data.retentionDays + ' 天，过期自动删除。'
  $('pager').hidden = totalPages <= 1
  $('page').textContent = page + ' / ' + totalPages
  $('prev').disabled = page <= 1
  $('next').disabled = page >= totalPages
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === status))
  if (!sameView) window.scrollTo(0, 0)
}

async function load(target = page, status = filter, automatic = false) {
  if (writing || (automatic && (reading || document.hidden || !$('login').hidden ||
    document.querySelector('dialog[open]')))) return
  const version = ++generation
  reading = true
  const first = !$('loading').hidden
  if (!automatic) $('refresh').textContent = '刷新中…'
  try {
    const data = await request('lists?page=' + target + '&status=' + status)
    if (version !== generation) return
    const last = Math.max(1, Math.ceil(data.total / data.pageSize))
    if (target > last) return load(last, status, automatic)
    $('loadError').textContent = ''
    render(data, status, automatic)
  } catch (e) {
    if (version !== generation) return
    if (first) return signIn(e.status === 401 ? '' : e.message)
    if (e.status === 401) return signIn('登录已过期，请重新登录。')
    $('empty').hidden = true
    $('loadError').textContent = e.message + ' 请点击刷新。'
  } finally {
    if (version === generation) {
      $('refresh').textContent = '刷新'
      reading = false
    }
  }
}

for (const button of filters) button.onclick = () => load(1, button.dataset.filter)
$('prev').onclick = () => load(page - 1)
$('next').onclick = () => load(page + 1)
$('refresh').onclick = () => load()
const poll = () => load(page, filter, true)
document.addEventListener('visibilitychange', poll)
window.addEventListener('pageshow', event => { if (event.persisted) poll() })
setInterval(poll, 30000)
load()
