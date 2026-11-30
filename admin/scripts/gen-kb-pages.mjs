import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const adminRoot = path.resolve(__dirname, '..')

const pages = [
  ['kb-dashboard', '知识工作台', 'kb/dashboard'],
  ['kb-search', '全域知识检索', 'kb/search'],
  ['kb-qa', '知识问答与溯源', 'kb/qa'],
  ['kb-recall-eval', '召回测试与评测', 'kb/recall-eval'],
  ['kb-documents', '知识文档库', 'kb/documents'],
  ['kb-rules', '结构化规则库', 'kb/rules'],
  ['kb-cases', '历史场景案例库', 'kb/cases'],
  ['kb-ingest', '文档采集与切片', 'kb/ingest'],
  ['kb-clause-review', '条款抽取与人工核验', 'kb/clause-review'],
  ['kb-experience-intake', '复盘经验回流审核', 'kb/experience-intake'],
  ['kb-version-governance', '版本演进与时效治理', 'kb/version-governance'],
  ['kb-graph-explore', '图谱可视化探索', 'kb/graph-explore'],
  ['kb-ontology', '本体模型与实体词典', 'kb/ontology'],
  ['kb-topology', '拓扑关系与边界维护', 'kb/topology'],
  ['kb-service-settings', '知识服务配置', 'kb/service-settings'],
]

function htmlTpl(title, base) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} - 水利知识平台</title>
  <link rel="shortcut icon" type="image/x-icon" href="assets/images/logo.svg" />
  <link rel="stylesheet" href="./assets/fonts/index.css" />
  <link rel="stylesheet" href="./vendor/arco/css/arco.css" />
  <link rel="stylesheet" href="./vendor/fontawesome/css/all.min.css?v=7.3.0" />
  <link rel="stylesheet" href="./vendor/fontawesome/css/sharp-light.css?v=7.3.0" />
  <link rel="stylesheet" href="./assets/common/css/fa-icons.css?v=1.2.18" />
  <link rel="stylesheet" href="./assets/common/css/arco-theme-pro.css?v=1.0.79" />
  <link rel="stylesheet" href="./assets/common/css/layout.css?v=1.2.91" />
  <link rel="stylesheet" href="./assets/common/css/pages-common.css?v=1.0.86" />
  <link rel="stylesheet" href="./css/${base}.css?v=1.0.0" />
</head>
<body>
  <div id="app"></div>
  <script src="./vendor/vue/vue.global.prod.js"></script>
  <script src="./vendor/arco/arco-vue.min.js"></script>
  <script src="./assets/common/js/fa-icons.js?v=1.2.45"></script>
  <script src="./assets/common/js/settings.js?v=1.2.18"></script>
  <script src="./assets/common/js/locale.js?v=1.2.82"></script>
  <script src="./assets/common/js/auth.js?v=1.2.12"></script>
  <script src="./assets/common/js/routes.js?v=1.2.33"></script>
  <script src="./assets/common/js/mock-data.js?v=1.2.10"></script>
  <script src="./assets/common/js/arco-theme.js?v=1.3.6"></script>
  <script src="./assets/common/js/shell.js?v=1.2.58"></script>
  <script src="./assets/common/js/boot.js?v=1.2.28"></script>
  <script src="./js/kb-shared-mock.js?v=1.0.0"></script>
  <script src="./js/${base}.js?v=1.0.0"></script>
</body>
</html>
`
}

function cssTpl(pageClass) {
  return `.${pageClass} {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.${pageClass} .kb-metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.${pageClass} .kb-metric {
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--color-fill-2);
}
.${pageClass} .kb-metric-label {
  color: var(--color-text-3);
  font-size: 12px;
}
.${pageClass} .kb-metric-value {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 600;
  color: var(--color-text-1);
}
.${pageClass} .kb-split {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 16px;
  min-height: 520px;
}
.${pageClass} .kb-chat {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 480px;
}
.${pageClass} .kb-chat-stream {
  flex: 1;
  overflow: auto;
  padding: 12px;
  background: var(--color-fill-1);
  border-radius: 8px;
}
.${pageClass} .kb-msg {
  margin-bottom: 12px;
  max-width: 88%;
}
.${pageClass} .kb-msg.is-user {
  margin-left: auto;
}
.${pageClass} .kb-msg-bubble {
  display: inline-block;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--color-bg-2);
  border: 1px solid var(--color-border-2);
  line-height: 1.6;
  white-space: pre-wrap;
}
.${pageClass} .kb-msg.is-user .kb-msg-bubble {
  background: rgb(var(--primary-1));
  border-color: rgb(var(--primary-3));
}
.${pageClass} .kb-cite {
  margin-top: 8px;
  font-size: 12px;
  color: var(--color-text-3);
}
.${pageClass} .kb-graph-canvas {
  position: relative;
  min-height: 520px;
  border-radius: 8px;
  background:
    radial-gradient(circle at 20% 30%, rgba(22, 93, 255, 0.08), transparent 40%),
    radial-gradient(circle at 70% 60%, rgba(14, 180, 166, 0.08), transparent 45%),
    var(--color-fill-1);
  border: 1px solid var(--color-border-2);
  overflow: hidden;
}
.${pageClass} .kb-node {
  position: absolute;
  min-width: 108px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--color-bg-2);
  border: 1px solid var(--color-border-2);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.04);
  cursor: pointer;
}
.${pageClass} .kb-node.is-active {
  border-color: rgb(var(--primary-6));
  box-shadow: 0 0 0 2px rgb(var(--primary-2));
}
.${pageClass} .kb-node-title {
  font-weight: 600;
  font-size: 13px;
}
.${pageClass} .kb-node-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--color-text-3);
}
@media (max-width: 1100px) {
  .${pageClass} .kb-metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .${pageClass} .kb-split {
    grid-template-columns: 1fr;
  }
}
`
}

for (const [base, title] of pages) {
  fs.writeFileSync(path.join(adminRoot, `${base}.html`), htmlTpl(title, base), 'utf8')
  fs.writeFileSync(path.join(adminRoot, 'css', `${base}.css`), cssTpl(`${base}-page`), 'utf8')
}

console.log(`wrote ${pages.length} html+css stubs`)
