'use strict'
const {spawnSync}=require('node:child_process')
process.chdir(require('node:path').resolve(__dirname,'..'))
function run(bin,args) {
  const r=spawnSync(bin,args,{stdio:'inherit',env:{...process.env,PYTHONUTF8:'1'}})
  if(r.error)throw r.error
  if(r.status!==0)process.exit(r.status || 1)
}
const args=['preview/build.py','选品体验.html']
if(process.platform==='win32' && spawnSync('py',['-3','--version']).status===0)run('py',['-3',...args])
else run('python3',args)
run(process.execPath,['editor/build.js','选品体验.html'])
