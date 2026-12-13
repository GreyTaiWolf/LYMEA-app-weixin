'use strict'
// 为本机开发者工具生成专用副本，不修改公开模板或任何商家导出工程。
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const dst=path.join(root,'.local','LYMEA-Store')
const file=path.join(root,'.local','appid.txt')
const appid=fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().replace(/^\uFEFF/,''):'touristappid'
if(appid!=='touristappid' && !/^wx[0-9a-f]{16}$/i.test(appid))throw Error('请核对 .local/appid.txt 中的小程序 AppID')
const result=require('./check').check(root)
if(result.errors.length)throw Error(result.errors.join('\n'))
fs.mkdirSync(dst,{recursive:true})
const project=JSON.parse(fs.readFileSync(path.join(root,'project.config.json'),'utf8'))
project.appid=appid
project.projectname='LYMEA-local-demo'
project.setting.urlCheck=false
fs.writeFileSync(path.join(dst,'project.config.json'),JSON.stringify(project,null,2)+'\n')
fs.cpSync(path.join(root,'miniprogram'),path.join(dst,'miniprogram'),{recursive:true})
fs.writeFileSync(path.join(dst,'miniprogram','data','config.js'),
  'module.exports = {"apiBase":"http://127.0.0.1:4188/lymea","merchant":"","privacyContact":""}\n')
console.log('本机联调专用，请勿上传。请导入 '+dst)
