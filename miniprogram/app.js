App({
  onLaunch() {
    if(!wx.getUpdateManager)return
    const updates=wx.getUpdateManager()
    updates.onUpdateReady(()=>{
      const current=getCurrentPages().slice(-1)[0]
      const data=current && current.data
      // 填写数量、备注或发送清单时不打断顾客。
      if(data && (data.panel || data.sending || data.remark || data.storageIssue))return
      wx.showModal({
        title:'有新版本可用',content:'重新打开以获取最新商品目录。更新后请核对购物车中的价格和规格。',
        confirmText:'立即更新',cancelText:'稍后',
        success:r=>{if(r.confirm)updates.applyUpdate()}
      })
    })
  }
})
