'use strict'
// 以单个 Node 进程运行。公网入口由同机 HTTPS 反向代理提供，数据目录不得对外开放。
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const net = require('node:net')
const crypto = require('node:crypto')
const {promisify} = require('node:util')
const {compileFunction} = require('node:vm')
const {DatabaseSync} = require('node:sqlite')

const ROOT = path.resolve(__dirname,'..')
const ADMIN = '/lymea/api/admin/'
const DAY = 86400000
const SESSION_MS = DAY / 2
const RETRY_WINDOW = DAY * 2
const PAGE_SIZE = 20
const statuses = ['new','confirmed','done']
const hash = value => crypto.createHash('sha256').update(value).digest('hex')
const scrypt = promisify(crypto.scrypt)
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const hasOnly = (obj,keys) => plain(obj) && Object.keys(obj).every(k=>keys.includes(k))
const validText = (s,max) => typeof s === 'string' && s.length <= max &&
  s.isWellFormed() && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(s)

// 只解析导出目录中的 JSON 数据。业务代码始终使用服务端自带版本。
function loadStore(project) {
  const file = path.join(project,'miniprogram','data','catalog.js')
  const raw = fs.readFileSync(file,'utf8').trim()
  const match = raw.match(/^(?:\/\/[^\n]*\n)?\s*module\.exports\s*=\s*\/\*\s*LYMEA_JSON_BEGIN\s*\*\/([\s\S]*?)\/\*\s*LYMEA_JSON_END\s*\*\/;?\s*$/)
  if(!match) throw Error('请使用商品维护工具导出的目录文件。')
  const catalog = JSON.parse(match[1])
  const ids = new Set()
  const validPrice = n => n == null || (Number.isSafeInteger(n) && n > 0 && n <= 99999999)
  const flag = v => v === undefined || typeof v === 'boolean'
  if(!Array.isArray(catalog.products) || !Array.isArray(catalog.categories)) throw Error('目录不完整。')
  for(const p of catalog.products) {
    if(!validText(p.id,61) || !/^[a-z][a-z0-9-]*$/.test(p.id) || ids.has(p.id) ||
      !validText(p.name,40) || !p.name.trim() || !validText(p.size,32) || !p.size.trim() ||
      !validText(p.unit,6) || !p.unit.trim() || !validText(p.sku ?? '',40) ||
      !validPrice(p.price) || !flag(p.soldOut) || !flag(p.hidden) || !Array.isArray(p.options)) {
      throw Error('请核对商品编号、价格及上架状态。')
    }
    ids.add(p.id)
    const specs = new Set()
    for(const o of p.options) {
      if(!validText(o.name,48) || !o.name.trim() || specs.has(o.name) || !validPrice(o.price) || !flag(o.soldOut)) {
        throw Error('请核对规格、价格和库存。')
      }
      specs.add(o.name)
    }
  }
  const filename = path.join(ROOT,'miniprogram','data','store.js')
  const factory = compileFunction(fs.readFileSync(filename,'utf8'),['require','module'],{filename})
  const local = {exports:{}}
  factory(name=>{
    if(name !== './catalog') throw Error('不支持的目录依赖。')
    return catalog
  },local)
  return local.exports
}

function passwordVerifier(dataDir,configured) {
  const file = path.join(dataDir,'admin-password.txt')
  let password = configured
  if(password === undefined) {
    if(!fs.existsSync(file)) {
      const generated = crypto.randomBytes(24).toString('base64url') + '9a!'
      fs.writeFileSync(file,generated+'\n',{mode:0o600,flag:'wx'})
    }
    password = fs.readFileSync(file,'utf8').trimEnd()
  }
  if(!validText(password,128) || password.trim().length<12 || new Set(password).size<6 ||
    !/[a-zA-Z\p{L}]/u.test(password) || !/[\d\p{P}\p{S}]/u.test(password) ||
    /^(?:password|admin|qwerty|123456|lymea)[\d\W_]*$/i.test(password)) {
    throw Error('管理密码需为 12–128 个字符，包含字母和数字或符号，请勿使用简单密码。')
  }
  const salt = crypto.randomBytes(16)
  const expected = crypto.scryptSync(password,salt,32)
  return async input => validText(input,128) &&
    crypto.timingSafeEqual(expected,await scrypt(input,salt,32))
}

