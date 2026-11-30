import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const jsDir = path.resolve(__dirname, '../js')

const stubs = [
  {
    file: 'kb-recall-eval.js',
    pageKey: 'kb/recall-eval',
    title: '召回测试与评测',
    body: `
        <a-card class="general-card" title="召回测试" :bordered="false">
          <a-form layout="vertical">
            <a-form-item label="测试问题">
              <a-textarea v-model="question" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="输入测试问句" />
            </a-form-item>
            <a-button type="primary" @click="run">运行评测</a-button>
          </a-form>
          <a-divider />
          <a-table row-key="id" :bordered="false" :pagination="false" :data="hits"
            :columns="[
              { title: '命中切片', dataIndex: 'slice' },
              { title: '分值', dataIndex: 'score', width: 90 },
              { title: '路径', dataIndex: 'path' },
            ]" />
        </a-card>`,
    data: `question: '姚江大闸开闸条件', hits: []`,
    methods: `run() {
          this.hits = [
            { id: 1, slice: '姚江平原排涝调度规程 · 第3.2条', score: 0.86, path: 'DOC-001 / G03' },
            { id: 2, slice: '联合调度运用要点 · 预泄约束', score: 0.71, path: 'DOC-002 / R01' },
          ]
          ArcoVue.Message.success('评测完成（原型）')
        }`,
  },
  {
    file: 'kb-rules.js',
    pageKey: 'kb/rules',
    title: '结构化规则库',
    body: `
        <a-card class="general-card" title="已核验条款" :bordered="false">
          <a-table row-key="code" :bordered="false" :data="list"
            :columns="[
              { title: '编号', dataIndex: 'code', width: 110 },
              { title: '摘要', dataIndex: 'summary', ellipsis: true },
              { title: '对象', dataIndex: 'object', width: 120 },
              { title: '通道', dataIndex: 'channel', width: 80 },
              { title: '状态', slotName: 'status', width: 100 },
            ]">
            <template #status="{ record }">
              <a-tag size="small" :color="record.status==='passed'?'green':record.status==='unverified'?'gray':'orange'">
                {{ record.status==='passed'?'已通过':record.status==='unverified'?'未核验':'已修正' }}
              </a-tag>
            </template>
          </a-table>
        </a-card>`,
    data: `list: window.KbMock.rules`,
    methods: '',
  },
  {
    file: 'kb-cases.js',
    pageKey: 'kb/cases',
    title: '历史场景案例库',
    body: `
        <a-card class="general-card" title="历史场景" :bordered="false">
          <a-list :bordered="false">
            <a-list-item v-for="item in list" :key="item.id">
              <a-list-item-meta :title="item.name" :description="item.summary">
                <template #description>
                  <div>{{ item.summary }}</div>
                  <a-space style="margin-top:8px">
                    <a-tag v-for="t in item.tags" :key="t" size="small">{{ t }}</a-tag>
                  </a-space>
                  <div style="margin-top:8px;color:var(--color-text-3)">{{ item.result }}</div>
                </template>
              </a-list-item-meta>
            </a-list-item>
          </a-list>
        </a-card>`,
    data: `list: window.KbMock.cases`,
    methods: '',
  },
  {
    file: 'kb-experience-intake.js',
    pageKey: 'kb/experience-intake',
    title: '复盘经验回流审核',
    body: `
        <a-card class="general-card" title="回流待办" :bordered="false">
          <a-table row-key="id" :bordered="false" :data="list"
            :columns="[
              { title: '来源场次', dataIndex: 'event' },
              { title: '草稿摘要', dataIndex: 'summary', ellipsis: true },
              { title: '建议入库', dataIndex: 'target', width: 120 },
              { title: '操作', slotName: 'op', width: 160 },
            ]">
            <template #op="{ record }">
              <a-space>
                <a-button type="text" size="mini" @click="approve(record)">入库</a-button>
                <a-button type="text" size="mini" status="warning" @click="reject(record)">退回</a-button>
              </a-space>
            </template>
          </a-table>
        </a-card>`,
    data: `list: [
          { id: 'E1', event: '2021·烟花', summary: '北排提前开机对丈亭峰值影响的经验摘要', target: '历史场景' },
          { id: 'E2', event: '演练-2026春', summary: '潮位缺测导致计算失败的排障要点', target: '工程运维' },
        ]`,
    methods: `approve(record){ ArcoVue.Message.success(record.event + ' 已入库（原型）') },
        reject(record){ ArcoVue.Message.info(record.event + ' 已退回（原型）') }`,
  },
  {
    file: 'kb-version-governance.js',
    pageKey: 'kb/version-governance',
    title: '版本演进与时效治理',
    body: `
        <a-card class="general-card" title="超期与冲突巡检" :bordered="false">
          <a-table row-key="id" :bordered="false" :data="list"
            :columns="[
              { title: '类型', dataIndex: 'type', width: 100 },
              { title: '对象', dataIndex: 'name' },
              { title: '说明', dataIndex: 'desc', ellipsis: true },
              { title: '操作', slotName: 'op', width: 100 },
            ]">
            <template #op>
              <a-button type="text" size="mini" @click="ArcoVue.Message.success('已登记复核（原型）')">复核</a-button>
            </template>
          </a-table>
        </a-card>`,
    data: `list: [
          { id: 1, type: '超期', name: '高程基面与警戒潮位口径说明', desc: 'BASE_TM 2026-05-01，临近复核窗口' },
          { id: 2, type: '冲突', name: '陶家路闸下警戒潮位', desc: '两份文档数值口径不一致，待统一基面说明' },
        ]`,
    methods: '',
  },
  {
    file: 'kb-ontology.js',
    pageKey: 'kb/ontology',
    title: '本体模型与实体词典',
    body: `
        <a-card class="general-card" title="实体词典" :bordered="false">
          <a-table row-key="id" :bordered="false" :data="list"
            :columns="[
              { title: '标准编码', dataIndex: 'id', width: 100 },
              { title: '标准名称', dataIndex: 'name' },
              { title: '别名', dataIndex: 'alias' },
              { title: '类型', dataIndex: 'type', width: 100 },
            ]" />
        </a-card>`,
    data: `list: [
          { id: 'P02', name: '陶家路江出海口泵站', alias: '陶家路新泵闸；出海口泵站', type: '泵闸' },
          { id: 'G01', name: '瑶街弄调控枢纽', alias: '瑶街弄枢纽', type: '闸坝' },
          { id: 'T05', name: '陶家路闸下潮位站', alias: '陶家路闸下', type: '潮位站' },
        ]`,
    methods: '',
  },
  {
    file: 'kb-topology.js',
    pageKey: 'kb/topology',
    title: '拓扑关系与边界维护',
    body: `
        <a-card class="general-card" title="关系边与接入边界" :bordered="false">
          <a-table row-key="id" :bordered="false" :data="list"
            :columns="[
              { title: '边', dataIndex: 'edge' },
              { title: '通道', dataIndex: 'channel', width: 80 },
              { title: '接入边界', dataIndex: 'access', width: 140 },
              { title: '来源', dataIndex: 'src', width: 100 },
            ]" />
        </a-card>`,
    data: `list: [
          { id: 'E001', edge: 'G01 分洪至 西分通道', channel: 'C02', access: 'direct', src: 'S01/S07' },
          { id: 'E006', edge: 'P01 接力协同 P02', channel: 'C03', access: 'direct', src: 'S08/S09' },
          { id: 'E-EX', edge: '青山港整治闸站工情', channel: 'C03', access: 'excluded', src: '说明书红线' },
        ]`,
    methods: '',
  },
  {
    file: 'kb-service-settings.js',
    pageKey: 'kb/service-settings',
    title: '知识服务配置',
    body: `
        <a-card class="general-card" :bordered="false">
          <a-tabs default-active-key="strategy">
            <a-tab-pane key="strategy" title="检索策略与库权限">
              <a-form :model="form" layout="vertical" style="max-width:520px">
                <a-form-item label="相似度阈值">
                  <a-input-number v-model="form.threshold" :min="0" :max="1" :step="0.05" style="width:160px" />
                </a-form-item>
                <a-form-item label="强制附带依据">
                  <a-switch v-model="form.forceCite" />
                </a-form-item>
                <a-form-item label="无依据拒答话术">
                  <a-textarea v-model="form.refuseText" :auto-size="{ minRows: 2, maxRows: 4 }" />
                </a-form-item>
                <a-button type="primary" @click="save">保存</a-button>
              </a-form>
            </a-tab-pane>
            <a-tab-pane key="logs" title="调用留痕与质量统计">
              <a-row :gutter="16" style="margin-bottom:16px">
                <a-col :span="8"><div class="kb-metric"><div class="kb-metric-label">可追溯率</div><div class="kb-metric-value">96%</div></div></a-col>
                <a-col :span="8"><div class="kb-metric"><div class="kb-metric-label">已核验沉淀</div><div class="kb-metric-value">128</div></div></a-col>
                <a-col :span="8"><div class="kb-metric"><div class="kb-metric-label">零命中热词</div><div class="kb-metric-value">7</div></div></a-col>
              </a-row>
              <a-table row-key="id" :bordered="false" :data="logs"
                :columns="[
                  { title: '时间', dataIndex: 'time', width: 160 },
                  { title: '来源', dataIndex: 'source', width: 120 },
                  { title: '问句摘要', dataIndex: 'q', ellipsis: true },
                  { title: '结果', dataIndex: 'result', width: 100 },
                ]" />
            </a-tab-pane>
          </a-tabs>
        </a-card>`,
    data: `form: { threshold: 0.65, forceCite: true, refuseText: '当前知识库与图谱未命中足够依据，无法回答。' },
        logs: [
          { id: 1, time: '2026-11-18 09:12', source: '知识平台', q: '姚江大闸开闸条件', result: '有依据' },
          { id: 2, time: '2026-11-18 09:40', source: '大屏智能体', q: '北排潮位窗口', result: '有依据' },
          { id: 3, time: '2026-11-18 10:05', source: '知识平台', q: '某某未入库规程', result: '拒答' },
        ]`,
    methods: `save(){ ArcoVue.Message.success('策略已保存（原型）') }`,
  },
]

for (const stub of stubs) {
  const content = `;(function () {
  const Page = {
    name: '${stub.file.replace('.js', '')}Page',
    data() {
      return {
        ${stub.data}
      }
    },
    methods: {
      ${stub.methods}
    },
    template: \`
      <div class="${stub.file.replace('.js', '')}-page">
        ${stub.body}
      </div>
    \`,
  }

  mountProPage({
    pageKey: '${stub.pageKey}',
    title: '${stub.title}',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
`
  fs.writeFileSync(path.join(jsDir, stub.file), content, 'utf8')
}

console.log('wrote', stubs.length, 'js stubs')
