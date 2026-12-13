'use strict'
// 只在回环地址的随机端口和临时数据库运行，不读取商家收件箱。
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {once} = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {createServer} = require('../server')
const M = require('../miniprogram/data/store')
const submit = require('../miniprogram/data/submit')

const ROOT = path.resolve(__dirname,'..')
const password = 'Test-only!42Euros'
const DAY = 86400000
function sample(n=1) {
  return {
    requestId:'test-request-example-'+n, revision:M.revision, consent:true,
    rows:[{key:M.itemFor.color.opts[0].key,n:2},{key:M.itemFor.gel.opts[0].key,n:3}],
    customer:'测试沙龙', address:'Via Esempio 1, 00000 Città', phone:'+39 (000) 000-0000',
    contact:'测试收货人', note:'整箱报价'
  }
}

async function setup(t,options={}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),'lymea-tests-'))
  let now = Date.parse('2026-01-10T00:00:00Z')
  let server,base,cookie=''
  const settings = {dataDir:temp,project:ROOT,adminPassword:password,retentionDays:90,now:()=>now,...options}
  async function stop() {
    if(server?.listening) {
      const closed = once(server,'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
  }
  async function start(extra={}) {
    await stop()
    server = createServer({...settings,...extra})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    base = 'http://127.0.0.1:'+server.address().port+'/lymea/'
    cookie=''
  }
  t.after(async()=>{
    await stop()
    fs.rmSync(temp,{recursive:true,force:true})
  })
  await start()

  const get = (url,options) => fetch(base+url,options)
  async function request(url,method='GET',body,status=200,extra={}) {
    const headers = url.startsWith('admin/') ? {'X-Lymea-Admin':'1',cookie} : {}
    if(body!==undefined) headers['Content-Type']='application/json'
    const res = await get('api/'+url,{method,headers:{...headers,...extra},body:JSON.stringify(body)})
    const data = await res.json()
    assert.equal(res.status,status,method+' '+url+' '+JSON.stringify(data))
    assert.equal(res.headers.get('cache-control'),'no-store')
    if(status>=400) {
      assert.deepEqual(Object.keys(data).sort(),['code','error'])
      assert.match(data.code,/^[A-Z_]+$/)
      assert.match(data.error,/[\u4e00-\u9fff]/)
    }
    const token=res.headers.get('set-cookie')
    if(token) cookie=token.split(';')[0]
    return data
  }
  return {
    temp,get,start,request,origin:()=>new URL(base).origin,now:()=>now,tick:ms=>{now+=ms},
    login:(pw=password,status=200)=>request('admin/login','POST',{password:pw},status),
    send:(body,status)=>request('lists','POST',body,status),
    cookie:()=>cookie
  }
}

test('创建清单、同一请求重试和认证后收件。收货资料只出现在商家字段中',async t=>{
  const api=await setup(t)
  assert.deepEqual(await api.request('health'),{ok:true,revision:M.revision,retentionDays:90})
  const input=sample()
  const responses=await Promise.all([api.send(input),api.send(input)])
  const first=responses[0]
  assert.deepEqual(responses[1],first)
  assert.match(first.id,/^[A-F0-9]{12}$/)
  assert.deepEqual(first,{id:first.id,createdAt:new Date(api.now()).toISOString()})
  for(const [field,value] of Object.entries({note:'修改备注',customer:'另一家',phone:'0039 2222222',address:'另一家分店的新地址',contact:'另一位'})) {
    const err = await api.send({...input,[field]:value},409)
    assert.equal(err.code,'IDEMPOTENCY_CONFLICT')
    assert(!JSON.stringify(err).includes(value))
  }
  assert.equal((await api.request('admin/lists','GET',undefined,401)).code,'UNAUTHORIZED')
  await api.request('lists/'+first.id,'GET',undefined,404)
  await api.login()
  const page=await api.request('admin/lists')
  assert.equal(page.total,1)
  assert.equal(page.pageSize,20)
  assert.equal(page.retentionDays,90)
  const {customer,phone,address,contact,note}=input
  const text=M.summary(input.rows,note).text
  assert.match(text,/€3\.80/)
  assert.match(text,/待询价 1 项/)
  for(const value of [customer,phone,address,contact,input.requestId]) assert(!text.includes(value))
  assert.deepEqual(page.items,[{...first,status:'new',customer,phone,address,contact,note,text,kinds:2,qty:5}])
  await api.request('admin/lists/'+first.id,'DELETE')
  assert.equal((await api.request('admin/lists')).total,0)
  await api.send(input,409)
  await api.request('admin/lists/'+first.id,'DELETE',undefined,404)
})

test('小程序生成请求，经同机 HTTPS 反代发送后可从管理员会话读取及处理',async t=>{
  const api=await setup(t)
  const sampleData=sample()
  const receipt={...M.summary(sampleData.rows,sampleData.note),revision:M.revision}
  const input=submit.prepare(receipt,sampleData)
  const headers={'X-Forwarded-Proto':'https',origin:api.origin().replace('http:','https:')}
  const {id}=await api.request('lists','POST',input,200,headers)
  await api.request('admin/login','POST',{password},200,headers)
  const page=await api.request('admin/lists?status=new&page=1','GET',undefined,200,headers)
  assert.equal(page.items[0].text,receipt.text)
  assert.equal(page.items[0].phone,sampleData.phone)
  await api.request('admin/lists/'+id,'PATCH',{status:'confirmed'},200,headers)
  await api.request('admin/lists/'+id,'DELETE',undefined,200,headers)
  await api.request('admin/logout','POST',{},200,headers)
  await api.request('admin/lists','GET',undefined,401,headers)
})

test('收货信息和授权必填，拒绝注入报价、重复规格、超量及无效请求',async t=>{
  const api=await setup(t)
  const body=sample()
  const row=body.rows[0]
  for(const invalid of [
    {customer:' '},{customer:'a'.repeat(41)},{phone:undefined},{phone:'123456'},
    {phone:'+1+234567890'},{phone:'0123456789012345'},{phone:'123abcd4567'},
    {address:'x'},{address:'A'.repeat(201)},{contact:'X'.repeat(41)},{note:'a'.repeat(101)},
    {consent:false},{consent:'true'},{requestId:'short'},{price:1},{text:'任意文字'},
    {rows:[row,row]},{rows:[]},{rows:[{...row,n:1000}]},{rows:[{...row,n:1.2}]},
    {rows:[{...row,price:1}]},{rows:[{...row,key:'missing'}]},{rows:[null]}
  ]) await api.send({...body,...invalid},400)
  const bad = await api.get('api/lists',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})
  assert.equal(bad.status,400)
  assert.equal((await bad.json()).code,'INVALID_JSON')
  assert.equal((await api.send({...body,note:'x'.repeat(130*1024)},400)).code,'BODY_TOO_LARGE')
  await api.login()
  assert.equal((await api.request('admin/lists')).total,0)
  await api.send({...body,phone:'+39 000.1234567',address:'Via X, 10\r\n00000 Roma',contact:undefined,note:undefined})
  const [item]=(await api.request('admin/lists')).items
  assert.equal(item.contact,'')
  assert.equal(item.address,'Via X, 10 00000 Roma')
})

