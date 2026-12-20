'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { check } = require('../scripts/check')

const repo = path.join(__dirname, '..')
const cli = path.join(repo, 'scripts/check.js')
const settings = {apiBase:'https://shop.example.org/lymea', merchant:'测试店铺', privacyContact:'shop@example.org'}
const fixtureId = 'wx0123456789abcdef'

function project(t) {
  const parent = fs.realpathSync(os.tmpdir())
  const tmp = fs.mkdtempSync(path.join(parent, 'lymea-check-'))
  t.after(() => {
    assert.equal(fs.realpathSync(tmp),tmp)
    assert.equal(path.dirname(tmp),parent)
    fs.rmSync(tmp, {recursive:true, force:true})
  })
  const root = path.join(tmp, '微信工程 LYMEA-Store')
  const mini = path.join(root, 'miniprogram')
  fs.cpSync(path.join(repo, 'miniprogram'), mini, {recursive:true})
  const config = JSON.parse(fs.readFileSync(path.join(repo, 'project.config.json'), 'utf8'))
  const publish = appid => fs.writeFileSync(path.join(root, 'project.config.json'), JSON.stringify({...config, appid}))
  const write = (key, value) => fs.writeFileSync(path.join(mini, key), value)
  const configure = obj => write('data/config.js', 'module.exports = ' + JSON.stringify(obj))
  const catalog = data => write('data/catalog.js', 'module.exports = /* LYMEA_JSON_BEGIN */\n' + JSON.stringify(data) + '\n/* LYMEA_JSON_END */;')
  const run = (...args) => spawnSync(process.execPath, [cli, ...args, root], {encoding:'utf8', windowsHide:true})
  const errors = () => check(root, {release:true}).errors.join('\n')
  publish(fixtureId)
  configure(settings)
  return {root, mini, run, errors, publish, write, configure, catalog}
}

test('外部工程及游客模式，提审检查另验 AppID 和商家配置', t => {
  const p = project(t)
  const good = p.run('--release')
  assert.equal(good.status, 0, good.stderr)
  assert.match(good.stdout, /不代表微信审核通过/)
  assert.match(good.stdout, /38 款上架商品，89 个规格/)
  p.publish('touristappid')
  p.configure({apiBase:'', merchant:'', privacyContact:''})
  const preview = p.run()
  assert.equal(preview.status, 0, preview.stderr)
  assert.match(preview.stderr, /仅可体验/)
  const blocked = p.run('--release')
  assert.equal(blocked.status, 1)
  for (const key of ['AppID','apiBase','merchant','privacyContact']) assert.ok(blocked.stderr.includes(key))
  p.publish('wx-wrong')
  p.configure({...settings, apiBase:'http://127.0.0.1/lymea', privacyContact:'invalid@'})
  assert.match(p.errors(), /AppID 格式错误[\s\S]+apiBase[\s\S]+privacyContact/)
  p.configure({...settings, extra:'secret'})
  assert.match(p.errors(), /其他配置项/)
})

test('单商品工程只需要对应专区图、商品图和在售横幅', t => {
  const p = project(t)
  const data = structuredClone(require('../miniprogram/data/catalog'))
  const item = data.products.find(x => x.id === 'color')
  data.products = [item]
  for (const zone of data.categories) zone.groups = zone.groups.filter(g => item.paths.includes(zone.id + '/' + g.id))
  const dir = path.join(p.mini, 'assets')
  for (const file of fs.readdirSync(dir)) {
    if (file.endsWith('.jpg') && !['zone-hair.jpg', 'hero.jpg', 'p' + item.pic + '.jpg'].includes(file)) fs.unlinkSync(path.join(dir, file))
  }
  p.catalog(data)
  assert.equal(p.errors(), '')
  fs.unlinkSync(path.join(dir, 'hero.jpg'))
  assert.match(p.errors(), /缺少文件 assets\/hero.jpg/)
  item.options.forEach(o => { o.soldOut = true })
  p.catalog(data)
  assert.match(p.errors(), /没有可选商品/)
  assert.doesNotMatch(p.errors(), /hero.jpg/)
  item.hidden = true
  p.catalog(data)
  assert.match(p.errors(), /隐藏商品/)
})

test('校验图片、包体积、JS 语法、配置及页面事件', t => {
  const p = project(t)
  p.write('assets/p1.jpg', 'bad')
  p.write('extra.json', Buffer.alloc(2 * 1024 * 1024))
  p.write('app.js', 'App({')
  p.write('pages/store/index.json', '{')
  p.write('pages/store/index.wxml', '<view bind:tap="missingHandler"></view>')
  const errors = p.errors()
  for (const label of ['图片格式异常', '多余文件', '2 MiB', 'app.js 校验失败', 'index.json 校验失败', 'missingHandler']) {
    assert.ok(errors.includes(label), errors)
  }
})

test('提审检查对清单字段使用收件服务的字符和长度限制', t => {
  const p = project(t)
  const data = structuredClone(require('../miniprogram/data/catalog'))
  const item = data.products.find(x=>x.id==='color')
  const spec = item.options[0]
  Object.assign(item,{name:'染'.repeat(38)+'🌷',size:'s'.repeat(32),unit:'瓶'.repeat(6),sku:'a'.repeat(40),desc:'第一行\n第二行'})
  spec.name='色'.repeat(46)+'🌷'
  p.catalog(data)
  assert.equal(p.errors(),'')
  for (const [target,key,value,label] of [
    [item,'name','商品\t测试','名称'],[item,'size','1\u2028L','容量'],[item,'unit','支\ud800','单位'],
    [item,'sku','HC\u007fA','货号'],[spec,'name','A\u2029B','规格名'],
    [item,'name','x'.repeat(41),'名称'],[item,'size','x'.repeat(33),'容量'],
    [item,'unit','x'.repeat(7),'单位'],[item,'sku','x'.repeat(41),'货号'],[spec,'name','x'.repeat(49),'规格名']
  ]) {
    const original=target[key]
    target[key]=value
    p.catalog(data)
    assert.ok(p.errors().includes(label),key+' '+JSON.stringify(value))
    target[key]=original
  }
})

test('仅做语法和数据检查，绝不运行外部工程中的代码', t => {
  const p = project(t)
  const marker = path.join(p.root, 'must-not-exist')
  const code = 'require("node:fs").writeFileSync(' + JSON.stringify(marker) + ', "ran")\n'
  for (const name of ['app.js', 'data/store.js', 'data/catalog.js', 'data/config.js', 'pages/store/index.js']) {
    p.write(name, code + fs.readFileSync(path.join(p.mini, name), 'utf8'))
  }
  const r = p.run('--release')
  assert.equal(r.status, 1)
  assert.match(r.stderr, /catalog.js 校验失败/)
  assert.match(r.stderr, /config.js 校验失败/)
  assert.equal(fs.existsSync(marker), false)
})