function openInbox(dataDir,days) {
  const db = new DatabaseSync(path.join(dataDir,'inbox.sqlite'))
  db.exec([
    'PRAGMA busy_timeout = 3000',
    'PRAGMA secure_delete = ON',
    'CREATE TABLE IF NOT EXISTS lists ('+
      'id TEXT PRIMARY KEY, createdAt INTEGER NOT NULL, expiresAt INTEGER NOT NULL,'+
      'requestHash TEXT UNIQUE NOT NULL, digest TEXT NOT NULL, customer TEXT NOT NULL,'+
      'address TEXT NOT NULL, phone TEXT NOT NULL, contact TEXT NOT NULL,'+
      'note TEXT NOT NULL, status TEXT NOT NULL, text TEXT NOT NULL, qty INTEGER NOT NULL, kinds INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS newest ON lists(createdAt DESC)',
    'CREATE INDEX IF NOT EXISTS byStatus ON lists(status,createdAt DESC)',
    'CREATE INDEX IF NOT EXISTS expires ON lists(expiresAt)',
    // 删除后仅保留随机请求编号的摘要和期限，防止断网重试恢复已删除的清单。
    'CREATE TABLE IF NOT EXISTS removed (requestHash TEXT PRIMARY KEY, expiresAt INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS removedExpiry ON removed(expiresAt)',
    'CREATE TRIGGER IF NOT EXISTS prevent_retry BEFORE DELETE ON lists BEGIN '+
      'INSERT OR IGNORE INTO removed VALUES (OLD.requestHash,OLD.expiresAt); END'
  ].join(';\n'))
  const find = db.prepare('SELECT id, createdAt, digest FROM lists WHERE requestHash=?')
  const removed = db.prepare('SELECT 1 FROM removed WHERE requestHash=?')
  const insert = db.prepare("INSERT INTO lists VALUES (?,?,?,?,?,?,?,?,?,?,'new',?,?,?)")
  const expire = db.prepare('DELETE FROM lists WHERE expiresAt<=? OR createdAt<=?')
  const clean = db.prepare('DELETE FROM removed WHERE expiresAt<=?')
  const update = db.prepare('UPDATE lists SET status=? WHERE id=?')
  const del = db.prepare('DELETE FROM lists WHERE id=?')
  const columns = 'id,createdAt,customer,address,phone,contact,note,status,text,qty,kinds'
  const pages = ['',' WHERE status=?'].map(where=>({
    count:db.prepare('SELECT COUNT(*) AS n FROM lists'+where),
    items:db.prepare('SELECT '+columns+' FROM lists'+where+' ORDER BY createdAt DESC,rowid DESC LIMIT ? OFFSET ?')
  }))
  const receipt = row => ({id:row.id,createdAt:new Date(row.createdAt).toISOString()})
  return {
    close:()=>db.close(),
    purge(now) {
      // 缩短保留时间立即生效，延长时仍遵守旧清单发送时的期限。
      expire.run(now,now-days*DAY)
      clean.run(now-RETRY_WINDOW)
    },
    submit(M,body,now) {
      if(!hasOnly(body,['requestId','revision','rows','customer','address','phone','contact','note','consent']) ||
        !validText(body.requestId,80) || !/^[A-Za-z0-9_-]{16,80}$/.test(body.requestId) ||
        !validText(body.revision,7) || !/^[a-z0-9]{1,7}$/.test(body.revision) ||
        !validText(body.customer,40) || !body.customer.trim() || !validText(body.note === undefined ? '' : body.note,100) ||
        body.consent!==true) fail(400,'INVALID_REQUEST','请核对门店名称、备注并确认发送授权。')
      const address = typeof body.address==='string' ? body.address.replace(/[\r\n]+/g,' ').trim() : ''
      if(typeof body.address!=='string' || body.address.length>200 || !validText(address,200) || address.length<5 ||
        !validText(body.phone,40) || !/^\+?[\d ().-]+$/.test(body.phone.trim()) ||
        !/^\d{7,15}$/.test(body.phone.replace(/\D/g,'')) ||
        !validText(body.contact === undefined ? '' : body.contact,40)) {
        fail(400,'INVALID_DELIVERY','请核对收货人、联系电话和完整收货地址。')
      }
      const {revision,rows} = body
      if(!Array.isArray(rows) || !rows.length || rows.length>500 || rows.some(r=>
        !hasOnly(r,['key','n']) || !validText(r.key,110) || !Number.isInteger(r.n) || r.n<1 || r.n>999)) {
        fail(400,'INVALID_ROWS','请核对清单中的商品和数量，最多可发送 500 种规格。')
      }
      const customer = body.customer.trim()
      const phone = body.phone.trim()
      const contact = (body.contact || '').trim()
      const note = (body.note || '').trim()
      const requestHash = hash(body.requestId)
      const digest = hash(JSON.stringify([revision,rows.map(r=>[r.key,r.n]),customer,address,phone,contact,note]))
      // 优先返回已成功接收的原清单。目录改价或下架只影响新的请求。
      const existing = find.get(requestHash)
      if(existing && existing.digest===digest) return receipt(existing)
      if(existing || removed.get(requestHash)) fail(409,'IDEMPOTENCY_CONFLICT','清单编号已使用，请先与商家核对接收情况。')
      if(revision !== M.revision) fail(409,'CATALOG_CHANGED','目录已更新，请打开最新版本核对商品和价格。')
      const snapshot = M.summary(rows,note)
      if(snapshot.kinds!==rows.length) fail(400,'INVALID_ROWS','含有重复、缺货或已下架的规格，请重新选品。')
      const id = crypto.randomBytes(6).toString('hex').toUpperCase()
      insert.run(id,now,now+days*DAY,requestHash,digest,customer,address,phone,contact,note,snapshot.text,snapshot.qty,snapshot.kinds)
      return receipt({id,createdAt:now})
    },
    list(query) {
      const status = query.get('status') ?? 'all'
      const page = Number(query.get('page') ?? 1)
      if((status!=='all' && !statuses.includes(status)) || !Number.isInteger(page) || page<1 || page>1000000) {
        fail(400,'INVALID_FILTER','请检查筛选条件和页码。')
      }
      const args = status==='all' ? [] : [status]
      const sql = pages[args.length]
      const total = sql.count.get(...args).n
      const items = sql.items.all(...args,PAGE_SIZE,(page-1)*PAGE_SIZE).map(r=>({...r,...receipt(r)}))
      return {items,page,pageSize:PAGE_SIZE,total,retentionDays:days}
    },
    change(id,body) {
      if(body!==undefined && (!hasOnly(body,['status']) || !statuses.includes(body.status))) {
        fail(400,'INVALID_STATUS','无效的处理状态。')
      }
      const result = body===undefined ? del.run(id) : update.run(body.status,id)
      if(!result.changes) fail(404,'NOT_FOUND','该清单已删除或到期。')
      return {ok:true}
    }
  }
}

