;(function () {
  const Page = {
    name: 'kb-service-settingsPage',
    data() {
      return {
        form: { threshold: 0.65, forceCite: true, refuseText: '当前知识库与图谱未命中足够依据，无法回答。' },
        logs: [
          { id: 1, time: '2026-11-18 09:12', source: '知识平台', q: '姚江大闸开闸条件', result: '有依据' },
          { id: 2, time: '2026-11-18 09:40', source: '大屏智能体', q: '北排潮位窗口', result: '有依据' },
          { id: 3, time: '2026-11-18 10:05', source: '知识平台', q: '某某未入库规程', result: '拒答' },
        ]
      }
    },
    methods: {
      save(){ ArcoVue.Message.success('策略已保存（原型）') }
    },
    template: `
      <div class="kb-service-settings-page">
        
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
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/service-settings',
    title: '知识服务配置',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
