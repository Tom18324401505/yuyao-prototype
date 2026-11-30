;(function () {
  const Page = {
    name: 'kb-experience-intakePage',
    data() {
      return {
        list: [
          { id: 'E1', event: '2021·烟花', summary: '北排提前开机对丈亭峰值影响的经验摘要', target: '历史场景' },
          { id: 'E2', event: '演练-2026春', summary: '潮位缺测导致计算失败的排障要点', target: '工程运维' },
        ]
      }
    },
    methods: {
      approve(record){ ArcoVue.Message.success(record.event + ' 已入库（原型）') },
        reject(record){ ArcoVue.Message.info(record.event + ' 已退回（原型）') }
    },
    template: `
      <div class="kb-experience-intake-page">
        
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
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/experience-intake',
    title: '复盘经验回流审核',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
