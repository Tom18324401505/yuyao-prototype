;(function () {
  // 河区已并入流域页三级树管理，旧入口重定向到流域页，并保留面板参数。
  const params = new URLSearchParams(window.location.search)
  if (params.get('panel')) params.set('child', 'riverZone')
  const qs = params.toString()
  window.location.replace('./basin-archives.html' + (qs ? '?' + qs : ''))
})()