test('改价后重试保留原回执和报价，新清单必须匹配新目录，外部脚本不执行',async t=>{
  const api=await setup(t)
  const first=await api.send(sample())
  const project=path.join(api.temp,'export')
  const dir=path.join(project,'miniprogram','data')
  fs.mkdirSync(dir,{recursive:true})
  const catalog=JSON.parse(JSON.stringify(require('../miniprogram/data/catalog')))
  catalog.products.find(p=>p.id==='color').price=222
  catalog.products.find(p=>p.id==='gel').options[1].soldOut=true
  const data='module.exports = /* LYMEA_JSON_BEGIN */\n'+JSON.stringify(catalog)+'\n/* LYMEA_JSON_END */;'
  fs.writeFileSync(path.join(dir,'catalog.js'),data)
  fs.writeFileSync(path.join(dir,'store.js'),'throw Error("不应执行外部脚本")')
  await api.start({project})
  const {revision}=await api.request('health')
  assert.notEqual(revision,M.revision)
  assert.deepEqual(await api.send(sample()),first)
  assert.equal((await api.send(sample(2),409)).code,'CATALOG_CHANGED')
  await api.send({...sample(2),revision,rows:[{key:M.itemFor.gel.opts[1].key,n:1}]},400)
  api.tick(5)
  await api.send({...sample(2),revision})
  await api.login()
  const page=await api.request('admin/lists')
  assert.equal(page.total,2)
  assert.match(page.items[1].text,/€3\.80/)
  assert.match(page.items[0].text,/€4\.44/)
  fs.writeFileSync(path.join(dir,'catalog.js'),data+'\nthrow Error("不应执行外部脚本")')
  assert.throws(()=>createServer({project,dataDir:api.temp,adminPassword:password}),/目录文件/)
})

