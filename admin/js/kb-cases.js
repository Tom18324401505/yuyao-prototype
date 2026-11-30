;(function () {
  const Page = {
    name: 'kb-casesPage',
    data() {
      return {
        list: window.KbMock.cases
      }
    },
    methods: {
      
    },
    template: `
      <div class="kb-cases-page">
        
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
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/cases',
    title: '历史场景案例库',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
