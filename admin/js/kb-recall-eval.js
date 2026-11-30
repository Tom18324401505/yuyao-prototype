;(function () {
  const Page = {
    name: 'kb-recall-evalPage',
    data() {
      return {
        question: '姚江大闸开闸条件', hits: []
      }
    },
    methods: {
      run() {
          this.hits = [
            { id: 1, slice: '姚江平原排涝调度规程 · 第3.2条', score: 0.86, path: 'DOC-001 / G03' },
            { id: 2, slice: '联合调度运用要点 · 预泄约束', score: 0.71, path: 'DOC-002 / R01' },
          ]
          ArcoVue.Message.success('评测完成（原型）')
        }
    },
    template: `
      <div class="kb-recall-eval-page">
        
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
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/recall-eval',
    title: '召回测试与评测',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