test('商家登录、同源限制、状态筛选分页、注销和会话到期',async t=>{
  const api=await setup(t)
  const ids=[]
  for(let n=0;n<21;n++) ids.push((await api.send(sample(n))).id)
  const route='admin/lists/'+ids[0]
  await api.request(route,'PATCH',{status:'confirmed'},401)
  await api.request(route,'DELETE',undefined,401)
  await api.login('错误密码',401)
  await api.request('admin/login','POST',{password},403,{origin:'https://other.invalid'})
  await api.request('admin/login','POST',{password},403,{'X-Lymea-Admin':''})
  const secure = await api.get('api/admin/login',{method:'POST',headers:{
    'X-Lymea-Admin':'1','X-Forwarded-Proto':'https','Content-Type':'application/json'
  },body:JSON.stringify({password})})
  assert.equal(secure.status,200)
  const set = secure.headers.get('set-cookie')
  for(const flag of ['HttpOnly','SameSite=Strict','Secure','Max-Age=43200','Path=/lymea/api/admin/']) assert(set.includes(flag))
  await api.login()
  const cookie=api.cookie()
  const page=await api.request('admin/lists?status=all&page=2')
  assert.equal(page.total,21)
  assert.deepEqual(page.items.map(v=>v.id),[ids[0]])
  await api.request('admin/lists?page=-2','GET',undefined,400)
  await api.request('admin/lists?status=hidden','GET',undefined,400)
  await api.request(route,'PATCH',{status:'hidden'},400)
  await api.request(route,'PATCH',{status:'confirmed'})
  assert.equal((await api.request('admin/lists?status=new')).total,20)
  assert.equal((await api.request('admin/lists?status=confirmed')).items[0].id,ids[0])
  await api.request(route,'PATCH',{status:'done'})
  assert.equal((await api.request('admin/lists?status=done')).total,1)
  await api.request('admin/logout','POST',{})
  await api.request('admin/lists','GET',undefined,401,{cookie})
  await api.login()
  api.tick(DAY/2)
  await api.request('admin/lists','GET',undefined,401)
})

test('自动过期，延长保留期限不会延长已发送清单的期限',async t=>{
  const api=await setup(t,{retentionDays:2})
  await api.send(sample())
  api.tick(DAY)
  await api.start({retentionDays:90})
  await api.send(sample(2))
  api.tick(DAY)
  await api.login()
  assert.equal((await api.request('admin/lists')).total,1)
  await api.send(sample(),409)
  await api.start({retentionDays:1})
  await api.login()
  await api.send(sample(2),409)
  assert.equal((await api.request('admin/lists')).total,0)
})

test('登录与发送限流相互独立，冷却后可以重试',async t=>{
  const api=await setup(t)
  for(let i=0;i<8;i++) await api.login('bad',401)
  await api.login(password,429)
  for(let i=0;i<30;i++) await api.send(sample())
  assert.equal((await api.send(sample(),429)).code,'RATE_LIMITED')
  api.tick(60001)
  await api.login()
  await api.send(sample())
  assert.equal((await api.request('admin/lists')).total,1)
})

test('拒绝弱口令，生成可复用的强密码，限制静态目录和本机演示',async t=>{
  const old=process.env.LYMEA_ADMIN_PASSWORD
  const demo=process.env.LYMEA_LOCAL_DEMO
  delete process.env.LYMEA_ADMIN_PASSWORD
  delete process.env.LYMEA_LOCAL_DEMO
  t.after(()=>{
    if(old!==undefined) process.env.LYMEA_ADMIN_PASSWORD=old
    if(demo!==undefined) process.env.LYMEA_LOCAL_DEMO=demo
    else delete process.env.LYMEA_LOCAL_DEMO
  })
  const api=await setup(t,{adminPassword:undefined})
  const generated=fs.readFileSync(path.join(api.temp,'admin-password.txt'),'utf8').trim()
  assert(generated.length>=32)
  await api.login(generated)
  for(const [route,mime] of [['admin/','text/html'],['admin/app.js','text/javascript'],['admin/style.css','text/css']]) {
    const res=await api.get(route)
    assert.equal(res.status,200)
    assert(res.headers.get('content-type').includes(mime))
    assert(res.headers.get('content-security-policy').includes("frame-ancestors 'none'"))
    assert(!(await res.text()).includes(generated))
  }
  for(const route of ['demo/','admin/index.js','admin/admin-password.txt','admin/inbox.sqlite','admin/.data/admin-password.txt']) {
    assert.equal((await api.get(route)).status,404)
  }
  for(const weak of ['','123456789012345','password123456','aaaaaaaaaaaaa']) {
    assert.throws(()=>createServer({dataDir:api.temp,adminPassword:weak,project:ROOT}),/密码/)
  }
  process.env.LYMEA_LOCAL_DEMO='1'
  await api.start()
  await api.login(generated)
  const preview=await api.get('demo/')
  assert.equal(preview.status,200)
  assert.match(preview.headers.get('content-type'),/text\/html/)
  await preview.body.cancel()
  assert.equal((await api.get('demo/',{headers:{'X-Forwarded-Proto':'https'}})).status,404)
})
