;(function () {
  window.SpatialRuntime.mount({
  "entity": "basin",
  "view": "hierarchy",
  "childEntity": "subBasin",
  "levels": ["basin", "subBasin", "riverZone"],
  "focusChild": true
})
})()
