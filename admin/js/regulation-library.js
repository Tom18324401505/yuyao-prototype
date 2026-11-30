(function () {
  const STORAGE_KEY = 'yy.regulation-docs.v1'

  function nowString() {
    const date = new Date()
    const pad = (value) => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  }

  function emptyRule() {
    return { id: 'rule-' + Date.now(), summary: '', excerpt: '', note: '' }
  }

  const SEED = [
    {
      id: 'REG-2026-001',
      name: '姚江平原排涝调度规程（2026 版）',
      fileName: '姚江平原排涝调度规程（2026 版）.pdf',
      version: 'v3.0',
      uploadTime: '2026-10-20 09:12',
      updateTime: '2026-10-28 14:20',
      rules: [
        { id: 'R001', summary: '预报水位达到 3.5m 时开启 2 号泵站', excerpt: '第 3 章第 2 条：当姚江预报水位达到 3.5m 时，应开启 2 号泵站，并保持单站满负荷运行。', note: '预报水位 ≥ 3.5m，开启 2 号泵站。' },
        { id: 'R002', summary: '预报水位达到 3.8m 时开启 3 号泵站', excerpt: '第 3 章第 3 条：当姚江预报水位达到 3.8m 时，应开启 3 号泵站，与前机联动运行。', note: '预报水位 ≥ 3.8m，开启 3 号泵站。' },
        { id: 'R003', summary: '预报水位超过 4.2m 时东排闸泄流', excerpt: '第 4 章第 1 条：当预报水位超过 4.2m 时，东排闸按锁定孔位开启泄流。', note: '预报水位 > 4.2m，东排闸开启泄流。' },
      ],
    },
    {
      id: 'REG-2026-002',
      name: '余姚东排工程汛期运行规程',
      fileName: '余姚东排工程汛期运行规程.pdf',
      version: 'v2.0',
      uploadTime: '2026-09-15 11:03',
      updateTime: '2026-09-15 11:03',
      rules: [
        { id: 'R101', summary: '警戒水位 4.0m 时关注东排工程', excerpt: '第 2 章第 1 条：姚江水位达到警戒水位 4.0m 时，启动防汛应急响应。', note: '水位 ≥ 4.0m，按规程关注东排工程。' },
      ],
    },
    {
      id: 'REG-2026-003',
      name: '泵站联合调度控制细则',
      fileName: '泵站联合调度控制细则.pdf',
      version: 'v1.0',
      uploadTime: '2026-11-02 17:45',
      updateTime: '2026-11-02 17:45',
      rules: [],
    },
  ]

  function loadDocs() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      if (Array.isArray(saved)) return saved
    } catch (error) {
      /* 使用内置规程 */
    }
    return JSON.parse(JSON.stringify(SEED))
  }

  const RegulationLibraryPage = {
    name: 'RegulationLibraryPage',
    data() {
      return {
        keyword: '',
        loading: false,
        list: loadDocs(),
        selectedId: '',
        previewUrl: '',
        ruleVisible: false,
        ruleEditor: emptyRule(),
        ruleMode: 'create',
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      filteredList() {
        const keyword = String(this.keyword || '').trim().toLowerCase()
        if (!keyword) return this.list
        return this.list.filter((item) => String(item.name || '').toLowerCase().includes(keyword) || String(item.fileName || '').toLowerCase().includes(keyword))
      },
      selected() {
        return this.list.find((item) => item.id === this.selectedId) || null
      },
      ruleColumns() {
        return [
          { title: '规则摘要', dataIndex: 'summary', ellipsis: true, tooltip: true },
          { title: '原文摘录', dataIndex: 'excerpt', ellipsis: true, tooltip: true },
          { title: '人工摘录', dataIndex: 'note', ellipsis: true, tooltip: true },
          { title: '操作', slotName: 'ops', width: 140 },
        ]
      },
    },
    mounted() {
      this._onResize = () => { this.isMobile = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
      if (!this.selectedId && this.list.length) this.selectedId = this.list[0].id
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
    },
    methods: {
      persist() {
        const rows = this.list.map((item) => {
          const next = JSON.parse(JSON.stringify(item))
          delete next.fileUrl
          return next
        })
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)) } catch (error) { /* 保留当前页 */ }
      },
      onSelect(record) {
        this.selectedId = record.id
      },
      onUploadClick() {
        this.$refs.fileInput.click()
      },
      onFileChange(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        if (!/\.pdf$/i.test(file.name)) {
          ArcoVue.Message.warning('请上传 PDF 文件')
          return
        }
        const stamp = nowString()
        const doc = {
          id: 'REG-' + Date.now(),
          name: file.name.replace(/\.pdf$/i, ''),
          fileName: file.name,
          fileUrl: URL.createObjectURL(file),
          version: '',
          uploadTime: stamp,
          updateTime: stamp,
          rules: [],
        }
        this.list.unshift(doc)
        this.selectedId = doc.id
        this.previewUrl = doc.fileUrl
        this.persist()
        ArcoVue.Message.success('规程已上传')
      },
      openPreview() {
        const doc = this.selected
        if (!doc) return
        if (doc.fileUrl) {
          this.previewUrl = doc.fileUrl
          return
        }
        ArcoVue.Message.info('该规程仅登记了文件名，重新上传 PDF 后可在本页查看')
      },
      removeDoc(record) {
        ArcoVue.Modal.confirm({
          title: '删除规程',
          content: '确定删除「' + record.name + '」及其已摘录规则？',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.list = this.list.filter((item) => item.id !== record.id)
            if (this.selectedId === record.id) this.selectedId = this.list[0] ? this.list[0].id : ''
            this.persist()
            ArcoVue.Message.success('已删除')
          },
        })
      },
      openRule(record) {
        this.ruleMode = record ? 'edit' : 'create'
        this.ruleEditor = record ? JSON.parse(JSON.stringify(record)) : emptyRule()
        this.ruleVisible = true
      },
      saveRule() {
        if (!this.selected) return
        if (!String(this.ruleEditor.summary || '').trim()) {
          ArcoVue.Message.warning('请填写规则摘要')
          return
        }
        const rules = this.selected.rules
        const next = JSON.parse(JSON.stringify(this.ruleEditor))
        const index = rules.findIndex((item) => item.id === next.id)
        if (index >= 0) rules.splice(index, 1, next)
        else rules.push(next)
        this.selected.updateTime = nowString()
        this.ruleVisible = false
        this.persist()
        ArcoVue.Message.success('规则已保存')
      },
      removeRule(record) {
        if (!this.selected) return
        this.selected.rules = this.selected.rules.filter((item) => item.id !== record.id)
        this.selected.updateTime = nowString()
        this.persist()
      },
    },
    template: `
      <div class="list-master-detail-page">
        <input ref="fileInput" type="file" accept="application/pdf,.pdf" hidden @change="onFileChange" />
        <div class="list-md-layout">
          <div class="list-md-master">
            <a-card class="general-card pro-page-card" :bordered="false">
              <div class="list-md-master-header">
                <div class="list-md-master-title-row">
                  <span class="list-md-master-title">规程文件</span>
                  <span class="list-md-master-count">{{ filteredList.length }} 份</span>
                </div>
                <a-button type="primary" long @click="onUploadClick">
                  <template #icon><icon-upload /></template>上传 PDF
                </a-button>
                <a-input-search v-model="keyword" allow-clear placeholder="搜索规程名称" />
              </div>
              <div class="list-md-list">
                <div
                  v-for="item in filteredList"
                  :key="item.id"
                  class="list-md-item"
                  :class="{ 'is-active': item.id === selectedId }"
                  @click="onSelect(item)"
                >
                  <div class="list-md-item-top">
                    <div class="list-md-item-title">{{ item.name }}</div>
                    <a-tag size="small">{{ (item.rules || []).length }} 条</a-tag>
                  </div>
                  <div class="list-md-item-meta">
                    <span>{{ item.fileName }}</span>
                    <span>{{ item.updateTime }}</span>
                  </div>
                </div>
                <a-empty v-if="!filteredList.length" description="暂无规程文件" />
              </div>
            </a-card>
          </div>
          <div class="list-md-detail">
            <a-card class="general-card" :bordered="false">
              <div v-if="!selected" class="list-md-detail-empty">
                <a-empty description="请选择左侧规程文件" />
              </div>
              <div v-else class="list-md-detail-body">
                <div class="list-md-detail-header">
                  <div class="list-md-detail-header-main">
                    <div class="list-md-detail-heading">
                      <h3 class="list-md-detail-title">{{ selected.name }}</h3>
                      <div class="list-md-detail-tags">
                        <span class="list-md-detail-id">{{ selected.fileName }}</span>
                        <a-tag v-if="selected.version" size="small" color="arcoblue">{{ selected.version }}</a-tag>
                      </div>
                    </div>
                  </div>
                  <a-space>
                    <a-button @click="openPreview">查看 PDF</a-button>
                    <a-button status="danger" @click="removeDoc(selected)">删除</a-button>
                  </a-space>
                </div>
                <div class="list-md-detail-stack">
                  <iframe v-if="previewUrl && selected.fileUrl === previewUrl" class="reg-pdf-frame" :src="previewUrl" title="规程 PDF"></iframe>
                  <section class="list-md-detail-section">
                    <div class="list-md-detail-section-head">
                      <h4 class="list-md-detail-section-title">重要规则</h4>
                      <a-button type="primary" size="small" @click="openRule()"><template #icon><icon-plus /></template>摘录规则</a-button>
                    </div>
                    <a-table
                      v-if="selected.rules.length"
                      row-key="id"
                      :columns="ruleColumns"
                      :data="selected.rules"
                      :pagination="false"
                      :bordered="false"
                    >
                      <template #ops="{ record }">
                        <a-space :size="4">
                          <a-button type="text" size="small" @click="openRule(record)">编辑</a-button>
                          <a-button type="text" size="small" status="danger" @click="removeRule(record)">删除</a-button>
                        </a-space>
                      </template>
                    </a-table>
                    <a-empty v-else description="尚未摘录规则" />
                  </section>
                </div>
              </div>
            </a-card>
          </div>
        </div>
        <a-drawer :visible="ruleVisible" :width="isMobile ? '100%' : 520" :title="ruleMode === 'create' ? '摘录规则' : '编辑规则'" unmount-on-close @cancel="ruleVisible = false">
          <a-form :model="ruleEditor" layout="vertical">
            <a-form-item label="规则摘要" required>
              <a-input v-model="ruleEditor.summary" placeholder="用一句话写出这条规则" allow-clear />
            </a-form-item>
            <a-form-item label="原文摘录">
              <a-textarea v-model="ruleEditor.excerpt" placeholder="从 PDF 中抄录对应条款" :auto-size="{ minRows: 3, maxRows: 6 }" />
            </a-form-item>
            <a-form-item label="人工摘录">
              <a-textarea v-model="ruleEditor.note" placeholder="整理后的条件与动作" :auto-size="{ minRows: 3, maxRows: 6 }" />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="ruleVisible = false">取消</a-button>
            <a-button type="primary" @click="saveRule">保存</a-button>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'engineering/regulations',
    title: '调度规程',
    breadcrumb: true,
    pageComponent: RegulationLibraryPage,
  })
})()
