/**
 * 批量生成空间关系 HTML / 入口 JS
 * 在项目根执行：node admin/scripts/gen-spatial-pages.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const adminRoot = path.resolve(__dirname, '..')

const pages = [
  { file: 'township-archives', entity: 'township', view: 'list', readonly: true },
  { file: 'township-archives-detail', entity: 'township', view: 'detail', readonly: true },

  { file: 'basin-archives', entity: 'basin', view: 'hierarchy', childEntity: 'subBasin' },
  { file: 'basin-archives-detail', entity: 'basin', view: 'detail' },
  { file: 'basin-archives-create', entity: 'basin', view: 'form', mode: 'create' },
  { file: 'basin-archives-edit', entity: 'basin', view: 'form', mode: 'edit' },

  { file: 'sub-basin-archives', entity: 'basin', view: 'hierarchy', childEntity: 'subBasin', focusChild: true },
  { file: 'sub-basin-archives-detail', entity: 'subBasin', view: 'detail' },
  { file: 'sub-basin-archives-create', entity: 'subBasin', view: 'form', mode: 'create' },
  { file: 'sub-basin-archives-edit', entity: 'subBasin', view: 'form', mode: 'edit' },

  { file: 'river-archives', entity: 'river', view: 'hierarchy', childEntity: 'reach' },
  { file: 'river-archives-detail', entity: 'river', view: 'detail' },
  { file: 'river-archives-create', entity: 'river', view: 'form', mode: 'create' },
  { file: 'river-archives-edit', entity: 'river', view: 'form', mode: 'edit' },

  { file: 'river-reach-archives', entity: 'river', view: 'hierarchy', childEntity: 'reach', focusChild: true },
  { file: 'river-reach-archives-detail', entity: 'reach', view: 'detail' },
  { file: 'river-reach-archives-create', entity: 'reach', view: 'form', mode: 'create' },
  { file: 'river-reach-archives-edit', entity: 'reach', view: 'form', mode: 'edit' },

  { file: 'control-section-archives', entity: 'section', view: 'list' },
  { file: 'control-section-archives-detail', entity: 'section', view: 'detail' },
  { file: 'control-section-archives-create', entity: 'section', view: 'form', mode: 'create' },
  { file: 'control-section-archives-edit', entity: 'section', view: 'form', mode: 'edit' },

  { file: 'river-zone-archives', entity: 'riverZone', view: 'hierarchy', childEntity: 'reach', associateChild: true },
  { file: 'river-zone-archives-detail', entity: 'riverZone', view: 'detail' },
  { file: 'river-zone-archives-create', entity: 'riverZone', view: 'form', mode: 'create' },
  { file: 'river-zone-archives-edit', entity: 'riverZone', view: 'form', mode: 'edit' },

  { file: 'spatial-zones', entity: 'spatialZone', view: 'list' },
  { file: 'spatial-zones-detail', entity: 'spatialZone', view: 'detail' },
  { file: 'spatial-zones-create', entity: 'spatialZone', view: 'form', mode: 'create' },
  { file: 'spatial-zones-edit', entity: 'spatialZone', view: 'form', mode: 'edit' },
]

function htmlShell(file) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>空间关系 - Vibe Design Pro</title>
  <link rel="shortcut icon" type="image/x-icon" href="assets/images/logo.svg" />
  <link rel="stylesheet" href="./assets/fonts/index.css" />
  <link rel="stylesheet" href="./vendor/arco/css/arco.css" />
  <link rel="stylesheet" href="./vendor/fontawesome/css/all.min.css?v=7.3.0" />
  <link rel="stylesheet" href="./vendor/fontawesome/css/sharp-light.css?v=7.3.0" />
  <link rel="stylesheet" href="./assets/common/css/fa-icons.css?v=1.2.18" />
  <link rel="stylesheet" href="./assets/common/css/arco-theme-pro.css?v=1.0.79" />
  <link rel="stylesheet" href="./assets/common/css/layout.css?v=1.2.91" />
  <link rel="stylesheet" href="./assets/common/css/pages-common.css?v=1.0.86" />
  <link rel="stylesheet" href="./css/spatial-pages.css?v=1.0.0" />
</head>
<body>
  <div id="app"></div>
  <script src="./vendor/vue/vue.global.prod.js"></script>
  <script src="./vendor/arco/arco-vue.min.js"></script>
  <script src="./assets/common/js/fa-icons.js?v=1.2.45"></script>
  <script src="./assets/common/js/settings.js?v=1.2.18"></script>
  <script src="./assets/common/js/locale.js?v=1.2.82"></script>
  <script src="./assets/common/js/auth.js?v=1.2.10"></script>
  <script src="./assets/common/js/routes.js?v=1.2.33"></script>
  <script src="./assets/common/js/mock-data.js?v=1.2.10"></script>
  <script src="./assets/common/js/arco-theme.js?v=1.3.6"></script>
  <script src="./assets/common/js/shell.js?v=1.2.57"></script>
  <script src="./assets/common/js/boot.js?v=1.2.28"></script>
  <script src="./js/spatial-shared.js?v=1.0.0"></script>
  <script src="./js/spatial-runtime.js?v=1.0.0"></script>
  <script src="./js/${file}.js?v=1.0.0"></script>
</body>
</html>
`
}

function entryJs(cfg) {
  const payload = {
    entity: cfg.entity,
    view: cfg.view,
  }
  if (cfg.mode) payload.mode = cfg.mode
  if (cfg.childEntity) payload.childEntity = cfg.childEntity
  if (cfg.associateChild) payload.associateChild = true
  if (cfg.focusChild) payload.focusChild = true
  if (cfg.readonly) payload.readonly = true
  return `;(function () {
  window.SpatialRuntime.mount(${JSON.stringify(payload, null, 2)})
})()
`
}

for (const page of pages) {
  fs.writeFileSync(path.join(adminRoot, page.file + '.html'), htmlShell(page.file), 'utf8')
  fs.writeFileSync(path.join(adminRoot, 'js', page.file + '.js'), entryJs(page), 'utf8')
  console.log('generated', page.file)
}

console.log('done', pages.length, 'pages')
