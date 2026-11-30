;(function () {
  const Page = {
    name: 'kb-rulesPage',
    data() {
      return {
        list: window.KbMock.rules,
        focusCode: new URLSearchParams(window.location.search).get('code') || '',
      }
    },
    methods: {
      
    },
    template: `
      <div class="kb-rules-page">
        
        <a-card class="general-card" title="已核验条款" :bordered="false">
          <a-table row-key="code" :bordered="false" :data="list"
            :row-class="(record) => record.code === focusCode ? 'kb-row-focus' : ''"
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
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/rules',
    title: '结构化规则库',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
