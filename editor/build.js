'use strict'
// 先从同一份项目生成选品页，再运行 node editor/build.js 选品体验.html。
// 构建只读本地文件。把顾客模板、静态素材和原生项目骨架分别嵌入商家维护页。
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n')
const source = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')
const pageFile = process.argv[2] || path.join(root, '选品体验.html')
const page = fs.readFileSync(pageFile, 'utf8').replace(/\r\n/g, '\n')
const start = '/* LYMEA_JSON_BEGIN */'
const end = '/* LYMEA_JSON_END */'

function catalogParts(text) {
  const pos = text.indexOf(start), finish = text.indexOf(end)
  if (pos < 0 || finish <= pos || text.lastIndexOf(start) !== pos || text.lastIndexOf(end) !== finish) {
    throw Error('商品数据标记不完整，请检查 catalog.js 并用 preview/build.py 重新生成选品页。')
  }
  return [text.slice(0, pos + start.length), text.slice(pos + start.length, finish), text.slice(finish)]
}
const [head, body, tail] = catalogParts(source('miniprogram/data/catalog.js'))
const catalog = JSON.parse(body)
const [before, , after] = catalogParts(page)
const assetToken = 'const $assets='
const assetStart = before.indexOf(assetToken) + assetToken.length
const assetEnd = before.indexOf(';\nconst $modules=', assetStart)
if (assetStart < assetToken.length || assetEnd <= assetStart) {
  throw Error('选品页缺少图片资源标记，请用 preview/build.py 重新生成选品页。')
}
// 模板不保留旧目录和图片集合，发布时仅注入当前上架商品与对应的图片。
const web = [before.slice(0, assetStart), before.slice(assetEnd), after]
const images = {}, assets = {}
// 只打包已知的原生文件，避免将本机配置、商品备份或无关图片混入导出模板。
const {description, miniprogramRoot, compileType, projectname, setting} = JSON.parse(source('project.config.json'))
const config = {
  description, miniprogramRoot, compileType, appid:'touristappid', projectname,
  setting:{es6:!!setting.es6, minified:!!setting.minified, postcss:!!setting.postcss, enhance:!!setting.enhance, urlCheck:true},
  packOptions:{ignore:[],include:[]}
}
const files = {'project.config.json': JSON.stringify(config, null, 2) + '\n'}
const nativeFiles = ['app.js', 'app.json', 'app.wxss', 'sitemap.json', 'data/store.js', 'data/submit.js',
  'pages/store/index.js', 'pages/store/index.json', 'pages/store/index.wxml', 'pages/store/index.wxss']
for (const name of nativeFiles) files['miniprogram/' + name] = source('miniprogram/' + name)
// 导出 ZIP 时才写入商家填写的公开配置。离线顾客模板不带真实提交地址。
const offline = 'module.exports = {"apiBase":"","merchant":"","privacyContact":""}'
files['miniprogram/data/config.js'] = offline + '\n'
const factory = /"data\/config":function\(module,exports,require\)\{\n([\s\S]*?)\n\}/.exec(page)
if (!factory || factory[1].trim() !== offline) {
  throw Error('顾客模板缺少离线配置，请用 preview/build.py 重新生成选品页。')
}

const icons = 'arrow back bag bin cart-on cart check close copy grid-on grid heart-on heart history home-on home info logo minus next plus-dark plus receipt search user-on user'
const shared = new Set(icons.split(' ').map(name => name + '.png').concat(
  ['hero.jpg', 'gel.jpg', 'oil.jpg'], catalog.categories.map(c => 'zone-' + c.id + '.jpg')))
for (const name of fs.readdirSync(path.join(root,'miniprogram/assets')).sort()) {
  const photo = /^p([1-9]\d*)\.jpg$/.exec(name)
  if (!photo && !shared.has(name)) continue
  const bytes = fs.readFileSync(path.join(root, 'miniprogram/assets', name))
  const mime = name.endsWith('.png') ? 'png' : 'jpeg'
  const url = 'data:image/' + mime + ';base64,' + bytes.toString('base64')
  if (photo) images[photo[1]] = url
  else assets['/assets/' + name] = url
}
for (const name of shared) {
  if (!assets['/assets/' + name]) throw Error('缺少界面素材 ' + name)
}
for (const p of catalog.products) {
  if (!Number.isSafeInteger(p.pic) || p.pic < 1 || !images[p.pic]) throw Error('缺少商品图片，请核对商品 ' + p.id)
}
// 避免将不同版本的分享规则打成同一份维护工具。
for (const name of ['miniprogram/data/store.js', 'miniprogram/data/submit.js', 'miniprogram/pages/store/index.js']) {
  if (!files[name] || !page.includes(files[name].replace(/<\/script/gi, '<\\/script'))) {
    throw Error(name + ' 与选品页版本不同，请先运行 python3 preview/build.py 选品体验.html。')
  }
}
const exportKit = {web, head, tail, assets, files}
const data = JSON.stringify({catalog, images, exportKit}).replace(/</g, '\\u003c')
const scripts = ['export-tools.js','bulk.js','groups.js','data-tools.js','editor.js']
const script = scripts.map(read).join('\n;\n').replace(/<\/script/gi, '<\\/script')
const html = read('index.html')
  .replace('@@LOGO@@', () => assets['/assets/logo.png'])
  .replace('@@STYLE@@', () => read('style.css'))
  .replace('@@DATA@@', () => data)
  .replace('@@SCRIPT@@', () => script)
fs.writeFileSync(path.join(root, '商品维护.html'), html)
console.log('商品维护.html 已生成，共 ' + catalog.products.length + ' 款商品，' + Object.keys(images).length + ' 张产品图。')
