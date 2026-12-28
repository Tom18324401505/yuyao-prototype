;(function () {
  const D = window.FieldWorkData
  const cfg = window.FieldWorkPage || { pageKey: 'field/briefing', title: '水雨情简报' }

  const STATUS = {
    generated: { label: '已生成', color: 'green' },
    running: { label: '生成中', color: 'arcoblue' },
  }

  /** 2026-10-27 15:00 → 2026年10月27日15时 */
  function nameTime(text) {
    if (!text) return ''
    const date = new Date(String(text).replace(/-/g, '/'))
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日' + date.getHours() + '时'
  }

  // 原型示意数据：简报台账与生成信息用于演示，不代表真实简报成果
  const SEED = [
    {
      id: 'br-yh-2',
      typhoonId: 'ty-5',
      typhoon: '烟花',
      title: '烟花台风简报',
      startTime: '2026-08-10 08:00',
      endTime: '2026-08-12 18:00',
      generateTime: '2026-08-12 18:00',
      creator: '王一锋',
      createdAt: '2026-08-12 18:15',
      status: 'generated',
      match: 12,
      total: 12,
      metrics: { areal: 128.4, maxStation: '四明山雨量站', maxValue: 186.2, overWarn: 3, overLimit: 2 },
      trend: '台风「烟花」强降水趋于减弱，预计未来 24 小时全市面雨量 15～30 mm，请继续关注姚江干流退水情况。',
      works: [
        { time: '2026-08-11 18:00', text: '四明湖水库按 80 m³/s 错峰控泄', tone: 'primary' },
        { time: '2026-08-12 12:00', text: '姚江大闸候潮抢排，沿江泵站持续强排', tone: 'success' },
      ],
    },
    {
      id: 'br-yh-1',
      typhoonId: 'ty-5',
      typhoon: '烟花',
      title: '烟花台风简报',
      startTime: '2026-08-10 08:00',
      endTime: '2026-08-11 08:00',
      generateTime: '2026-08-11 08:00',
      creator: '周扬扬',
      createdAt: '2026-08-11 08:20',
      status: 'generated',
      match: 11,
      total: 12,
      metrics: { areal: 74.6, maxStation: '鹿亭雨量站', maxValue: 112.5, overWarn: 2, overLimit: 1 },
      trend: '预计未来 24 小时仍有集中强降雨，山区需防范小流域山洪及水库入库流量快速上涨。',
      works: [
        { time: '2026-08-10 16:00', text: '市防指召开台风防御会商，启动防台风应急响应', tone: 'warning' },
      ],
    },
    {
      id: 'br-1',
      typhoonId: 'ty-1',
      typhoon: '30号蔷薇',
      title: '蔷薇台风简报',
      startTime: '2026-10-23 08:00',
      endTime: '2026-10-27 15:00',
      generateTime: '2026-10-27 15:00',
      creator: '王一锋',
      createdAt: '2026-10-27 15:40',
      status: 'generated',
      match: 11,
      total: 12,
      metrics: { areal: 36.2, maxStation: '鹿亭雨量站', maxValue: 65.8, overWarn: 1, overLimit: 1 },
      trend: '预计未来 24 小时全市面雨量 10～25 mm，姚江干流水位缓涨，请沿江圩区继续做好排涝准备。',
      works: [
        { time: '2026-10-27 10:00', text: '市防指组织台风后续会商，部署退水期巡查', tone: 'primary' },
        { time: '2026-10-27 14:00', text: '完成水库、闸泵工程巡查，未发现异常', tone: 'success' },
      ],
    },
    {
      id: 'br-2',
      typhoonId: 'ty-1',
      typhoon: '30号蔷薇',
      title: '蔷薇台风简报',
      startTime: '2026-10-23 08:00',
      endTime: '2026-10-24 10:00',
      generateTime: '2026-10-24 10:00',
      creator: '周扬扬',
      createdAt: '2026-10-24 10:21',
      status: 'generated',
      match: 11,
      total: 12,
      metrics: { areal: 28.5, maxStation: '四明湖水库坝前站', maxValue: 52.4, overWarn: 1, overLimit: 0 },
      trend: '预计未来 24 小时全市面雨量 15～30 mm，姚江上游控制断面可能超警，请加强堤防巡查。',
      works: [
        { time: '2026-10-23 16:00', text: '市防指启动防台风Ⅳ级应急响应', tone: 'warning' },
        { time: '2026-10-24 08:00', text: '四明湖水库按 60 m³/s 预泄', tone: 'primary' },
      ],
    },
    {
      id: 'br-3',
      typhoonId: 'ty-1',
      typhoon: '30号蔷薇',
      title: '蔷薇台风简报',
      startTime: '2026-10-23 08:00',
      endTime: '2026-10-23 17:00',
      generateTime: '2026-10-23 17:00',
      creator: '周扬扬',
      createdAt: '2026-10-23 17:21',
      status: 'generated',
      match: 11,
      total: 12,
      metrics: { areal: 18.6, maxStation: '牟山湖雨量站', maxValue: 38.2, overWarn: 0, overLimit: 0 },
      trend: '预计未来 24 小时全市面雨量 5～15 mm，河道水位总体平稳，山区需关注短时强降雨。',
      works: [
        { time: '2026-10-23 10:00', text: '市防指组织防台会商，部署台风防御工作', tone: 'primary' },
      ],
    },
  ]

  const STORAGE_KEY = 'yy.field.briefings.v1'
  const clone = (value) => JSON.parse(JSON.stringify(value))

  function shiftYanhuaText(val) {
    if (typeof val === 'string') {
      return val
        .replace(/2026-12-01/g, '2026-08-10')
        .replace(/2026-12-02/g, '2026-08-11')
        .replace(/2026-12-03/g, '2026-08-12')
        .replace(/2026-12-04/g, '2026-08-13')
        .replace(/2026-12-05/g, '2026-08-14')
    }
    if (Array.isArray(val)) return val.map(shiftYanhuaText)
    if (val && typeof val === 'object') {
      const out = {}
      Object.keys(val).forEach((k) => { out[k] = shiftYanhuaText(val[k]) })
      return out
    }
    return val
  }

  function loadList() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null')
      if (Array.isArray(saved)) {
        const migKey = STORAGE_KEY + '.yanhuaAugAligned'
        let migrated = false
        try { migrated = window.localStorage.getItem(migKey) === '1' } catch (_) { /* ignore */ }
        if (!migrated) {
          const next = saved.map((b) => (b && b.typhoonId === 'ty-5' ? shiftYanhuaText(b) : b))
          saveList(next)
          try { window.localStorage.setItem(migKey, '1') } catch (_) { /* ignore */ }
          return next
        }
        return saved
      }
    } catch (_) { /* ignore */ }
    return clone(SEED)
  }

  function saveList(list) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []))
    } catch (_) { /* ignore */ }
  }

  const BriefingPage = {
    name: 'BriefingPage',
    mixins: [D.narrowMixin],
    data() {
      const typhoons = window.FieldTyphoonStore ? window.FieldTyphoonStore.read() : []
      const initTyphoonId = window.FieldTyphoonStore && window.FieldTyphoonStore.resolvePageEventId
        ? window.FieldTyphoonStore.resolvePageEventId({ allowAll: true })
        : ''
      return {
        statusMap: STATUS,
        list: loadList(),
        typhoons,
        form: { typhoonId: initTyphoonId, keyword: '' },
        query: { typhoonId: initTyphoonId, keyword: '' },
        page: 1,
        pageSize: 10,
        modalVisible: false,
        modalMode: 'create',
        editingId: '',
        editor: this.emptyEditor(),
        previewVisible: false,
        previewId: '',
      }
    },
    computed: {
      filtered() {
        const keyword = String(this.query.keyword || '').trim().toLowerCase()
        return this.list.filter((row) => {
          if (this.query.typhoonId && row.typhoonId !== this.query.typhoonId) return false
          if (keyword && !this.formatName(row.title, row.generateTime).toLowerCase().includes(keyword)) return false
          return true
        })
      },
      typhoonOptions() {
        return this.typhoons.map((item) => ({ label: (window.FieldTyphoonStore && FieldTyphoonStore.eventDisplayLabel ? FieldTyphoonStore.eventDisplayLabel(item) : item.name), value: item.id }))
      },
      pagedRows() {
        const start = (this.page - 1) * this.pageSize
        return this.filtered.slice(start, start + this.pageSize)
      },
      rangeText() {
        if (!this.filtered.length) return '当前显示 0 条 / 共 0 条'
        const start = (this.page - 1) * this.pageSize + 1
        const end = Math.min(start + this.pageSize - 1, this.filtered.length)
        return '当前显示 ' + start + ' - ' + end + ' 条 / 共 ' + this.filtered.length + ' 条'
      },
      previewRow() {
        return this.list.find((item) => item.id === this.previewId) || null
      },
      modalTitle() {
        return this.modalMode === 'create' ? '生成水雨情简报' : '修改水雨情简报'
      },
    },
    methods: {
      emptyEditor() {
        const defaultId = window.FieldTyphoonStore && window.FieldTyphoonStore.getActiveEventId
          ? window.FieldTyphoonStore.getActiveEventId({ allowAll: false })
          : ''
        const hit = (this.typhoons || []).find((item) => item.id === defaultId) || null
        return {
          typhoonId: defaultId,
          title: hit ? (hit.name + '简报') : '水雨情简报',
          startTime: hit ? hit.startTime : '',
          endTime: D.nowStamp(),
          generateTime: D.nowStamp(),
        }
      },
      formatName(title, generateTime) {
        return String(title || '').trim() + '-' + nameTime(generateTime)
      },
      typhoonText(row) {
        const typhoon = this.typhoons.find((item) => item.id === row.typhoonId)
        return typhoon ? typhoon.name : (row.typhoon || '—')
      },
      briefingStart(row) {
        const typhoon = this.typhoons.find((item) => item.id === row.typhoonId)
        return typhoon ? typhoon.startTime : row.startTime
      },
      onTyphoonChange(typhoonId) {
        const typhoon = this.typhoons.find((item) => item.id === typhoonId)
        this.editor.startTime = typhoon ? typhoon.startTime : ''
      },
      onFilterTyphoonChange(val) {
        const nextId = val || ''
        this.form.typhoonId = nextId
        this.query = { ...this.query, typhoonId: nextId }
        this.page = 1
        if (window.FieldTyphoonStore && window.FieldTyphoonStore.setActiveEventId) {
          window.FieldTyphoonStore.setActiveEventId(nextId)
        }
      },
      search() {
        this.query = { ...this.form, typhoonId: this.form.typhoonId || '' }
        this.page = 1
        if (window.FieldTyphoonStore && window.FieldTyphoonStore.setActiveEventId) {
          window.FieldTyphoonStore.setActiveEventId(this.form.typhoonId || '')
        }
      },
      reset() {
        this.form = { typhoonId: '', keyword: '' }
        this.query = { typhoonId: '', keyword: '' }
        this.page = 1
        if (window.FieldTyphoonStore && window.FieldTyphoonStore.setActiveEventId) {
          window.FieldTyphoonStore.setActiveEventId('')
        }
      },
      refresh() {
        this.list = loadList()
        this.typhoons = window.FieldTyphoonStore.read()
        this.page = 1
        ArcoVue.Message.success('已刷新')
      },
      onPageSizeChange(size) {
        this.pageSize = size
        this.page = 1
      },
      openCreate() {
        this.modalMode = 'create'
        this.editingId = ''
        this.editor = this.emptyEditor()
        this.modalVisible = true
      },
      openEdit(row) {
        this.modalMode = 'edit'
        this.editingId = row.id
        const typhoon = this.typhoons.find((item) => item.id === row.typhoonId)
        this.editor = {
          typhoonId: row.typhoonId || '',
          title: row.title,
          startTime: typhoon ? typhoon.startTime : row.startTime,
          endTime: row.endTime,
          generateTime: row.generateTime,
        }
        this.modalVisible = true
      },
      validateEditor() {
        const form = this.editor
        const typhoon = this.typhoons.find((item) => item.id === form.typhoonId)
        if (!typhoon) {
          ArcoVue.Message.warning('请选择洪水场次')
          return false
        }
        if (!typhoon.startTime) {
          ArcoVue.Message.warning('所选洪水场次未维护开始时间')
          return false
        }
        if (!String(form.title || '').trim()) {
          ArcoVue.Message.warning('请填写抬头')
          return false
        }
        if (!form.endTime) {
          ArcoVue.Message.warning('请选择截止时间')
          return false
        }
        if (!form.generateTime) {
          ArcoVue.Message.warning('请选择生成时间')
          return false
        }
        if (form.endTime < typhoon.startTime) {
          ArcoVue.Message.warning('截止时间不能早于场次开始时间')
          return false
        }
        if (form.generateTime < form.endTime) {
          ArcoVue.Message.warning('生成时间不能早于截止时间')
          return false
        }
        return true
      },
      saveBriefing() {
        if (!this.validateEditor()) return
        const form = this.editor
        const typhoon = this.typhoons.find((item) => item.id === form.typhoonId)
        const name = this.formatName(form.title, form.generateTime)
        if (this.modalMode === 'create') {
          this.list.unshift({
            id: 'br-' + Date.now(),
            typhoonId: typhoon.id,
            typhoon: typhoon.name,
            title: String(form.title).trim(),
            startTime: typhoon.startTime,
            endTime: form.endTime,
            generateTime: form.generateTime,
            creator: '王立群',
            createdAt: D.nowStamp(),
            status: 'generated',
            match: 11,
            total: 12,
            metrics: { areal: 26.4, maxStation: '鹿亭雨量站', maxValue: 48.6, overWarn: 1, overLimit: 0 },
            trend: '预计未来 24 小时全市面雨量 10～25 mm，需关注姚江干流水位变化。',
            works: [{ time: D.nowStamp(), text: '按现场工作要求生成水雨情简报', tone: 'primary' }],
          })
          this.page = 1
          ArcoVue.Message.success('简报已生成：' + name)
        } else {
          const target = this.list.find((item) => item.id === this.editingId)
          if (target) {
            target.typhoonId = typhoon.id
            target.typhoon = typhoon.name
            target.title = String(form.title).trim()
            target.startTime = typhoon.startTime
            target.endTime = form.endTime
            target.generateTime = form.generateTime
          }
          ArcoVue.Message.success('简报已修改')
        }
        saveList(this.list)
        this.modalVisible = false
      },
      regenerate(row) {
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 400,
          title: '重新生成简报',
          content: '确定按当前时段数据重新生成「' + row.title + '」？生成后将覆盖当前简报内容。',
          onOk: () => {
            row.status = 'running'
            setTimeout(() => {
              const typhoon = this.typhoons.find((item) => item.id === row.typhoonId)
              if (typhoon) {
                row.typhoon = typhoon.name
                row.startTime = typhoon.startTime
              }
              row.status = 'generated'
              row.createdAt = D.nowStamp()
              row.generateTime = D.nowStamp()
              row.match = 11
              saveList(this.list)
              ArcoVue.Message.success('简报已重新生成')
            }, 800)
          },
        })
      },
      removeRow(row) {
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 400,
          title: '删除简报',
          content: '确定删除「' + row.title + '」？删除后不可恢复。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.list = this.list.filter((item) => item.id !== row.id)
            saveList(this.list)
            if (this.page > 1 && !this.pagedRows.length) this.page -= 1
            ArcoVue.Message.success('简报已删除')
          },
        })
      },
      openPreview(row) {
        this.previewId = row.id
        this.previewVisible = true
      },
      downloadWord(row) {
        const data = row.metrics
        const html = [
          '<html><head><meta charset="utf-8"><title>' + row.title + '</title>',
          '<style>body{font-family:"SimSun",serif;font-size:14px;line-height:1.9;color:#222}',
          'h1{text-align:center;font-size:20px}table{border-collapse:collapse;width:100%;margin:8px 0}',
          'td,th{border:1px solid #999;padding:6px 8px;font-size:13px}th{background:#f2f2f2}</style></head><body>',
          '<h1>余姚市水雨情简报（' + row.title + '）</h1>',
          '<p style="text-align:center">' + this.typhoonText(row) + ' · 统计时段 ' + this.briefingStart(row) + ' 至 ' + row.endTime + '</p>',
          '<h3>一、雨情</h3><p>统计时段全市面雨量 ' + data.areal + ' mm，最大站点为' + data.maxStation + ' ' + data.maxValue + ' mm。</p>',
          '<h3>二、水情</h3><p>超警河道站 ' + data.overWarn + ' 个，超汛限水库 ' + data.overLimit + ' 座。</p>',
          '<h3>三、趋势研判</h3><p>' + row.trend + '</p>',
          '<h3>四、工作动态</h3><ul>' + row.works.map((item) => '<li>' + item.time + ' ' + item.text + '</li>').join('') + '</ul>',
          '<p style="margin-top:24px">编制：' + row.creator + '　生成时间：' + row.generateTime + '</p>',
          '</body></html>',
        ].join('')
        const blob = new Blob(['\ufeff' + html], { type: 'application/msword' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = row.title + '.doc'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
        ArcoVue.Message.success('Word 文档已开始下载')
      },
    },
    template: `
      <div class="fw-page fw-brief">
        <a-card class="general-card pro-page-card">
          <a-row class="pro-search-panel pro-search-panel--single">
            <a-col :flex="isNarrow ? '100%' : 1">
              <a-form class="pro-search-form is-collapsed" :model="form" :layout="isNarrow ? 'vertical' : 'horizontal'" :label-col-props="isNarrow ? undefined : { flex: '6em' }" :wrapper-col-props="isNarrow ? undefined : { flex: 1 }" label-align="left">
                <a-row :gutter="16">
                  <a-col :xs="24" :sm="12" :md="12">
                    <a-form-item field="typhoonId" label="洪水场次">
                      <a-select v-model="form.typhoonId" :options="typhoonOptions" placeholder="全部场次" allow-clear allow-search @change="onFilterTyphoonChange" />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :md="12">
                    <a-form-item field="keyword" label="简报名称">
                      <a-input v-model="form.keyword" placeholder="搜索简报名称" allow-clear @press-enter="search" />
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-col :flex="isNarrow ? '100%' : 'none'" class="pro-search-actions is-collapsed" :class="{ 'is-mobile': isNarrow }">
              <a-button type="primary" @click="search"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="reset">重置</a-button>
            </a-col>
          </a-row>
        </a-card>

        <a-card class="general-card pro-page-card">
          <div class="pro-toolbar">
            <h2 class="pro-menu-title">水雨情简报</h2>
            <div class="pro-toolbar-right">
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>生成简报</a-button>
              <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
            </div>
          </div>

          <a-table
            :columns="[
              { title: '洪水场次', dataIndex: 'typhoon', width: 140, slotName: 'typhoon' },
              { title: '简报名称', dataIndex: 'name', minWidth: 250, slotName: 'name' },
              { title: '开始时间', dataIndex: 'startTime', width: 150, slotName: 'startTime' },
              { title: '截止时间', dataIndex: 'endTime', width: 150 },
              { title: '生成时间', dataIndex: 'generateTime', width: 150 },
              { title: '创建人', dataIndex: 'creator', width: 95 },
              { title: '创建时间', dataIndex: 'createdAt', width: 150 },
              { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
              { title: '匹配情况', dataIndex: 'match', width: 95, slotName: 'match' },
              { title: '操作', dataIndex: 'operations', width: 190, fixed: 'right', slotName: 'operations' }
            ]"
            :data="pagedRows"
            :pagination="false"
            :bordered="false"
            :scroll="{ x: isNarrow ? 900 : 1440 }"
            row-key="id"
          >
            <template #typhoon="{ record }">{{ typhoonText(record) }}</template>
            <template #startTime="{ record }">{{ briefingStart(record) }}</template>
            <template #name="{ record }">
              <span class="fw-brief-name">{{ formatName(record.title, record.generateTime) }}</span>
            </template>
            <template #status="{ record }">
              <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
            </template>
            <template #match="{ record }">
              <a-tag color="orange" size="small">{{ record.match }}/{{ record.total }}</a-tag>
            </template>
            <template #operations="{ record }">
              <div class="fw-brief-ops">
                <a-button type="text" size="mini" @click="openPreview(record)">预览</a-button>
                <a-button type="text" size="mini" @click="downloadWord(record)">下载Word</a-button>
                <a-button type="text" size="mini" class="fw-btn-edit" @click="openEdit(record)">修改</a-button>
                <a-button type="text" size="mini" @click="regenerate(record)">重新生成</a-button>
                <a-button type="text" size="mini" status="danger" @click="removeRow(record)">删除</a-button>
              </div>
            </template>
          </a-table>

          <div class="fw-list-footer">
            <span class="fw-list-total">{{ rangeText }}</span>
            <a-pagination
              v-model:current="page"
              :total="filtered.length"
              :page-size="pageSize"
              show-page-size
              :page-size-options="[10, 20, 50]"
              @page-size-change="onPageSizeChange"
            />
          </div>
        </a-card>

        <a-drawer v-model:visible="previewVisible" :width="isNarrow ? '100%' : 760" title="简报预览" :footer="false" unmount-on-close>
          <div v-if="previewRow" class="fw-brief-preview">
            <h2 class="fw-preview-title">余姚市水雨情简报</h2>
            <div class="fw-preview-sub">{{ previewRow.title }} · {{ typhoonText(previewRow) }} · {{ briefingStart(previewRow) }} 至 {{ previewRow.endTime }}</div>
            <div class="fw-preview-sub">编制：{{ previewRow.creator }} · 生成时间：{{ previewRow.generateTime }} · 数据匹配：{{ previewRow.match }}/{{ previewRow.total }}</div>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">一、雨情</h4>
              <p class="fw-brief-text">统计时段全市面雨量 {{ previewRow.metrics.areal }} mm，最大站点为{{ previewRow.metrics.maxStation }} {{ previewRow.metrics.maxValue }} mm。</p>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">二、水情</h4>
              <p class="fw-brief-text">超警河道站 {{ previewRow.metrics.overWarn }} 个，超汛限水库 {{ previewRow.metrics.overLimit }} 座；主要站点水位总体可控。</p>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">三、趋势研判</h4>
              <p class="fw-brief-text">{{ previewRow.trend }}</p>
            </section>

            <section class="fw-detail-section">
              <h4 class="fw-detail-title">四、工作动态</h4>
              <div v-if="previewRow.works.length" class="fw-timeline">
                <div v-for="(item, index) in previewRow.works" :key="index" class="fw-timeline-item" :class="'is-' + item.tone">
                  <div class="fw-timeline-time">{{ item.time }}</div>
                  <div class="fw-timeline-text">{{ item.text }}</div>
                </div>
              </div>
            </section>
          </div>
        </a-drawer>

        <a-modal v-model:visible="modalVisible" :title="modalTitle" :width="isNarrow ? '96%' : 480" unmount-on-close :mask-closable="false">
          <a-form :model="editor" layout="vertical">
            <a-form-item label="洪水场次" required>
              <a-select v-model="editor.typhoonId" :options="typhoonOptions" placeholder="请选择洪水场次" allow-search @change="onTyphoonChange" />
            </a-form-item>
            <a-form-item label="开始时间">
              <a-input :model-value="editor.startTime" disabled placeholder="选择洪水场次后自动带出" />
            </a-form-item>
            <a-form-item label="抬头" required>
              <a-input v-model="editor.title" placeholder="如：蔷薇台风简报" allow-clear />
            </a-form-item>
            <a-form-item label="截止时间" required>
              <a-date-picker
                v-model="editor.endTime"
                show-time
                format="YYYY-MM-DD HH时"
                value-format="YYYY-MM-DD HH:mm"
                style="width: 100%"
              />
            </a-form-item>
            <a-form-item label="生成时间" required>
              <a-date-picker
                v-model="editor.generateTime"
                show-time
                format="YYYY-MM-DD HH时"
                value-format="YYYY-MM-DD HH:mm"
                style="width: 100%"
              />
            </a-form-item>
          </a-form>
          <template #footer>
            <a-button @click="modalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveBriefing">确定</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: BriefingPage,
    breadcrumb: true,
  })
})()
