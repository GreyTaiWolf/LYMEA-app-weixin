'use strict'
// 只读取工程。JS 只编译语法，商品目录只解析标记内的 JSON。
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { spawnSync } = require('node:child_process')

const page = 'pages/store/index'
const core = ['app.js', 'app.json', 'app.wxss', 'sitemap.json', 'data/store.js', 'data/catalog.js', 'data/config.js', 'data/submit.js',
  ...['js', 'json', 'wxml', 'wxss'].map(ext => page + '.' + ext)]
const zones = ['hair', 'nails', 'wax', 'beauty']
const icons = 'arrow back bag bin cart-on cart check close copy grid-on grid heart-on heart history home-on home info logo minus next plus-dark plus receipt search user-on user'
const limit = 2 * 1024 * 1024
const nonempty = s => typeof s === 'string' && s.trim()
// 和收件服务按 UTF-16 长度校验同一组清单字段，商品详情仍允许分行。
const validLine = (s,max) => typeof s === 'string' && s.length <= max &&
  s.isWellFormed() && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(s)
const validPrice = n => n == null || (Number.isSafeInteger(n) && n > 0 && n <= 99999999)
const validId = s => typeof s === 'string' && /^[a-z][a-z0-9-]{0,60}$/.test(s)
const domain = s => s && s.length <= 253 && s.includes('.') && !/\.(?:\d+|local|localhost)$/i.test(s)
  && s.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))
const banners = new Map([['color', 'hero'], ['gel', 'gel'], ['oil', 'oil']])

function publicConfig(text, issue) {
  const match = text.trim().match(/^(?:\/\/[^\n]*\n\s*)*module\.exports\s*=\s*(\{[\s\S]*\})\s*;?$/)
  if (!match) throw Error('请按 module.exports = {...} 填写公开 JSON 配置')
  const config = JSON.parse(match[1])
  const {apiBase, merchant, privacyContact} = config
  if (Object.keys(config).some(k => !['apiBase', 'merchant', 'privacyContact'].includes(k))) {
    throw Error('含其他配置项，切勿在小程序中保存密钥或后台密码')
  }
  const host = typeof apiBase === 'string' && apiBase.match(/^https:\/\/([^/]+)\/lymea$/)?.[1]
  if (!domain(host)) issue('请将 data/config.js 的 apiBase 设为 https://域名/lymea')
  if (!nonempty(merchant) || merchant.length > 80 || /[\u0000-\u001f\u007f]/.test(merchant)) issue('请在 data/config.js 填写经营主体名称 merchant（最多 80 字）')
  const email = typeof privacyContact === 'string' && privacyContact.match(/^[^\s@<>]+@([^\s@<>]+)$/)
  if (!email || privacyContact.length > 254 || !domain(email[1])) issue('请在 data/config.js 填写有效联系邮箱 privacyContact')
}

