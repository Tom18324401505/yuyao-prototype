;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/typhoon', title: '洪水场次' }
  const Store = window.FieldTyphoonStore
  const Forecast = window.FieldForecastStore
  const REPLAY_STORAGE_KEY = 'yy.forecast2.replay.v2'
  const BRIEFING_STORAGE_KEY = 'yy.field.briefings.v1'

  function loadBriefingStatsMap() {
    const stats = {}
    let list = null
    try {
      const saved = JSON.parse(window.localStorage.getItem(BRIEFING_STORAGE_KEY) || 'null')
      if (Array.isArray(saved)) list = saved
    } catch (_) { /* ignore */ }
    if (!list) {
      // 与 field-rainfall-briefing.js 初始种子保持一致
      list = [
        { typhoonId: 'ty-5', match: 12, total: 12, generateTime: '2026-08-12 18:00' },
        { typhoonId: 'ty-5', match: 11, total: 12, generateTime: '2026-08-11 08:00' },
        { typhoonId: 'ty-1', match: 11, total: 12, generateTime: '2026-10-27 15:00' },
        { typhoonId: 'ty-1', match: 11, total: 12, generateTime: '2026-10-24 10:00' },
        { typhoonId: 'ty-1', match: 11, total: 12, generateTime: '2026-10-23 17:00' },
      ]
    }
    list.forEach((b) => {
      if (!b || !b.typhoonId) return
      const cur = stats[b.typhoonId]
      const ts = String(b.generateTime || b.createdAt || '')
      if (!cur) {
        stats[b.typhoonId] = { count: 1, match: b.match != null ? b.match : null, total: b.total || 12, latestTs: ts }
      } else {
        cur.count += 1
        if (ts >= cur.latestTs) {
          cur.latestTs = ts
          cur.match = b.match != null ? b.match : cur.match
          cur.total = b.total || cur.total
        }
      }
    })
    return stats
  }

  function loadReplayMetaMaps() {
    const statusMap = {}
    const typicalMap = {}
    try {
      const raw = JSON.parse(window.localStorage.getItem(REPLAY_STORAGE_KEY) || 'null')
      if (Array.isArray(raw) && raw.length) {
        raw.forEach((r) => {
          if (!r || !r.eventId) return
          if (r.status) statusMap[r.eventId] = r.status
          if (typeof r.isTypical === 'boolean') typicalMap[r.eventId] = r.isTypical
        })
        return { statusMap, typicalMap }
      }
    } catch (_) { /* ignore */ }
    // 与 forecast2-replay-store.js 初始种子保持一致
    statusMap['ty-5'] = 'confirmed'
    statusMap['ty-7'] = 'reviewing'
    return { statusMap, typicalMap }
  }

  const TyphoonPage = {
    name: 'TyphoonPage',
    mixins: [window.FieldWorkData.narrowMixin],
    data() {
      const replayMeta = loadReplayMetaMaps()
      return {
        searchForm: {
          scope: 'current_year',
          keyword: '',
          type: 'all',
          status: 'all',
        },
        appliedQuery: {
          scope: 'current_year',
          keyword: '',
          type: 'all',
          status: 'all',
        },
        list: Store.read(),
        replayStatusMap: replayMeta.statusMap,
        replayTypicalMap: replayMeta.typicalMap,
        briefingStatsMap: loadBriefingStatsMap(),
        page: 1,
        pageSize: 8,
        eventTypeOptions: Store.EVENT_TYPES || [
          { label: '暴雨', value: 'rainstorm' },
          { label: '台风', value: 'typhoon' },
        ],
        intervalOptions: Forecast.INTERVAL_OPTIONS,
        modalVisible: false,
        modalMode: 'create',
        editingId: '',
        editor: this.emptyEditor(),
      }
    },
    computed: {
      filtered() {
        const sc = this.appliedQuery.scope || 'current_year'
        const kw = String(this.appliedQuery.keyword || '').trim().toLowerCase()
        const tp = this.appliedQuery.type || 'all'
        const st = this.appliedQuery.status || 'all'
        return (this.list || []).filter((item) => {
          if (sc === 'current_year' && !this.isCurrentYearEvent(item)) return false
          if (sc === 'typical' && !this.isTypicalEvent(item)) return false
          if (kw) {
            const nm = String(item.name || '').toLowerCase()
            const cd = String(item.code || '').toLowerCase()
            if (!nm.includes(kw) && !cd.includes(kw)) return false
          }
          if (tp !== 'all' && (item.type || 'rainstorm') !== tp) return false
          if (st === 'active' && !!item.endTime) return false
          if (st === 'ended' && !item.endTime) return false
          if (st === 'pending_replay' || st === 'reviewing' || st === 'replayed') {
            if (this.eventStatusInfo(item).key !== st) return false
          }
          return true
        })
      },
      scopeCounts() {
        const rows = this.list || []
        return {
          all: rows.length,
          current_year: rows.filter((item) => this.isCurrentYearEvent(item)).length,
          typical: rows.filter((item) => this.isTypicalEvent(item)).length,
        }
      },
      pagedList() {
        const start = (this.page - 1) * this.pageSize
        return this.filtered.slice(start, start + this.pageSize)
      },
      rangeText() {
        const total = this.filtered.length
        if (!total) return '共 0 条'
        const start = (this.page - 1) * this.pageSize + 1
        const end = Math.min(start + this.pageSize - 1, total)
        return '当前显示 ' + start + ' - ' + end + ' 条 / 共 ' + total + ' 条'
      },
      impactedTrackOptions() {
        const tracks = Store.impactedTyphoonTracks ? Store.impactedTyphoonTracks() : []
        return tracks.map((track) => ({
          label: Store.typhoonTrackLabel ? Store.typhoonTrackLabel(track) : `${track.code} ${track.name}`,
          value: track.id,
        }))
      },
      modalTitle() {
        return this.modalMode === 'create' ? '新增洪水场次' : '修改洪水场次'
      },
    },
    methods: {
      emptyEditor() {
        return { name: '', code: '', type: 'typhoon', typhoonTrackId: '', startTime: '', endTime: '', autoForecast: false, intervalHours: 6 }
      },
      onTypeChange(val) {
        if (val !== 'typhoon') {
          this.editor.typhoonTrackId = ''
        }
      },
      onSelectTyphoonTrack(trackId) {
        if (!trackId) return
        const track = Store.typhoonTrackById ? Store.typhoonTrackById(trackId) : null
        if (!track) return
        this.editor.name = Store.buildFloodEventNameFromTrack
          ? Store.buildFloodEventNameFromTrack(track)
          : `${track.name}台风`
        this.editor.code = track.code
        if (this.modalMode === 'create' || !this.editor.startTime) {
          this.editor.startTime = track.startTime || ''
        }
        this.editor.endTime = track.endTime || ''
      },
      isCurrentYearEvent(item) {
        const year = String(new Date().getFullYear())
        const startYear = String((item && item.startTime) || '').trim().slice(0, 4)
        if (/^\d{4}$/.test(startYear)) return startYear === year
        return String((item && item.code) || '').trim().slice(0, 4) === year
      },
      isTypicalEvent(item) {
        if (!item) return false
        if (typeof item.isTypical === 'boolean') return item.isTypical
        if (this.replayTypicalMap && this.replayTypicalMap[item.id] !== undefined) {
          return Boolean(this.replayTypicalMap[item.id])
        }
        return Boolean(this.replayStatusMap && this.replayStatusMap[item.id] === 'archived_typical')
      },
      typeLabel(type) {
        return Store.eventTypeLabel ? Store.eventTypeLabel(type) : (type === 'typhoon' ? '台风' : '暴雨')
      },
      applySearch() {
        this.appliedQuery = {
          scope: this.searchForm.scope || 'current_year',
          keyword: this.searchForm.keyword,
          type: this.searchForm.type,
          status: this.searchForm.status,
        }
        this.page = 1
      },
      resetSearch() {
        this.searchForm = { scope: 'current_year', keyword: '', type: 'all', status: 'all' }
        this.appliedQuery = { scope: 'current_year', keyword: '', type: 'all', status: 'all' }
        this.page = 1
      },
      onPageChange(p) {
        this.page = p
      },
      onPageSizeChange(sz) {
        this.pageSize = sz
        this.page = 1
      },
      taskCount(item) {
        return Forecast.countForTyphoon(item.id, item.name)
      },
      briefingInfo(item) {
        return (this.briefingStatsMap && this.briefingStatsMap[item.id]) || { count: 0, match: null, total: 12 }
      },
      eventStatusInfo(item) {
        if (!item || !item.endTime) {
          return { key: 'active', label: '进行中', cls: 'is-active', canReplay: false }
        }
        const rs = (this.replayStatusMap && this.replayStatusMap[item.id]) || ''
        if (rs === 'archived_typical') {
          return { key: 'replayed', label: '已入典型库', cls: 'is-archived', canReplay: true }
        }
        if (rs === 'confirmed') {
          return { key: 'replayed', label: '已复盘', cls: 'is-replayed', canReplay: true }
        }
        if (rs === 'reviewing') {
          return { key: 'reviewing', label: '复盘中', cls: 'is-reviewing', canReplay: true }
        }
        return { key: 'pending_replay', label: '待复盘', cls: 'is-ended', canReplay: true }
      },
      refresh() {
        const replayMeta = loadReplayMetaMaps()
        this.list = Store.read()
        this.replayStatusMap = replayMeta.statusMap
        this.replayTypicalMap = replayMeta.typicalMap
        this.briefingStatsMap = loadBriefingStatsMap()
        this.resetSearch()
        this.page = 1
        ArcoVue.Message.success('已刷新')
      },
      openCreate() {
        this.modalMode = 'create'
        this.editingId = ''
        this.editor = this.emptyEditor()
        this.modalVisible = true
      },
      openEdit(item) {
        this.modalMode = 'edit'
        this.editingId = item.id
        this.editor = {
          name: item.name,
          code: item.code,
          type: item.type === 'typhoon' ? 'typhoon' : 'rainstorm',
          typhoonTrackId: item.typhoonTrackId || '',
          startTime: item.startTime,
          endTime: item.endTime,
          autoForecast: !!item.autoForecast,
          intervalHours: item.intervalHours || 6,
        }
        this.modalVisible = true
      },
      saveTyphoon() {
        const form = this.editor
        if (!String(form.name || '').trim()) {
          ArcoVue.Message.warning('请填写场次名称')
          return
        }
        if (!String(form.code || '').trim()) {
          ArcoVue.Message.warning('请填写场次编号')
          return
        }
        if (!form.startTime) {
          ArcoVue.Message.warning('请选择开始时间')
          return
        }
        if (form.endTime && form.endTime < form.startTime) {
          ArcoVue.Message.warning('结束时间不能早于开始时间')
          return
        }
        const values = {
          name: String(form.name).trim(),
          code: String(form.code).trim(),
          type: form.type === 'typhoon' ? 'typhoon' : 'rainstorm',
          typhoonTrackId: form.type === 'typhoon' ? (form.typhoonTrackId || '') : '',
          startTime: form.startTime,
          endTime: form.endTime || '',
          autoForecast: !!form.autoForecast,
          intervalHours: form.autoForecast ? Number(form.intervalHours) || 6 : null,
        }
        let saved = null
        if (this.modalMode === 'create') {
          saved = { id: 'ty-' + Date.now(), completion: '--', ...values }
          this.list.unshift(saved)
          this.resetSearch()
          if (!this.isCurrentYearEvent(saved)) {
            this.searchForm.scope = 'all'
            this.appliedQuery.scope = 'all'
          }
        } else {
          saved = this.list.find((item) => item.id === this.editingId) || null
          if (saved) Object.assign(saved, values)
        }
        Store.write(this.list)
        const generated = saved && values.autoForecast ? Forecast.generateForTyphoon(saved) : 0
        ArcoVue.Message.success(
          (this.modalMode === 'create' ? '场次已新增' : '场次已保存') +
          (generated ? '，已自动生成 ' + generated + ' 个预报任务，待审批' : '')
        )
        this.modalVisible = false
      },
      removeTyphoon(item) {
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          modalClass: 'pro-confirm-modal',
          width: 380,
          title: '删除洪水场次',
          content: '确定删除「' + item.name + '（' + item.code + '）」？删除后不可恢复。',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            this.list = this.list.filter((row) => row.id !== item.id)
            Store.write(this.list)
            const maxPage = Math.max(1, Math.ceil(this.filtered.length / this.pageSize))
            if (this.page > maxPage) this.page = maxPage
            ArcoVue.Message.success('场次已删除')
          },
        })
      },
      enterFieldWork(item) {
        if (!item || !item.id) return
        if (Store.setActiveEventId) Store.setActiveEventId(item.id)
        window.location.href = './field-rainfall-briefing.html?eventId=' + encodeURIComponent(item.id)
      },
      openBriefing(item) {
        if (Store.setActiveEventId) Store.setActiveEventId(item.id)
        window.location.href = './field-rainfall-briefing.html?typhoon=' + encodeURIComponent(item.id)
      },
      openReplay(item) {
        if (!item || !item.id) return
        if (Store.setActiveEventId) Store.setActiveEventId(item.id)
        window.location.href = './forecast2-replay.html?eventId=' + encodeURIComponent(item.id)
      },
      openForecast(item) {
        if (Store.setActiveEventId) Store.setActiveEventId(item.id)
        window.location.href = './forecast2-tasks.html?eventId=' + encodeURIComponent(item.id)
      },
    },
    template: `
      <div class="fw-page fw-typhoon list-search-table-page">
        <!-- 顶部独立查询筛选卡片（遵循全局 Arco Pro pro-search-panel 规范） -->
        <a-card class="general-card">
          <a-row class="pro-search-panel" :gutter="16">
            <a-col :flex="1">
              <a-form :model="searchForm" layout="horizontal" class="pro-search-form" auto-label-width>
                <a-row :gutter="[16, 12]">
                  <a-col :xs="24" :sm="12" :lg="8">
                    <a-form-item label="场次名称" style="margin-bottom:0;">
                      <a-input
                        v-model="searchForm.keyword"
                        placeholder="请输入场次名称或编号"
                        allow-clear
                        @press-enter="applySearch"
                        @clear="applySearch"
                      />
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :lg="8">
                    <a-form-item label="场次类型" style="margin-bottom:0;">
                      <a-select v-model="searchForm.type" @change="applySearch">
                        <a-option value="all">全部类型</a-option>
                        <a-option value="rainstorm">暴雨</a-option>
                        <a-option value="typhoon">台风</a-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                  <a-col :xs="24" :sm="12" :lg="8">
                    <a-form-item label="场次状态" style="margin-bottom:0;">
                      <a-select v-model="searchForm.status" @change="applySearch">
                        <a-option value="all">全部状态</a-option>
                        <a-option value="active">进行中</a-option>
                        <a-option value="pending_replay">待复盘</a-option>
                        <a-option value="reviewing">复盘中</a-option>
                        <a-option value="replayed">已复盘</a-option>
                      </a-select>
                    </a-form-item>
                  </a-col>
                </a-row>
              </a-form>
            </a-col>
            <a-col flex="188px" class="pro-search-actions" style="display:flex;">
              <a-button type="primary" @click="applySearch"><template #icon><icon-search /></template>查询</a-button>
              <a-button @click="resetSearch"><template #icon><icon-refresh /></template>重置</a-button>
            </a-col>
          </a-row>
        </a-card>

        <!-- 下方主内容卡片：标题与操作按钮 + 场次卡片网格 -->
        <a-card class="general-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">洪水场次</h2>
              <a-radio-group v-model="searchForm.scope" type="button" size="small" class="fw-scope-tabs" @change="applySearch">
                <a-radio value="all">全部 <span class="fw-scope-count">{{ scopeCounts.all }}</span></a-radio>
                <a-radio value="current_year">本年度场次 <span class="fw-scope-count">{{ scopeCounts.current_year }}</span></a-radio>
                <a-radio value="typical">典型洪水场次 <span class="fw-scope-count">{{ scopeCounts.typical }}</span></a-radio>
              </a-radio-group>
            </div>
            <div class="pro-toolbar-right">
              <a-button @click="refresh"><template #icon><icon-refresh /></template>刷新</a-button>
              <a-button type="primary" @click="openCreate"><template #icon><icon-plus /></template>新增场次</a-button>
            </div>
          </div>

          <div v-if="filtered.length">
            <div class="fw-typhoon-grid">
              <article
                v-for="item in pagedList"
                :key="item.id"
                class="fw-typhoon-card"
                role="button"
                tabindex="0"
                @click="enterFieldWork(item)"
                @keydown.enter="enterFieldWork(item)"
              >
                <div class="fw-typhoon-head">
                  <div class="fw-typhoon-title-wrap">
                    <div class="fw-typhoon-title-row">
                      <h4 class="fw-typhoon-name">{{ item.name }}</h4>
                      <a-tag size="small" :color="item.type === 'typhoon' ? 'purple' : 'arcoblue'">{{ typeLabel(item.type) }}</a-tag>
                      <a-tag v-if="isTypicalEvent(item)" size="small" color="gold">典型洪水</a-tag>
                    </div>
                    <div class="fw-typhoon-code">编号 {{ item.code }}</div>
                  </div>
                  <span class="fw-status-pill" :class="eventStatusInfo(item).cls">
                    <i></i>{{ eventStatusInfo(item).label }}
                  </span>
                </div>

                <div class="fw-typhoon-meta">
                  <div class="fw-typhoon-time">
                    <span>{{ item.startTime }}</span>
                    <span class="fw-time-sep">～</span>
                    <span :class="{ 'is-ongoing': !item.endTime }">{{ item.endTime || '进行中' }}</span>
                  </div>
                  <div v-if="!item.endTime" class="fw-typhoon-auto" :class="{ 'is-on': item.autoForecast }">
                    <i></i>
                    <template v-if="item.autoForecast">自动预报 · 每 {{ item.intervalHours || 6 }}h</template>
                    <template v-else>未开启自动预报</template>
                  </div>
                </div>

                <div class="fw-typhoon-metrics">
                  <div class="fw-metric-box">
                    <div class="fw-metric-top">
                      <span class="fw-metric-label">数据完成度</span>
                      <a class="fw-brief-link" title="查看关联水雨情简报" @click.stop="openBriefing(item)">{{ briefingInfo(item).count > 0 ? ('简报 ' + briefingInfo(item).count + ' 份') : '生成简报' }}</a>
                    </div>
                    <div class="fw-metric-val">{{ briefingInfo(item).match != null ? (briefingInfo(item).match + ' / ' + briefingInfo(item).total) : '—' }}</div>
                  </div>
                  <div class="fw-metric-box">
                    <div class="fw-metric-top">
                      <span class="fw-metric-label">预报任务</span>
                      <a class="fw-brief-link" title="查看该场次关联预报调度方案" @click.stop="openForecast(item)">查看</a>
                    </div>
                    <div class="fw-metric-val">{{ taskCount(item).total }} <small>个</small></div>
                  </div>
                </div>

                <div class="fw-typhoon-foot">
                  <a-button v-if="item.endTime" type="text" size="small" class="fw-btn-replay" @click.stop="openReplay(item)">
                    <template #icon><icon-history /></template>复盘
                  </a-button>
                  <a-button type="text" size="small" class="fw-btn-edit" @click.stop="openEdit(item)">
                    <template #icon><icon-edit /></template>修改
                  </a-button>
                  <a-button type="text" size="small" status="danger" @click.stop="removeTyphoon(item)">
                    <template #icon><icon-delete /></template>删除
                  </a-button>
                </div>
              </article>
            </div>
            <div class="fw-typhoon-pager">
              <span class="fw-count">{{ rangeText }}</span>
              <a-pagination
                :total="filtered.length"
                :current="page"
                :page-size="pageSize"
                :page-size-options="[4, 8, 12, 16]"
                show-page-size
                size="small"
                @change="onPageChange"
                @page-size-change="onPageSizeChange"
              />
            </div>
          </div>
          <div v-else style="display:flex;flex-direction:column;align-items:center;padding:24px 0 12px;gap:12px;">
            <a-empty :description="appliedQuery.scope === 'typical' ? '暂无典型洪水场次（可在洪后复盘中标记）' : '暂无符合条件的洪水场次'" />
            <a-button v-if="appliedQuery.scope !== 'typical'" type="primary" @click="openCreate">新增场次</a-button>
          </div>
        </a-card>

        <a-modal
          v-model:visible="modalVisible"
          :title="modalTitle"
          :width="isNarrow ? '96%' : 560"
          unmount-on-close
          :mask-closable="false"
        >
          <a-form :model="editor" layout="vertical">
            <a-row :gutter="16">
              <a-col :span="24">
                <a-form-item label="场次类型" required>
                  <a-radio-group v-model="editor.type" type="button" @change="onTypeChange">
                    <a-radio value="rainstorm">暴雨</a-radio>
                    <a-radio value="typhoon">台风</a-radio>
                  </a-radio-group>
                </a-form-item>
              </a-col>
              <a-col v-if="editor.type === 'typhoon'" :span="24">
                <a-form-item label="关联影响余姚台风">
                  <a-select
                    v-model="editor.typhoonTrackId"
                    :options="impactedTrackOptions"
                    placeholder="根据台风路径选择对余姚市有影响的台风，自动生成场次名称"
                    allow-clear
                    allow-search
                    @change="onSelectTyphoonTrack"
                  />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="场次名称" required>
                  <a-input v-model="editor.name" :placeholder="editor.type === 'typhoon' ? '如：10号梅花' : '如：2026年梅汛期强暴雨'" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="场次编号" required>
                  <a-input v-model="editor.code" placeholder="如：202610" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="开始时间" required>
                  <a-date-picker
                    v-model="editor.startTime"
                    show-time
                    value-format="YYYY-MM-DD HH:mm"
                    style="width: 100%"
                    placeholder="请选择开始时间"
                  />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="结束时间（可选）">
                  <a-date-picker
                    v-model="editor.endTime"
                    show-time
                    value-format="YYYY-MM-DD HH:mm"
                    style="width: 100%"
                    placeholder="请选择结束时间"
                  />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12">
                <a-form-item label="自动触发预报">
                  <a-space>
                    <a-switch v-model="editor.autoForecast" aria-label="自动触发预报" />
                    <span>{{ editor.autoForecast ? '已开启' : '未开启' }}</span>
                  </a-space>
                </a-form-item>
              </a-col>
              <a-col v-if="editor.autoForecast" :xs="24" :sm="12">
                <a-form-item label="触发间隔">
                  <a-select v-model="editor.intervalHours" :options="intervalOptions" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <template #footer>
            <a-button @click="modalVisible = false">取消</a-button>
            <a-button type="primary" @click="saveTyphoon">确定</a-button>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: TyphoonPage,
    breadcrumb: true,
  })
})()
