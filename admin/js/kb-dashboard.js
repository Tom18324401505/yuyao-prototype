;(function () {
  const mock = window.KbMock
  const domainName = (key) => (mock.domains.find((d) => d.key === key) || {}).name || key

  const Page = {
    name: 'KbDashboardPage',
    data() {
      const pendingRules = mock.rules.filter((r) => r.status === 'unverified').length
      const expiring = mock.docs.filter((d) => d.status === 'expiring').length
      return {
        todoType: '',
        metrics: [
          { key: 'docs', label: '知识文档', value: mock.docs.length, unit: '份', href: 'kb-documents.html' },
          { key: 'rules', label: '已核验条款', value: mock.rules.filter((r) => r.status === 'passed').length, unit: '条', href: 'kb-rules.html' },
          { key: 'graph', label: '图谱节点', value: mock.graphNodes.length, unit: '个', href: 'kb-graph-explore.html' },
          { key: 'todo', label: '待处理事项', value: mock.todos.length, unit: '项', href: '#todos' },
        ],
        alerts: [
          { label: '待核验条款', value: pendingRules, href: 'kb-clause-review.html' },
          { label: '临近超期文档', value: expiring, href: 'kb-version-governance.html' },
          { label: '经验回流', value: mock.todos.filter((t) => t.type === '回流').length, href: 'kb-experience-intake.html' },
        ],
        todos: mock.todos,
        recentDocs: mock.docs.slice().sort((a, b) => String(b.updated).localeCompare(String(a.updated))),
        hotQueries: ['姚江大闸开闸条件', '北排潮位窗口', '四明湖预泄约束', '菲特相似场次'],
      }
    },
    computed: {
      domainStats() {
        return mock.domains.map((d) => ({
          ...d,
          count: mock.docs.filter((doc) => doc.domain === d.key).length,
        }))
      },
      visibleTodos() {
        if (!this.todoType) return this.todos
        return this.todos.filter((item) => item.type === this.todoType)
      },
      todoTypes() {
        return ['核验', '回流', '超期']
      },
    },
    methods: {
      domainName,
      go(href) {
        if (!href) return
        if (href.charAt(0) === '#') {
          const el = document.getElementById(href.slice(1))
          if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
          return
        }
        window.location.href = href
      },
      ask(query) {
        window.location.href = 'kb-qa.html?q=' + encodeURIComponent(query)
      },
      openDoc(record) {
        window.location.href = 'kb-documents.html?id=' + encodeURIComponent(record.id) + '&domain=' + encodeURIComponent(record.domain)
      },
      openDomain(key) {
        window.location.href = 'kb-documents.html?domain=' + encodeURIComponent(key)
      },
      statusColor(status) {
        return status === 'active' ? 'green' : status === 'expiring' ? 'orange' : 'gray'
      },
      statusLabel(status) {
        return status === 'active' ? '现行' : status === 'expiring' ? '临近超期' : '归档'
      },
      todoColor(type) {
        if (type === '超期') return 'orange'
        if (type === '回流') return 'purple'
        return 'arcoblue'
      },
    },
    template: `
      <div class="kb-dashboard-page">
        <a-card class="general-card" :bordered="false">
          <div class="pro-toolbar kb-dash-toolbar">
            <div class="kb-dash-title">知识工作台</div>
            <a-space>
              <a-button type="primary" @click="go('kb-qa.html')">知识问答</a-button>
              <a-button @click="go('kb-search.html')">全域检索</a-button>
              <a-button @click="go('kb-ingest.html')">文档入库</a-button>
              <a-button @click="go('kb-clause-review.html')">条款核验</a-button>
            </a-space>
          </div>
          <div class="kb-metric-grid">
            <button
              v-for="m in metrics"
              :key="m.key"
              type="button"
              class="kb-metric kb-metric--btn"
              @click="go(m.href)"
            >
              <div class="kb-metric-label">{{ m.label }}</div>
              <div class="kb-metric-value">{{ m.value }}<span class="kb-metric-unit">{{ m.unit }}</span></div>
            </button>
          </div>
          <div class="kb-alert-row">
            <button v-for="item in alerts" :key="item.label" type="button" class="kb-alert" @click="go(item.href)">
              <span>{{ item.label }}</span>
              <strong>{{ item.value }}</strong>
            </button>
          </div>
        </a-card>

        <a-card class="general-card" :bordered="false" title="六大知识分类">
          <div class="kb-domain-row">
            <button
              v-for="d in domainStats"
              :key="d.key"
              type="button"
              class="kb-domain"
              @click="openDomain(d.key)"
            >
              <span>{{ d.name }}</span>
              <strong>{{ d.count }}</strong>
            </button>
          </div>
        </a-card>

        <a-row :gutter="16">
          <a-col :xs="24" :lg="10">
            <a-card id="todos" class="general-card" title="待办" :bordered="false">
              <a-space wrap class="kb-todo-filters">
                <a-button size="mini" :type="todoType==='' ? 'primary' : 'secondary'" @click="todoType=''">全部</a-button>
                <a-button
                  v-for="type in todoTypes"
                  :key="type"
                  size="mini"
                  :type="todoType===type ? 'primary' : 'secondary'"
                  @click="todoType=type"
                >{{ type }}</a-button>
              </a-space>
              <a-empty v-if="!visibleTodos.length" description="该类型暂无待办" />
              <a-list v-else :bordered="false">
                <a-list-item v-for="item in visibleTodos" :key="item.id" class="kb-todo-item" @click="go(item.href)">
                  <a-list-item-meta :title="item.title">
                    <template #description>
                      <a-tag size="small" :color="todoColor(item.type)">{{ item.type }}</a-tag>
                    </template>
                  </a-list-item-meta>
                  <template #actions>
                    <a-button type="text" size="mini" @click.stop="go(item.href)">处理</a-button>
                  </template>
                </a-list-item>
              </a-list>
            </a-card>
          </a-col>
          <a-col :xs="24" :lg="14">
            <a-card class="general-card" title="近期入库" :bordered="false">
              <a-table
                row-key="id"
                :pagination="false"
                :bordered="false"
                :data="recentDocs"
                :columns="[
                  { title: '文档', dataIndex: 'name', ellipsis: true, tooltip: true },
                  { title: '分类', slotName: 'domain', width: 100 },
                  { title: '版本', dataIndex: 'version', width: 80 },
                  { title: 'BASE_TM', dataIndex: 'baseTm', width: 120 },
                  { title: '状态', slotName: 'status', width: 110 },
                ]"
                @row-click="openDoc"
              >
                <template #domain="{ record }">{{ domainName(record.domain) }}</template>
                <template #status="{ record }">
                  <a-tag size="small" :color="statusColor(record.status)">{{ statusLabel(record.status) }}</a-tag>
                </template>
              </a-table>
            </a-card>
          </a-col>
        </a-row>

        <a-card class="general-card" title="热点问句" :bordered="false">
          <a-space wrap>
            <a-tag
              v-for="q in hotQueries"
              :key="q"
              checkable
              color="arcoblue"
              class="kb-hot-tag"
              @click="ask(q)"
            >{{ q }}</a-tag>
          </a-space>
        </a-card>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/dashboard',
    title: '知识工作台',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
