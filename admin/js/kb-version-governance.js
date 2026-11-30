;(function () {
  const Page = {
    name: 'KbVersionGovernancePage',
    data() {
      return {
        list: [
          { id: 1, type: '超期', name: '高程基面与警戒潮位口径说明', desc: 'BASE_TM 2026-05-01，临近复核窗口' },
          { id: 2, type: '冲突', name: '陶家路闸下警戒潮位', desc: '两份文档数值口径不一致，待统一基面说明' },
        ],
      }
    },
    methods: {
      review() {
        ArcoVue.Message.success('已登记复核（原型）')
      },
    },
    template: `
      <div class="kb-version-governance-page">
        <a-card class="general-card" title="超期与冲突巡检" :bordered="false">
          <a-table
            row-key="id"
            :bordered="false"
            :data="list"
            :columns="[
              { title: '类型', dataIndex: 'type', width: 100 },
              { title: '对象', dataIndex: 'name' },
              { title: '说明', dataIndex: 'desc', ellipsis: true },
              { title: '操作', slotName: 'op', width: 100 },
            ]"
          >
            <template #op>
              <a-button type="text" size="mini" @click="review">复核</a-button>
            </template>
          </a-table>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/version-governance',
    title: '版本演进与时效治理',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
