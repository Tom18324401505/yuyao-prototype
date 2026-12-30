;(function () {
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
      fileName: '',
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
    props: {
      initialDocId: { type: String, default: '' },
    },
    data() {
      return {
        keyword: '',
        list: loadDocs(),
        selectedId: '',
        sessionFiles: {},
        ruleVisible: false,
        ruleEditor: emptyRule(),
        ruleMode: 'create',
        editVisible: false,
        editForm: { id: '', name: '', version: '', fileName: '', file: null },
        pdfFrameError: false,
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
      selectedPdfUrl() {
        return this.selected ? this.sessionFiles[this.selected.id] || '' : ''
      },
      selectedHasPdf() {
        return !!(this.selected && (this.selectedPdfUrl || this.selected.fileName))
      },
      pdfState() {
        if (!this.selected) return 'empty'
        if (this.selectedPdfUrl) return this.pdfFrameError ? 'error' : 'ready'
        return this.selected.fileName ? 'error' : 'empty'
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
    watch: {
      initialDocId(val) {
        if (val && this.list.some((item) => item.id === val)) {
          this.selectedId = val
        }
      },
      selectedId() {
        this.pdfFrameError = false
      },
      selectedPdfUrl() {
        this.pdfFrameError = false
      },
    },
    mounted() {
      this._onResize = () => { this.isMobile = window.innerWidth <= 768 }
      window.addEventListener('resize', this._onResize)
      const wantedId = this.initialDocId || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('doc') : '')
      if (wantedId && this.list.some((item) => item.id === wantedId)) {
        this.selectedId = wantedId
      } else if (!this.selectedId && this.list.length) {
        this.selectedId = this.list[0].id
      }
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      Object.values(this.sessionFiles).forEach((url) => { if (url) URL.revokeObjectURL(url) })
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
      rememberFile(id, file) {
        const previous = this.sessionFiles[id]
        if (previous) URL.revokeObjectURL(previous)
        this.sessionFiles = { ...this.sessionFiles, [id]: URL.createObjectURL(file) }
      },
      onUploadClick() {
        this.$refs.uploadInput.click()
      },
      onUploadChange(event) {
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
          version: '',
          uploadTime: stamp,
          updateTime: stamp,
          rules: [],
        }
        this.list.unshift(doc)
        this.selectedId = doc.id
        this.rememberFile(doc.id, file)
        this.persist()
        ArcoVue.Message.success('规程已上传')
      },
      openEdit() {
        const doc = this.selected
        if (!doc) return
        this.editForm = { id: doc.id, name: doc.name, version: doc.version || 'v1.0', fileName: doc.fileName || '', file: null }
        this.editVisible = true
      },
      pickEditFile() {
        this.$refs.editInput.click()
      },
      onEditFileChange(event) {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file) return
        if (!/\.pdf$/i.test(file.name)) {
          ArcoVue.Message.warning('请上传 PDF 文件')
          return
        }
        this.editForm.file = file
        this.editForm.fileName = file.name
        if (!String(this.editForm.name || '').trim()) this.editForm.name = file.name.replace(/\.pdf$/i, '')
      },
      clearEditFile() {
        this.editForm.file = null
        this.editForm.fileName = this.selected?.fileName || ''
      },
      saveEdit() {
        const name = String(this.editForm.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请填写规程名称')
          return
        }
        const index = this.list.findIndex((item) => item.id === this.editForm.id)
        if (index < 0) return
        const doc = this.list[index]
        doc.name = name
        doc.version = String(this.editForm.version || '').trim()
        if (this.editForm.file) {
          doc.fileName = this.editForm.file.name
          this.rememberFile(doc.id, this.editForm.file)
        }
        doc.updateTime = nowString()
        this.editVisible = false
        this.persist()
        ArcoVue.Message.success('规程已更新')
      },
      onPdfError() {
        this.pdfFrameError = true
      },
      removeDoc(record) {
        ArcoVue.Modal.confirm({
          title: '删除规程',
          content: '确定删除「' + record.name + '」及其已摘录规则？',
          okText: '删除',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            if (this.sessionFiles[record.id]) {
              URL.revokeObjectURL(this.sessionFiles[record.id])
              const next = { ...this.sessionFiles }
              delete next[record.id]
              this.sessionFiles = next
            }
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
        <input ref="uploadInput" type="file" accept="application/pdf,.pdf" hidden @change="onUploadChange" />
        <input ref="editInput" type="file" accept="application/pdf,.pdf" hidden @change="onEditFileChange" />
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
                    <span>{{ item.fileName || '未上传 PDF' }}</span>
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
                        <span class="list-md-detail-id">{{ selected.fileName || '未上传 PDF' }}</span>
                        <a-tag v-if="selected.version" size="small" color="arcoblue">{{ selected.version }}</a-tag>
                        <a-tag v-if="!selectedHasPdf" size="small" color="orangered">缺 PDF</a-tag>
                        <a-tag v-else-if="!selectedPdfUrl" size="small" color="orange">需重新上传后预览</a-tag>
                      </div>
                    </div>
                    <a-space class="list-md-detail-actions" :size="8">
                      <a-button size="small" @click="openEdit">编辑</a-button>
                      <a-button status="danger" size="small" @click="removeDoc(selected)">删除</a-button>
                    </a-space>
                  </div>
                </div>
                <div class="list-md-detail-stack">
                  <section class="list-md-detail-section">
                    <div class="reg-pdf-viewer reg-pdf-viewer--inline">
                      <div v-if="pdfState === 'empty'" class="reg-pdf-state">
                        <a-empty description="尚未上传 PDF">
                          <a-button type="primary" @click="openEdit">去上传</a-button>
                        </a-empty>
                      </div>
                      <div v-else-if="pdfState === 'error'" class="reg-pdf-state">
                        <a-result status="warning" title="无法显示 PDF">
                          <template #subtitle>
                            {{ selected.fileName ? '当前会话没有可预览的文件内容，请重新上传后再查看。' : '该规程未上传 PDF。' }}
                          </template>
                          <template #extra>
                            <a-button type="primary" @click="openEdit">重新上传</a-button>
                          </template>
                        </a-result>
                      </div>
                      <div v-else class="reg-pdf-stage">
                        <iframe
                          class="reg-pdf-frame"
                          :src="selectedPdfUrl"
                          title="规程 PDF"
                          @error="onPdfError"
                        ></iframe>
                      </div>
                    </div>
                  </section>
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

        <a-modal
          :visible="editVisible"
          title="编辑规程"
          :width="isMobile ? '100%' : 520"
          unmount-on-close
          @cancel="editVisible = false"
        >
          <a-form :model="editForm" layout="vertical">
            <a-form-item label="规程名称" required>
              <a-input v-model="editForm.name" placeholder="请输入规程名称" allow-clear />
            </a-form-item>
            <a-form-item label="规程版本号">
              <a-input v-model="editForm.version" placeholder="如 v3.0" allow-clear />
            </a-form-item>
            <a-form-item label="PDF 文件">
              <div class="reg-edit-file">
                <div class="reg-edit-file-name">{{ editForm.fileName || '未上传 PDF' }}</div>
                <a-space>
                  <a-button @click="pickEditFile">{{ editForm.fileName ? '重新上传' : '上传 PDF' }}</a-button>
                  <a-button v-if="editForm.file" type="text" status="danger" @click="clearEditFile">撤销本次选择</a-button>
                </a-space>
              </div>
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="editVisible = false">取消</a-button>
            <a-button type="primary" @click="saveEdit">保存</a-button>
          </template>
        </a-modal>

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

  window.RegulationLibraryTab = RegulationLibraryPage
  if (!window.__SCHEMES_TAB_HOST__) {
    mountProPage({
      pageKey: 'engineering/regulations',
      title: '调度规程',
      breadcrumb: true,
      pageComponent: RegulationLibraryPage,
    })
  }
})()
