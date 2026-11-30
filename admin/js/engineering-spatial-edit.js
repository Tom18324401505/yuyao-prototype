;(function () {
  const query = new URLSearchParams(window.location.search)
  const type = query.get('type') || 'reservoir'
  const id = query.get('id') || '1'
  window.location.replace(
    './engineering-detail.html?type=' + encodeURIComponent(type) +
    '&id=' + encodeURIComponent(id) +
    '&tab=spatial&editSpatial=1'
  )
})()
