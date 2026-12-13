// 顾客网页、微信项目共用同一份公开数据，在浏览器本地生成。
;(function () {
  'use strict'
  const {images, exportKit:kit} = JSON.parse(document.getElementById('data').textContent)
  const utf8 = new TextEncoder()
  const configPath = 'miniprogram/data/config.js'
  const nativeCode = Object.keys(kit.files).filter(p => p.startsWith('miniprogram/') && p!==configPath)
  const codeBytes = nativeCode.reduce((n, path) => n + utf8.encode(kit.files[path]).length, 0)
  const prefix = 'data:image/jpeg;base64,'
  const banners = {color:'hero', gel:'gel', oil:'oil'}
  const targetBytes = 1900000 // 预留编译余量，实际大小以微信开发者工具为准。
  const imageBytes = url => (url.length-url.indexOf(',')-1)*3/4 - (url.endsWith('==') ? 2 : url.endsWith('=') ? 1 : 0)
  const available = p => !p.soldOut && (!p.options.length || p.options.some(o => !o.soldOut))

  function invalid(field,message) {
    throw Object.assign(new Error(message), {field})
  }
  const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
  function configText({apiBase='',merchant='',privacyContact=''}={}) {
    apiBase = apiBase.trim()
    merchant = merchant.trim()
    privacyContact = privacyContact.trim()
    if (apiBase) {
      let url
      try { url = new URL(apiBase) } catch { /* 统一显示地址提示 */ }
      const host = url && url.hostname
      const valid = host && host.length<=253 && domain.test(host) && !/(\.localhost|\.local)$/.test(host)
      if (!valid || url.port || !/^https:\/\/[^/@?#\\\s]+\/lymea\/?$/.test(apiBase)) {
        invalid('apiBase','请填写 https://域名/lymea，不要添加端口、参数或登录信息。')
      }
      apiBase = url.origin+'/lymea'
    }
    if ((apiBase && !merchant) || merchant.length>80 || /[\u0000-\u001f\u007f]/.test(merchant)) {
      invalid('merchant','请填写商家主体全称，最多 80 个字。')
    }
    const email = privacyContact.match(/^[^\s@<>]+@([^\s@<>]+)$/)
    if ((apiBase || privacyContact) && (privacyContact.length>254 || !email || !domain.test(email[1]))) {
      invalid('privacyContact','请填写有效的隐私联系邮箱。')
    }
    const json = JSON.stringify({apiBase, merchant, privacyContact})
      .replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
    return 'module.exports = '+json+'\n'
  }

  function publicProduct(p) {
    const {id,name,it,size,unit,price,pic,desc,paths,sku,featured,soldOut} = p
    const options = p.options.map(({name,color,price,soldOut}) => ({name,color,price,soldOut}))
    return {id,name,it,size,unit,price,pic,desc,paths,sku,featured,soldOut,options}
  }

  function prepare(data) {
    const products = data.products.filter(p => !p.hidden).map(publicProduct)
    if (!products.length) throw Error('请先上架至少一款商品。')
    const paths = new Set(products.flatMap(p => p.paths))
    const categories = data.categories.map(({id,name,tagline,groups}) => ({
      id,name,tagline,
      groups:groups.filter(g => paths.has(id+'/'+g.id)).map(({id,name}) => ({id,name}))
    }))
    const assets = {...kit.assets}
    for (const zone of categories) {
      if (zone.groups.length) continue
      zone.tagline = ''
      delete assets['/assets/zone-'+zone.id+'.jpg']
    }
    for (const [id,banner] of Object.entries(banners)) {
      if (!products.some(p => p.id===id && available(p))) delete assets['/assets/'+banner+'.jpg']
    }
    const photos = Object.create(null)
    for (const p of products) {
      const n = p.pic
      if (!Number.isSafeInteger(n) || n < 1) throw Error('请核对「' + p.name + '」的图片编号。')
      const file = '/assets/p' + n + '.jpg'
      if (photos[file]) continue
      const url = data.photos && Object.prototype.hasOwnProperty.call(data.photos,n) ? data.photos[n] : images[n]
      if (!window.LyData.isJPEG(url)) {
        throw Error('「' + p.name + '」缺少有效的 JPEG 图片，请重新选择图片。')
      }
      photos[file] = url
    }
    // 在脚本内嵌入 JSON 时，商家输入的标签、分隔符和模板标记均作为普通文字保留。
    const json = '\n' + JSON.stringify({categories, products})
      .replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
      .replace(/\/\*/g,'\\u002f*') + '\n'
    return {assets, photos, json, moduleText:kit.head + json + kit.tail}
  }

  function web(data) {
    const {assets, photos, json} = prepare(data)
    const [beforeAssets, beforeCatalog, afterCatalog] = kit.web
    const embedded = JSON.stringify({...assets, ...photos})
    return new Blob([beforeAssets,embedded,beforeCatalog,json,afterCatalog], {type:'text/html;charset=utf-8'})
  }

  function measure({assets, photos, moduleText}, settings) {
    // 仅统计 miniprogram/ 中解压后的文件内容，不含开发工具配置和 ZIP 封装。
    const files = nativeCode.length + 2 + Object.keys(assets).length + Object.keys(photos).length
    let bytes = codeBytes + utf8.encode(moduleText).length + utf8.encode(configText(settings)).length
    for (const url of [...Object.values(assets), ...Object.values(photos)]) bytes += imageBytes(url)
    return {bytes, files, large:bytes>targetBytes}
  }
  const stats = (data,settings) => measure(prepare(data),settings)

  // 只处理此次导出的图片副本。按体积从大到小压缩，已达到建议大小就停止。
  async function shrink(data) {
    const pack = prepare(data)
    const copy = {...data, photos:{...data.photos}}
    let {bytes} = measure(pack), count = 0
    const entries = Object.entries(pack.photos).sort((a,b) => b[1].length-a[1].length)
    for (const [file,url] of entries) {
      if (bytes <= targetBytes) break
      const img = new Image()
      img.src = url
      await img.decode()
      const scale = Math.min(1,384/Math.max(img.naturalWidth,img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1,Math.round(img.naturalWidth*scale))
      canvas.height = Math.max(1,Math.round(img.naturalHeight*scale))
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img,0,0,canvas.width,canvas.height)
      const jpeg = canvas.toDataURL('image/jpeg',.72)
      if (!jpeg.startsWith(prefix+'/9j/') || imageBytes(jpeg) >= imageBytes(url)) continue
      const id = /^\/assets\/p(\d+)\.jpg$/.exec(file)[1]
      copy.photos[id] = jpeg
      bytes -= imageBytes(url)-imageBytes(jpeg)
      count++
    }
    return {data:copy, count, ...stats(copy)}
  }

  function binary(url) {
    const content = url.slice(url.indexOf(',')+1)
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(content)
    const raw = atob(content)
    const bytes = new Uint8Array(raw.length)
    for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i)
    return bytes
  }

  const table = new Uint32Array(256)
  for (let i=0; i<256; i++) {
    let c = i
    for (let j=0; j<8; j++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0)
    table[i] = c
  }
  function crc32(bytes) {
    let c = 0xffffffff
    for (let i=0; i<bytes.length; i++) c = (c >>> 8) ^ table[(c ^ bytes[i]) & 255]
    return (c ^ 0xffffffff) >>> 0
  }

  // ZIP Store。按文件写入 CRC、长度和偏移，静态项目模板和动态照片分开处理。
  function zip(data, appid='', settings) {
    appid = appid.trim()
    if (appid && !/^wx[0-9a-f]{16}$/.test(appid)) invalid('appid','请填写 wx 开头的 18 位小写小程序 AppID，或留空。')
    const clientConfig = configText(settings)
    const config = JSON.parse(kit.files['project.config.json'])
    config.appid = appid || 'touristappid'
    const {assets, photos, moduleText} = prepare(data)
    const local = [], central = []
    let size = 0, centralSize = 0, count = 0
    const now = new Date()
    const time = (now.getHours()<<11) | (now.getMinutes()<<5) | (now.getSeconds()>>1)
    const date = ((now.getFullYear()-1980)<<9) | ((now.getMonth()+1)<<5) | now.getDate()

    function add(path, bytes) {
      const name = utf8.encode('LYMEA-Store/' + path)
      const length = bytes.length
      if (count >= 65534 || name.length > 65535 || size + centralSize + length + name.length*2 + 98 >= 0xffffffff) {
        throw Error('项目过大，请减少商品数量或压缩商品图片后重试。')
      }
      const header = new DataView(new ArrayBuffer(30))
      header.setUint32(0,0x04034b50,true)
      header.setUint16(4,20,true)
      header.setUint16(6,0x0800,true) // UTF-8 文件名，压缩方式 0
      header.setUint16(10,time,true)
      header.setUint16(12,date,true)
      header.setUint32(14,crc32(bytes),true)
      header.setUint32(18,length,true)
      header.setUint32(22,length,true)
      header.setUint16(26,name.length,true)
      const dir = new DataView(new ArrayBuffer(46))
      dir.setUint32(0,0x02014b50,true)
      dir.setUint16(4,20,true)
      new Uint8Array(dir.buffer,6,26).set(new Uint8Array(header.buffer,4,26))
      dir.setUint32(42,size,true)
      local.push(header,name,bytes)
      central.push(dir,name)
      size += 30 + name.length + length
      centralSize += 46 + name.length
      count++
    }
    add('project.config.json',utf8.encode(JSON.stringify(config,null,2)+'\n'))
    for (const path of nativeCode) add(path,utf8.encode(kit.files[path]))
    add(configPath,utf8.encode(clientConfig))
    add('miniprogram/data/catalog.js',utf8.encode(moduleText))
    for (const collection of [assets,photos]) {
      for (const [path,url] of Object.entries(collection)) add('miniprogram'+path,binary(url))
    }
    const end = new DataView(new ArrayBuffer(22))
    end.setUint32(0,0x06054b50,true)
    end.setUint16(8,count,true)
    end.setUint16(10,count,true)
    end.setUint32(12,centralSize,true)
    end.setUint32(16,size,true)
    return new Blob([...local,...central,end],{type:'application/zip'})
  }
  window.LyExports = Object.freeze({web,zip,stats,shrink})
})()
