;(function () {
  const mock = window.KbMock
  const domainName = (key) => (mock.domains.find((d) => d.key === key) || {}).name || key

  const Page = {
    name: 'KbSearchPage',
    data() {
      return {
        keyword: '',
        domain: '',
        channel: '',
        domains: mock.domains,
        channels: ['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07'],
        results: [],
        searched: false,
      }
    },
    methods: {
      domainName,
      search() {
        const kw = this.keyword.trim().toLowerCase()
        const docs = mock.docs
          .filter((d) => (!this.domain || d.domain === this.domain) && (!kw || d.name.toLowerCase().includes(kw) || d.objects.join('').includes(this.keyword)))
          .map((d) => ({
            id: d.id,
            kind: '文档',
            title: d.name,
            snippet: '版本 ' + d.version + ' · BASE_TM ' + d.baseTm + ' · 关联 ' + d.objects.join('、'),
            domain: d.domain,
          }))
        const rules = mock.rules
          .filter((r) => (!this.domain || r.domain === this.domain) && (!this.channel || r.channel === this.channel) && (!kw || r.summary.toLowerCase().includes(kw)))
          .map((r) => ({
            id: r.code,
            kind: '条款',
            title: r.summary,
            snippet: r.excerpt + ' · ' + r.channel,
            domain: r.domain,
          }))
        this.results = docs.concat(rules)
        this.searched = true
      },
      open(item) {
        window.location.href = item.kind === '条款' ? 'kb-rules.html' : 'kb-documents.html'
      },
    },
    mounted() {
      this.search()
    },
    template: `
      <div class="kb-search-page">
        <a-card class="general-card" :bordered="false">
          <div class="pro-search-panel">
            <a-form class="pro-search-form" :model="{}" layout="horizontal" auto-label-width>
              <a-row :gutter="16">
                <a-col :xs="24" :md="10">
                  <a-form-item label="关键词">
                    <a-input v-model="keyword" allow-clear placeholder="规程 / 工程 / 条款" @press-enter="search" />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="6">
                  <a-form-item label="知识分类">
                    <a-select v-model="domain" allow-clear placeholder="全部">
                      <a-option v-for="d in domains" :key="d.key" :value="d.key">{{ d.name }}</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="6">
                  <a-form-item label="调度通道">
                    <a-select v-model="channel" allow-clear placeholder="全部">
                      <a-option v-for="c in channels" :key="c" :value="c">{{ c }}</a-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="2" class="pro-search-actions">
                  <a-button type="primary" @click="search">检索</a-button>
                </a-col>
              </a-row>
            </a-form>
          </div>
        </a-card>

        <a-card class="general-card" :bordered="false" :title="searched ? ('检索结果 · ' + results.length) : '检索结果'">
          <a-empty v-if="!results.length" description="无匹配结果" />
          <a-list v-else :bordered="false">
            <a-list-item v-for="item in results" :key="item.id">
              <a-list-item-meta :title="item.title" :description="item.snippet">
                <template #avatar>
                  <a-tag size="small" :color="item.kind==='条款' ? 'purple' : 'arcoblue'">{{ item.kind }}</a-tag>
                </template>
              </a-list-item-meta>
              <template #actions>
                <a-button type="text" size="mini" @click="open(item)">打开</a-button>
              </template>
            </a-list-item>
          </a-list>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/search',
    title: '全域知识检索',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
