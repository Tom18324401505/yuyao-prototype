;(function () {
  const mock = window.KbMock
  const domainName = (key) => (mock.domains.find((d) => d.key === key) || {}).name || key

  const Page = {
    name: 'KbDocumentsPage',
    data() {
      return {
        domains: mock.domains,
        selectedDomain: 'dispatch',
        keyword: '',
        status: '',
        list: mock.docs.slice(),
        selectedId: 'DOC-001',
        drawerVisible: false,
      }
    },
    computed: {
      filtered() {
        return this.list.filter((row) => {
          if (this.selectedDomain && row.domain !== this.selectedDomain) return false
          if (this.status && row.status !== this.status) return false
          const kw = this.keyword.trim().toLowerCase()
          if (!kw) return true
          return [row.name, row.id, row.owner].join(' ').toLowerCase().includes(kw)
        })
      },
      selected() {
        return this.list.find((d) => d.id === this.selectedId) || null
      },
      treeData() {
        return [
          {
            key: 'all',
            title: '六大知识分类',
            children: this.domains.map((d) => ({ key: d.key, title: d.name })),
          },
        ]
      },
    },
    methods: {
      domainName,
      onSelectTree(keys) {
        const key = keys[0]
        if (!key || key === 'all') return
        this.selectedDomain = key
      },
      goIngest() {
        window.location.href = 'kb-ingest.html'
      },
      openDetail(record) {
        this.selectedId = record.id
        this.drawerVisible = true
      },
      statusColor(status) {
        return status === 'active' ? 'green' : status === 'expiring' ? 'orange' : 'gray'
      },
      statusLabel(status) {
        return status === 'active' ? '现行' : status === 'expiring' ? '临近超期' : '归档'
      },
    },
    mounted() {
      const params = new URLSearchParams(window.location.search)
      const domain = params.get('domain')
      const id = params.get('id')
      if (domain && this.domains.some((d) => d.key === domain)) this.selectedDomain = domain
      if (id && this.list.some((d) => d.id === id)) {
        const doc = this.list.find((d) => d.id === id)
        this.selectedDomain = doc.domain
        this.selectedId = id
        this.drawerVisible = true
      }
    },
    template: `
      <div class="kb-documents-page">
        <a-card class="general-card" :bordered="false">
          <div class="kb-split">
            <div>
              <a-input-search v-model="keyword" allow-clear placeholder="搜索文档" style="margin-bottom:12px" />
              <a-tree
                :data="treeData"
                :default-expand-all="true"
                :selected-keys="[selectedDomain]"
                @select="onSelectTree"
              />
            </div>
            <div>
              <div class="pro-toolbar" style="margin-bottom:12px">
                <a-space>
                  <a-select
                    v-model="status"
                    allow-clear
                    placeholder="状态"
                    style="width:140px"
                    :options="[
                      { label: '现行', value: 'active' },
                      { label: '临近超期', value: 'expiring' },
                      { label: '归档', value: 'archived' },
                    ]"
                  />
                  <a-button type="primary" @click="goIngest">入库</a-button>
                </a-space>
              </div>
              <a-table
                row-key="id"
                :bordered="false"
                :pagination="{ pageSize: 8 }"
                :data="filtered"
                :columns="[
                  { title: '文档名称', dataIndex: 'name', ellipsis: true, tooltip: true },
                  { title: '分类', slotName: 'domain', width: 100 },
                  { title: '版本', dataIndex: 'version', width: 80 },
                  { title: 'BASE_TM', dataIndex: 'baseTm', width: 120 },
                  { title: '维护科室', dataIndex: 'owner', width: 120 },
                  { title: '状态', slotName: 'status', width: 100 },
                  { title: '操作', slotName: 'op', width: 90 },
                ]"
              >
                <template #domain="{ record }">{{ domainName(record.domain) }}</template>
                <template #status="{ record }">
                  <a-tag size="small" :color="statusColor(record.status)">{{ statusLabel(record.status) }}</a-tag>
                </template>
                <template #op="{ record }">
                  <a-button type="text" size="mini" @click="openDetail(record)"><template #icon><icon-eye /></template>详情</a-button>
                </template>
              </a-table>
            </div>
          </div>
        </a-card>

        <a-drawer
          :visible="drawerVisible"
          :width="480"
          unmount-on-close
          :title="selected ? selected.name : '文档详情'"
          @cancel="drawerVisible=false"
        >
          <template v-if="selected">
            <a-descriptions :column="1" size="large">
              <a-descriptions-item label="文档编号">{{ selected.id }}</a-descriptions-item>
              <a-descriptions-item label="知识分类">{{ domainName(selected.domain) }}</a-descriptions-item>
              <a-descriptions-item label="版本">{{ selected.version }}</a-descriptions-item>
              <a-descriptions-item label="基准时点">{{ selected.baseTm }}</a-descriptions-item>
              <a-descriptions-item label="维护科室">{{ selected.owner }}</a-descriptions-item>
              <a-descriptions-item label="关联对象">{{ (selected.objects || []).join('、') }}</a-descriptions-item>
            </a-descriptions>
            <a-divider />
            <div style="font-weight:600;margin-bottom:8px">切片预览</div>
            <a-typography-paragraph>
              【示意切片】本章约定相关工程在达到触发条件时应执行相应调度动作，并记录依据条款位置。正式召回仅使用已核验切片。
            </a-typography-paragraph>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'kb/documents',
    title: '知识文档库',
    breadcrumb: true,
    pageComponent: Page,
  })
})()
