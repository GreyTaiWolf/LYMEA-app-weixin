'use strict'
// 先从同一份项目生成选品页，再运行 node editor/build.js 选品体验.html。
// 构建只读本地文件。把顾客模板、静态素材和原生项目骨架分别嵌入商家维护页。
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')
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
const files = {'project.config.json':source('project.config.json')}
let staticBytes = 0

function collect(dir) {
  const entries = fs.readdirSync(path.join(root, dir), {withFileTypes:true})
  for (const entry of entries.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
    const name = dir + '/' + entry.name
    if (entry.isDirectory()) { collect(name); continue }
    if (!entry.isFile() || name === 'miniprogram/data/catalog.js') continue
    if (name.startsWith('miniprogram/assets/')) {
      const ext = path.extname(name).toLowerCase()
      const mime = {'.png':'png','.jpg':'jpeg','.jpeg':'jpeg','.webp':'webp','.svg':'svg+xml'}[ext]
      if (!mime) continue
      const bytes = fs.readFileSync(path.join(root, name))
      const url = 'data:image/' + mime + ';base64,' + bytes.toString('base64')
      const asset = name.slice('miniprogram'.length)
      const photo = /^\/assets\/p([1-9]\d*)\.jpg$/.exec(asset)
      if (photo) images[photo[1]] = url
      else { assets[asset] = url; staticBytes += bytes.length }
    } else if (/\.(js|json|wxml|wxss|wxs)$/.test(name)) {
      files[name] = source(name)
      staticBytes += Buffer.byteLength(files[name])
    }
  }
}
collect('miniprogram')
for (const p of catalog.products) {
  if (!Number.isSafeInteger(p.pic) || p.pic < 1 || !images[p.pic]) throw Error('缺少商品图片，请核对商品 ' + p.id)
}
// 避免将不同版本的分享规则打成同一份维护工具。
for (const name of ['miniprogram/data/store.js', 'miniprogram/pages/store/index.js']) {
  if (!files[name] || !page.includes(files[name].replace(/<\/script/gi, '<\\/script'))) {
    throw Error(name + ' 与选品页版本不同，请先运行 python3 preview/build.py 选品体验.html。')
  }
}
const exportKit = {web, head, tail, assets, files, staticBytes}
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
