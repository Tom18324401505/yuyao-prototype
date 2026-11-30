;(function () {
  const STATUS = {
    unverified: { label: '未核验', color: 'gray' },
    passed: { label: '已通过', color: 'green' },
    revised: { label: '已修正', color: 'orange' },
    na: { label: '不适用', color: 'red' },
  }

  const Page = {
    name: 'KbClauseReviewPage',
    data() {
      return {
        list: JSON.parse(JSON.stringify(window.KbMock.rules)),
        selectedCode: 'R-NP-003',
        remark: '',
      }
    },
    computed: {
      selected() {
        return this.list.find((r) => r.code === this.selectedCode) || null
      },
      pendingCount() {
        return this.list.filter((r) => r.status === 'unverified').length
      },
    },
    methods: {
      meta(status) {
        return STATUS[status] || STATUS.unverified
      },
      setStatus(status) {
        if (!this.selected) return
        this.selected.status = status
        ArcoVue.Message.success('已标记为' + this.meta(status).label + '（原型）')
      },
    },
    template: `
      <div class="kb-clause-review-page">
        <a-card class="general-card" :bordered="false">
          <div class="pro-toolbar" style="margin-bottom:12px">
            <div>待核验 {{ pendingCount }} 条 · 仅“已通过”进入正式召回池</div>
          </div>
          <a-row :gutter="16">
            <a-col :xs="24" :lg="10">
              <a-table
                row-key="code"
                :bordered="false"
                :pagination="false"
                :data="list"
                :row-class="(r)=> r.code===selectedCode ? 'arco-table-tr-checked' : ''"
                :columns="[
                  { title: '编号', dataIndex: 'code', width: 110 },
                  { title: '摘要', dataIndex: 'summary', ellipsis: true },
                  { title: '状态', slotName: 'status', width: 90 },
                ]"
                @row-click="(r)=> selectedCode=r.code"
              >
                <template #status="{ record }">
                  <a-tag size="small" :color="meta(record.status).color">{{ meta(record.status).label }}</a-tag>
                </template>
              </a-table>
            </a-col>
            <a-col :xs="24" :lg="14">
              <template v-if="selected">
                <a-descriptions :column="2" size="large" bordered>
                  <a-descriptions-item label="条款编号">{{ selected.code }}</a-descriptions-item>
                  <a-descriptions-item label="通道">{{ selected.channel }}</a-descriptions-item>
                  <a-descriptions-item label="对象">{{ selected.object }}</a-descriptions-item>
                  <a-descriptions-item label="来源文档">{{ selected.source }}</a-descriptions-item>
                </a-descriptions>
                <a-divider />
                <div style="font-weight:600;margin-bottom:8px">原文摘录</div>
                <a-typography-paragraph>{{ selected.excerpt }}</a-typography-paragraph>
                <div style="font-weight:600;margin-bottom:8px">抽取结果</div>
                <a-typography-paragraph>{{ selected.summary }}</a-typography-paragraph>
                <a-textarea v-model="remark" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="核验备注（可选）" style="margin:12px 0" />
                <a-space>
                  <a-button type="primary" status="success" @click="setStatus('passed')">通过</a-button>
                  <a-button status="warning" @click="setStatus('revised')">修正后通过</a-button>
                  <a-button @click="setStatus('na')">不适用</a-button>
                </a-space>
              </template>
              <a-empty v-else description="请选择左侧条款" />
            </a-col>
          </a-row>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/clause-review',
    title: '条款抽取与人工核验',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