class RequestError extends Error {
  constructor(status,code,message) {super(message);this.status=status;this.code=code}
}
function fail(status,code,message) {throw new RequestError(status,code,message)}
function json(res,status,body) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(body))
}
async function readJson(req,max=2048) {
  if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json') {
    fail(400,'INVALID_JSON','请发送 JSON 数据。')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size+=chunk.length
    if(size>max) fail(400,'BODY_TOO_LARGE','发送内容过大，请缩短后重试。')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))
  } catch {fail(400,'INVALID_JSON','无法解析发送内容。')}
}
function checkLimit(map,key,max,now) {
  let slot = map.get(key)
  if(!slot || slot.until<=now) {
    if(map.size>=4096) fail(429,'RATE_LIMITED','请求过多，请稍后再试。')
    slot={count:0,until:now+60000}
    map.set(key,slot)
  }
  if(++slot.count>max) fail(429,'RATE_LIMITED','操作频繁，请稍后再试。')
}
function serveFile(res,file,type) {
  const bytes = fs.readFileSync(file)
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8'})
  res.end(bytes)
}
const staticFiles = new Map([
  ['/lymea/admin/',['index.html','text/html']],
  ['/lymea/admin/index.html',['index.html','text/html']],
  ['/lymea/admin/style.css',['style.css','text/css']],
  ['/lymea/admin/app.js',['app.js','text/javascript']]
])

