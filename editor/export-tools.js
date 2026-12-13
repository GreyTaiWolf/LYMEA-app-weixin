// 顾客网页、微信项目共用同一份公开数据，在浏览器本地生成。
;(function () {
  'use strict'
  const {images, exportKit:kit} = JSON.parse(document.getElementById('data').textContent)
  const utf8 = new TextEncoder()
  const staticCount = Object.keys(kit.files).filter(p => p.startsWith('miniprogram/')).length +
    Object.keys(kit.assets).length
  const prefix = 'data:image/jpeg;base64,'

  function prepare(data) {
    const products = data.products.filter(p => !p.hidden)
    const photos = Object.create(null)
    for (const p of products) {
      const n = p.pic
      if (!Number.isSafeInteger(n) || n < 1) throw Error('请核对「' + p.name + '」的图片编号。')
      const file = '/assets/p' + n + '.jpg'
      if (photos[file]) continue
      const url = data.photos && Object.prototype.hasOwnProperty.call(data.photos,n) ? data.photos[n] : images[n]
      if (typeof url !== 'string' || !url.startsWith(prefix) || url.length <= prefix.length ||
          (url.length - prefix.length) % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(url.slice(prefix.length))) {
        throw Error('「' + p.name + '」缺少有效的 JPEG 图片，请重新选择图片。')
      }
      photos[file] = url
    }
    // 在脚本内嵌入 JSON 时，商家输入的标签、分隔符和模板标记均作为普通文字保留。
    const json = '\n' + JSON.stringify({categories:data.categories, products})
      .replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
      .replace(/\/\*/g,'\\u002f*') + '\n'
    return {photos, json, moduleText:kit.head + json + kit.tail}
  }

  function web(data) {
    const {photos, json} = prepare(data)
    const [beforeAssets, beforeCatalog, afterCatalog] = kit.web
    const assets = JSON.stringify({...kit.assets, ...photos})
    return new Blob([beforeAssets,assets,beforeCatalog,json,afterCatalog], {type:'text/html;charset=utf-8'})
  }

  function stats(data) {
    const {photos, moduleText} = prepare(data)
    // 仅统计 miniprogram/ 中解压后的文件内容，不含开发工具配置和 ZIP 封装。
    let bytes = kit.staticBytes + utf8.encode(moduleText).length
    for (const url of Object.values(photos)) {
      bytes += (url.length-prefix.length)*3/4 - (url.endsWith('==') ? 2 : url.endsWith('=') ? 1 : 0)
    }
    return {bytes, files:staticCount + 1 + Object.keys(photos).length}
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
  function zip(data) {
    const {photos, moduleText} = prepare(data)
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
    for (const [path,text] of Object.entries(kit.files)) add(path,utf8.encode(text))
    add('miniprogram/data/catalog.js',utf8.encode(moduleText))
    for (const collection of [kit.assets,photos]) {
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
  window.LyExports = Object.freeze({web,zip,stats})
})()
