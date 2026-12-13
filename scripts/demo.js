'use strict'
const path=require('node:path')
const {createServer}=require('../server')
const dataDir=path.resolve(__dirname,'../.local/demo')
process.env.LYMEA_LOCAL_DEMO='1'
delete process.env.LYMEA_ADMIN_PASSWORD
delete process.env.LYMEA_RETENTION_DAYS
const server=createServer({dataDir,project:path.resolve(__dirname,'..')})
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE'?'端口 4188 正在使用，请先确认本机演示服务是否已经启动。':'启动失败，请检查本机网络。')
  process.exitCode=1
})
server.listen(4188,'127.0.0.1',()=>{
  console.log('本机联调使用示例目录，请勿填写真实客户资料。')
  console.log('顾客选品  http://127.0.0.1:4188/lymea/demo/')
  console.log('商家收件箱  http://127.0.0.1:4188/lymea/admin/')
  console.log('本机密码文件  '+path.join(dataDir,'admin-password.txt'))
})
