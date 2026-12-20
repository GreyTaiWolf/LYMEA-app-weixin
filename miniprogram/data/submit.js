// 发给商家的数据包含选品明细、门店、配送资料和备注。金额、库存和清单号由服务端确定。
const config=require('./config')
const M=require('./store')
function settings() {
  if(wx.isPreview)return wx.localDemo || null
  if(config.apiBase==='http://127.0.0.1:4188/lymea') {
    try {
      if(wx.getDeviceInfo().platform==='devtools' && wx.getAccountInfoSync().miniProgram.envVersion==='develop') {
        return {apiBase:config.apiBase,merchant:'本机测试收件箱',privacyContact:'仅供测试，请勿填写真实资料',demo:true}
      }
    } catch(e) { /* 不在真机上使用开发机地址 */ }
    return null
  }
  if(!config.apiBase || !config.merchant || !config.privacyContact)return null
  return /^https:\/\/[a-z0-9.-]+\/lymea$/i.test(config.apiBase) ? config : null
}
function validate(d) {
  if(!d.customer.trim() || d.customer.trim().length>40)return '请填写门店名称'
  if(d.phone.length>40 || !/^\+?[\d ().-]+$/.test(d.phone.trim()) || !/^\d{7,15}$/.test(d.phone.replace(/\D/g,'')))return '请核对联系电话，建议带国家区号'
  if(d.address.trim().length<5 || d.address.length>200)return '请填完整的收货地址，包括邮编和城市'
  if(d.contact.length>40)return '收货人请控制在 40 字内'
  return ''
}
function prepare(receipt,delivery) {
  return {
    requestId:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2),
    revision:receipt.revision,rows:receipt.rows.map(v=>({key:v.key,n:v.n})),
    customer:delivery.customer.trim(),phone:delivery.phone.trim(),address:delivery.address.trim(),
    contact:delivery.contact.trim(),note:receipt.note,consent:true
  }
}
function send(data,done) {
  const cfg=settings()
  if(!cfg)return done({error:'尚未配置接收服务，请复制清单联系商家。'})
  const unknown=()=>done({retry:true,error:'还未收到回执。请重试原清单，避免重复发送。'})
  try {
    wx.request({
      url:cfg.apiBase+'/api/lists',method:'POST',timeout:15000,
      header:{'content-type':'application/json'},data,
      success(res) {
        const body=res.data || {}
        if((res.statusCode===200 || res.statusCode===201) &&
          typeof body.id==='string' && /^[A-F0-9]{12}$/.test(body.id) &&
          typeof body.createdAt==='string' && Number.isFinite(Date.parse(body.createdAt))) {
          return done({id:body.id,createdAt:body.createdAt})
        }
        if(res.statusCode===409 && body.code==='IDEMPOTENCY_CONFLICT')return done({uncertain:true})
        if(res.statusCode===429)return done({retry:true,error:'操作较频繁，请稍后重试原清单。'})
        if([400,409,413,422].includes(res.statusCode) && typeof body.error==='string') {
          return done({error:body.error})
        }
        unknown()
      },
      fail:unknown
    })
  } catch(e) {unknown()}
}
function canRetry(receipt,service) {
  const pending=receipt.pending
  if(!service || !pending || pending.apiBase!==service.apiBase || !pending.data)return false
  if(!Number.isFinite(pending.time) || Date.now()-pending.time>48*3600000 || pending.time>Date.now()+60000)return false
  const data=pending.data
  if(!['customer','address','phone','contact'].every(k=>typeof data[k]==='string') || validate(data))return false
  if(typeof data.requestId!=='string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(data.requestId) || data.consent!==true)return false
  if(typeof data.revision!=='string' || data.revision!==receipt.revision || typeof data.note!=='string' || data.note!==receipt.note)return false
  if(!Array.isArray(data.rows) || !data.rows.length || data.rows.length>500 || data.rows.length!==receipt.rows.length)return false
  if(!data.rows.every((row,i)=>{
    const saved=receipt.rows[i]
    return row && saved && typeof row.key==='string' && row.key===saved.key && saved.selected===true &&
      Number.isInteger(row.n) && row.n>0 && row.n<=999 && row.n===saved.n
  }))return false
  if(receipt.kinds!==data.rows.length || receipt.qty!==data.rows.reduce((total,row)=>total+row.n,0))return false
  // 变价后只能凭原编号向服务端查回执，不使用新价格重建旧清单。
  if(receipt.revision!==M.revision)return true
  const expected=M.summary(receipt.rows,receipt.note)
  return expected.kinds===receipt.kinds && expected.text===receipt.text
}
module.exports={settings,validate,prepare,send,canRetry}