function catalog(text, report, expected, issue) {
  const match = text.trim().match(/^(?:\/\/[^\n]*\n)?\s*module\.exports\s*=\s*\/\*\s*LYMEA_JSON_BEGIN\s*\*\/([\s\S]*?)\/\*\s*LYMEA_JSON_END\s*\*\/\s*;?$/)
  if (!match) throw Error('缺少 LYMEA_JSON_BEGIN / LYMEA_JSON_END 标记或夹带其他代码')
  const data = JSON.parse(match[1])
  if (!Array.isArray(data.categories) || !Array.isArray(data.products)) throw Error('缺少专区或商品列表')
  if (Object.keys(data).some(k => !['categories', 'products'].includes(k))) issue('目录中包含额外数据，请仅导出公开商品')
  const paths = new Set(), ids = new Set(), skus = new Set()
  if (data.categories.length !== zones.length) throw Error('请保留四个专区')
  data.categories.forEach((zone, i) => {
    if (zone?.id !== zones[i] || !nonempty(zone.name) || !Array.isArray(zone.groups)) throw Error('专区资料异常')
    for (const g of zone.groups) {
      const key = zone.id + '/' + g?.id
      if (!validId(g?.id) || !nonempty(g.name) || paths.has(key)) throw Error('小类名称或编号异常')
      paths.add(key)
    }
  })
  for (const [i, p] of data.products.entries()) {
    const fail = msg => { throw Error('第 ' + (i + 1) + ' 款商品' + msg) }
    if (!validId(p?.id) || ids.has(p.id)) fail('编号无效或重复')
    ids.add(p.id)
    for (const [field,label,max] of [['name','名称',40],['size','容量或规格',32],['unit','销售单位',6],['sku','货号',40]]) {
      if (field==='sku' && p.sku===undefined) continue
      if (!validLine(p[field],max) || (field!=='sku' && !p[field].trim())) {
        fail(label+'无效，请填写有效单行文字，最多 '+max+' 字')
      }
    }
    if (!Array.isArray(p.paths) || !p.paths.length || p.paths.some(k => !paths.has(k))) fail('未关联有效分类')
    if (!Array.isArray(p.options) || !validPrice(p.price)) fail('规格或单价无效')
    if (['hidden', 'soldOut', 'featured'].some(k => k in p && typeof p[k] !== 'boolean')) fail('上架、售罄或精选状态无效')
    if (['it', 'desc'].some(k => k in p && typeof p[k] !== 'string')) fail('外文名或说明无效')
    if (!Number.isSafeInteger(p.pic) || p.pic <= 0) fail('图片编号无效')
    expected.add('assets/p' + p.pic + '.jpg')
    if (p.sku) {
      const sku = p.sku.trim().toLowerCase()
      if (skus.has(sku)) fail('货号重复')
      skus.add(sku)
    }
    const names = new Set()
    for (const o of p.options) {
      if (!validLine(o?.name,48) || !o.name.trim()) fail('规格名无效，请填写有效单行文字，最多 48 字')
      if (!validPrice(o.price) || (o.color && !/^#[a-f0-9]{6}$/i.test(o.color))) fail('规格价格或颜色无效')
      if ('soldOut' in o && typeof o.soldOut !== 'boolean') fail('规格售罄状态无效')
      const name = o.name.trim().toLowerCase()
      if (names.has(name)) fail('规格名重复')
      names.add(name)
    }
    if (p.hidden) {
      issue('目录含隐藏商品，请通过维护工具重新导出顾客工程')
      continue
    }
    report.products++
    report.options += p.options.length || 1
    for (const k of p.paths) expected.add('assets/zone-' + k.split('/')[0] + '.jpg')
    if (!p.soldOut && (!p.options.length || p.options.some(o => !o.soldOut))) {
      report.available++
      if (banners.has(p.id)) expected.add('assets/' + banners.get(p.id) + '.jpg')
    }
  }
  if (!report.available) issue('没有可选商品，请至少上架一款有货商品')
}

function checkPage(js, wxml, issue) {
  if (!/\bPage\s*\(\s*\{/.test(js) || !wxml.includes('<view')) issue('页面入口或模板为空')
  const handlers = new Set(Array.from(js.matchAll(/^\s*(?:async\s+)?([\w$]+)\s*\([^)]*\)\s*\{/gm), m => m[1]))
  const bindings = wxml.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\s(?:catch|bind):?[\w-]+\s*=\s*["']([^"']*)["']/g)
  for (const [, fn] of bindings) {
    if (!handlers.has(fn)) issue('页面事件缺少处理函数 ' + fn)
  }
}

function compile(mini, issue) {
  const bin = 'C:/Program Files (x86)/Tencent/微信web开发者工具/resources/app.asar.unpacked/node_modules/wcc-exec'
  const commands = [
    ['wcc.exe', ['./' + page + '.wxml']],
    ['wcsc.exe', ['-pc', '2', './app.wxss', './' + page + '.wxss']]
  ]
  for (const [name, args] of commands) {
    const exe = path.join(bin, name)
    if (!fs.existsSync(exe)) return issue('没有找到 Windows 微信开发者工具编译器 ' + exe)
    const result = spawnSync(exe, args, {cwd:mini, encoding:'utf8', windowsHide:true, timeout:30000})
    if (result.status !== 0) {
      const details = result.error?.message || result.stderr || result.stdout || '退出码 ' + result.status
      issue(name + ' 编译失败，' + details.slice(0, 1000))
    }
  }
}

function check(root, {release = false, native = false} = {}) {
  const report = {errors:[], warnings:[], products:0, options:0, available:0, bytes:0, appid:''}
  const error = msg => { if (!report.errors.includes(msg)) report.errors.push(msg) }
  const warn = msg => { if (!report.warnings.includes(msg)) report.warnings.push(msg) }
  const strict = release ? error : warn
  const mini = path.join(root, 'miniprogram')
  const config = path.join(root, 'project.config.json')
  const files = new Set(), src = {}, json = {}
  const expected = new Set(core)
  for (const name of icons.split(' ')) expected.add('assets/' + name + '.png')

  function scan(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
      const file = path.join(dir, entry.name)
      const key = path.relative(mini, file).split(path.sep).join('/')
      if (entry.isDirectory()) scan(file)
      else if (entry.isFile()) {
        files.add(key)
        report.bytes += fs.statSync(file).size
      } else error('不支持链接或特殊文件 ' + key)
    }
  }
  try {
    if (!fs.lstatSync(config).isFile() || !fs.lstatSync(mini).isDirectory()) throw Error('请选择含 project.config.json 和 miniprogram 的工程目录')
    const project = JSON.parse(fs.readFileSync(config, 'utf8').replace(/^\uFEFF/, ''))
    report.appid = project.appid
    if (project.appid === 'touristappid') strict('touristappid 仅可体验，提审前请填写真实小程序 AppID')
    else if (typeof project.appid !== 'string' || !/^wx[0-9a-fA-F]{16}$/.test(project.appid)) error('AppID 格式错误，应为 wx 加 16 位十六进制字符')
    if (project.compileType !== 'miniprogram' || !/^(?:\.\/)?miniprogram\/?$/.test(project.miniprogramRoot)) error('请检查 project.config.json 内的 compileType 和 miniprogramRoot')
    if (project.setting?.urlCheck === false) strict('请在项目设置中启用合法域名校验')
    if (project.packOptions?.include?.length || project.packOptions?.ignore?.length) strict('请移除额外打包规则，防止缺失或夹带文件')
    scan(mini)
  } catch (e) {
    error('无法读取工程，请选择含 project.config.json 的目录。' + e.message)
    return report
  }
  if (report.bytes > limit) strict('原生文件估算超过 2 MiB，请压缩图片并在开发者工具核实编译体积')
  else if (report.bytes > 1900000) warn('主包估算接近 2 MiB，请留意开发者工具的编译体积')

  for (const name of core) {
    if (!files.has(name)) continue
    try {
      const text = src[name] = fs.readFileSync(path.join(mini, name), 'utf8').replace(/^\uFEFF/, '')
      if (name.endsWith('.js')) new vm.Script(text, {filename:name})
      if (name.endsWith('.json')) {
        const value = JSON.parse(text)
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('配置应为 JSON 对象')
        json[name] = value
      }
      if (name === 'data/catalog.js') catalog(text, report, expected, strict)
      if (name === 'data/config.js') publicConfig(text, strict)
    } catch (e) { error(name + ' 校验失败，' + e.message) }
  }
  const app = json['app.json']
  if (app && (!Array.isArray(app.pages) || app.pages.length !== 1 || app.pages[0] !== page || app.sitemapLocation !== 'sitemap.json')) error('app.json 页面路径或 sitemapLocation 错误')
  if (!Array.isArray(json['sitemap.json']?.rules)) error('请检查 sitemap.json 规则')
  if (!/\bApp\s*\(/.test(src['app.js'])) error('app.js 未注册 App')
  const template = src[page + '.wxml'] || ''
  checkPage(src[page + '.js'] || '', template, error)
  for (const [, name] of template.matchAll(/\bsrc=["']\/(assets\/[\w.-]+)["']/g)) {
    if (!files.has(name)) error('页面缺少图片 ' + name)
  }
  for (const name of expected) {
    if (!files.has(name)) error('缺少文件 ' + name)
    else if (name.startsWith('assets/')) {
      const data = fs.readFileSync(path.join(mini, name))
      const valid = name.endsWith('.png')
        ? data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && data.subarray(-8, -4).toString() === 'IEND'
        : data.subarray(0, 3).toString('hex') === 'ffd8ff' && data.subarray(-2).toString('hex') === 'ffd9'
      if (!valid) error('图片格式异常或不完整 ' + name)
    }
  }
  const extras = [...files].filter(name => !expected.has(name))
  if (extras.length) strict('原生目录含多余文件 ' + extras.slice(0, 5).join('、') + (extras.length > 5 ? ' 等 ' + extras.length + ' 个文件' : ''))
  if (native && !report.errors.length) compile(mini, error)
  return report
}

function main(args) {
  const dirs = args.filter(v => !v.startsWith('--'))
  if (dirs.length > 1 || args.some(v => v.startsWith('--') && !['--release', '--native'].includes(v))) {
    throw Error('用法 npm run check -- [--release] [--native] [解压后的工程目录]')
  }
  const root = dirs.length ? path.resolve(dirs[0]) : path.resolve(__dirname, '..')
  const release = args.includes('--release'), native = args.includes('--native')
  const r = check(root, {release, native})
  console.log('检查工程 ' + root)
  console.log(r.products + ' 款上架商品，' + r.options + ' 个规格，' + r.available + ' 款可选。原生文件估算 ' + (r.bytes / 1048576).toFixed(2) + ' MiB，编译体积以微信开发者工具为准。')
  r.warnings.forEach(msg => console.warn('提示　' + msg))
  r.errors.forEach(msg => console.error('未通过　' + msg))
  if (release) console.log('只校验 AppID 格式。请人工核对示例商品、价格、图片授权、主体资质、备案和隐私配置，完成真机测试。检查通过不代表微信审核通过。')
  if (r.errors.length) process.exitCode = 1
  else console.log('通过' + (release ? '提审前' : '') + '静态检查' + (native ? '及本机 WXML、WXSS 编译' : '') + '。')
}

if (require.main === module) {
  try { main(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exitCode = 1 }
}
module.exports = {check}