function createServer(options={}) {
  const env = process.env
  const days = Number(options.retentionDays ?? env.LYMEA_RETENTION_DAYS ?? 90)
  if(!Number.isInteger(days) || days<1 || days>365) throw Error('保留天数应为 1 至 365 的整数。')
  const M = loadStore(path.resolve(options.project ?? env.LYMEA_PROJECT ?? ROOT))
  const dataDir = path.resolve(options.dataDir ?? env.DATA_DIR ?? path.join(ROOT,'.data'))
  fs.mkdirSync(dataDir,{recursive:true,mode:0o700})
  const verify = passwordVerifier(dataDir,options.adminPassword ?? env.LYMEA_ADMIN_PASSWORD)
  const inbox = openInbox(dataDir,days)
  const clock = options.now || Date.now
  const limits = new Map()
  const sessions = new Map()
  const demo = env.LYMEA_LOCAL_DEMO==='1'

  function purge() {
    const now = clock()
    for(const [key,slot] of limits) if(slot.until<=now) limits.delete(key)
    for(const [key,expiry] of sessions) if(expiry<=now) sessions.delete(key)
    inbox.purge(now)
  }
  purge()
  const timer = setInterval(()=>{
    try {purge()} catch {console.error('清理过期清单失败，请检查数据库及磁盘。')}
  },60000)
  timer.unref()

  async function handle(req,res) {
    const now = clock()
    const method = req.method
    const {pathname,searchParams} = new URL(req.url,'http://localhost')
    const remote = req.socket.remoteAddress
    const local = ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote)
    const host = req.headers.host
    const dev = local && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)
    // 仅同机代理可信，代理必须覆盖 X-Real-IP、X-Forwarded-Proto 和 Host。
    const ip = local && net.isIP(req.headers['x-real-ip']) ? req.headers['x-real-ip'] : remote
    const secure = local && req.headers['x-forwarded-proto']==='https'
    const ok = data=>json(res,200,data)
    if(!dev && !secure && pathname!=='/lymea/api/health') {
      fail(403,'HTTPS_REQUIRED','请通过 HTTPS 打开服务。')
    }
    if(method==='GET') {
      if(pathname==='/lymea/api/health') return ok({ok:true,revision:M.revision,retentionDays:days})
      if(pathname==='/lymea/admin') {
        res.writeHead(302,{Location:'/lymea/admin/'})
        return res.end()
      }
      if(staticFiles.has(pathname)) {
        const [file,type] = staticFiles.get(pathname)
        return serveFile(res,path.join(__dirname,'public',file),type)
      }
      if(pathname==='/lymea/demo/' && demo && dev && server.address()?.address==='127.0.0.1' &&
        !req.headers['x-forwarded-proto'] && !req.headers['x-real-ip']) {
        res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data: 'self'; frame-ancestors 'none'; base-uri 'none'")
        return serveFile(res,path.join(ROOT,'选品体验.html'),'text/html')
      }
    }
    if(method==='POST' && pathname==='/lymea/api/lists') {
      checkLimit(limits,'lists:'+ip,30,now)
      const body = await readJson(req,128*1024)
      inbox.purge(clock())
      return ok(inbox.submit(M,body,clock()))
    }
    if(!pathname.startsWith(ADMIN)) fail(404,'NOT_FOUND','未找到该页面。')

    // 同源管理页专用。拒绝跨站表单及非 HTTPS 的远程登录。
    const origin = (secure?'https://':'http://')+host
    if(req.headers['x-lymea-admin']!=='1' ||
      (req.headers.origin && req.headers.origin!==origin) || req.headers['sec-fetch-site']==='cross-site') {
      fail(403,'FORBIDDEN','请通过安全的同源商家后台操作。')
    }
    const route = pathname.slice(ADMIN.length)
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)lymea_session=([a-f0-9]{64})(?:;|$)/)?.[1]
    const cookie = (value,age) => res.setHeader('Set-Cookie',
      'lymea_session='+value+'; Path='+ADMIN+'; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':''))
    if(route==='login' && method==='POST') {
      checkLimit(limits,'login:'+ip,8,now)
      checkLimit(limits,'login',60,now)
      const body = await readJson(req)
      if(!hasOnly(body,['password']) || !await verify(body.password)) fail(401,'BAD_PASSWORD','登录密码错误。')
      sessions.delete(token)
      if(sessions.size>=100) sessions.delete(sessions.keys().next().value)
      const key = crypto.randomBytes(32).toString('hex')
      sessions.set(key,clock()+SESSION_MS)
      cookie(key,SESSION_MS/1000)
      return ok({ok:true})
    }
    if(!token || !(sessions.get(token)>now)) fail(401,'UNAUTHORIZED','请重新登录商家后台。')
    if(route==='logout' && method==='POST') {
      sessions.delete(token)
      cookie('',0)
      return ok({ok:true})
    }
    if(route==='lists' && method==='GET') {
      inbox.purge(now)
      return ok(inbox.list(searchParams))
    }
    const item = route.match(/^lists\/([A-F0-9]{12})$/)
    if(item && (method==='PATCH' || method==='DELETE')) {
      const body = method==='PATCH' ? await readJson(req) : undefined
      if(!(sessions.get(token)>clock())) fail(401,'UNAUTHORIZED','请重新登录商家后台。')
      inbox.purge(clock())
      return ok(inbox.change(item[1],body))
    }
    fail(404,'NOT_FOUND','未找到该接口。')
  }

  const server = http.createServer({requestTimeout:15000,headersTimeout:10000},(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
    handle(req,res).catch(err=>{
      req.resume()
      if(res.headersSent || res.destroyed) return
      if(err instanceof RequestError) {
        if(err.status===429) res.setHeader('Retry-After','60')
        return json(res,err.status,{error:err.message,code:err.code})
      }
      console.error('请求处理失败，请检查服务配置、数据库和可用磁盘空间。')
      json(res,500,{error:'服务暂时不可用，请稍后再试。',code:'SERVER_ERROR'})
    })
  })
  server.once('close',()=>{clearInterval(timer);inbox.close()})
  return server
}

module.exports = {createServer}
if(require.main===module) {
  const host = process.env.HOST || '127.0.0.1'
  const port = Number(process.env.PORT ?? 4188)
  try {
    const server = createServer()
    server.on('error',()=>{console.error('服务启动失败，请检查监听地址和端口。');process.exitCode=1})
    server.listen(port,host,()=>{
      console.log('商家后台 http://'+host+':'+server.address().port+'/lymea/admin/')
      if(!process.env.LYMEA_ADMIN_PASSWORD) console.log('请从数据目录中的 admin-password.txt 获取本机管理密码。')
    })
  } catch {
    console.error('启动失败，请检查商品目录、数据目录、保留天数及管理密码强度。')
    process.exitCode=1
  }
}
