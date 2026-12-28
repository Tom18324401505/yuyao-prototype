;(function () {
  const t = ArcoProLocale.messageList
  const store = window.ArcoProMessageStore

  function openConfirm(options) {
    return ArcoVue.Modal.confirm({
      simple: true,
      titleAlign: 'start',
      modalClass: 'pro-confirm-modal',
      width: 360,
      ...options,
    })
  }

  function emptyForm() {
    return {
      keyword: '',
      level: '',
      readStatus: '',
      createdTime: [],
    }
  }

  function createDefaultColumns() {
    return [
      { title: '消息标题', dataIndex: 'title', minWidth: 230, slotName: 'title' },
      { title: '消息分类', dataIndex: 'category', width: 92, slotName: 'category' },
      { title: '严重级别', dataIndex: 'level', width: 88, slotName: 'level' },
      { title: '阅读状态', dataIndex: 'unread', width: 86, slotName: 'unread' },
      { title: '来源模块', dataIndex: 'sender', width: 108, ellipsis: true, tooltip: true },
      { title: '最新触发时间', dataIndex: 'lastTriggerAt', width: 158, slotName: 'lastTriggerAt' },
      {
        title: '操作',
        dataIndex: 'operations',
        width: 190,
        fixed: 'right',
        slotName: 'operations',
      },
    ]
  }

  function parseQueryParams() {
    const params = new URLSearchParams(window.location.search || '')
    return {
      category: params.get('category') || 'all',
      tab: params.get('tab') || '',
    }
  }

  const MessageListPage = {
    name: 'MessageListPage',
    data() {
      const defaultColumns = createDefaultColumns()
      const q = parseQueryParams()
      return {
        t,
        activeView: q.tab === 'settings' ? 'settings' : 'list',
        activeCategory: q.category || 'all',
        form: emptyForm(),
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
        msgVersion: 0,
        preferences: store.getPreferences(),
        loading: false,
        data: [],
        selectedKeys: [],
        expandedKeys: [],
        pagination: {
          current: 1,
          pageSize: 15,
          total: 0,
        },
        allColumns: defaultColumns.map((col) => ({ ...col })),
        showColumnKeys: defaultColumns.map((col) => col.dataIndex),
        dragColIndex: -1,
        dragOverColIndex: -1,
        tableSize: window.ArcoProTablePrefs ? ArcoProTablePrefs.getDensity() : 'medium',
        tableHostWidth: 0,
        drawerVisible: false,
        detail: null,
      }
    },
    computed: {
      railCategories() {
        void this.msgVersion
        return [
          {
            code: 'all',
            label: '全部消息',
            icon: 'icon-apps',
            unread: store.getUnreadCount('all'),
            receiveEnabled: true,
          },
          ...store.categories.map((c) => {
            const pref = this.preferences[c.code] || { receiveEnabled: true }
            return {
              ...c,
              unread: store.getUnreadCount(c.code),
              receiveEnabled: pref.receiveEnabled !== false,
            }
          }),
        ]
      },
      activeCategoryMeta() {
        if (this.activeCategory === 'all') return null
        return store.getCategoryMeta(this.activeCategory)
      },
      isCurrentCategoryMuted() {
        if (this.activeCategory === 'all') return false
        const pref = this.preferences[this.activeCategory]
        return !!(pref && pref.receiveEnabled === false)
      },
      levelOptions() {
        return Object.keys(store.levels).map((value) => ({
          label: store.levels[value].label,
          value,
        }))
      },
      readStatusOptions() {
        return [
          { label: '未读', value: 'unread' },
          { label: '已读', value: 'read' },
        ]
      },
      drawerWidth() {
        return this.isMobile ? '100%' : 560
      },
      detailDrawerTitle() {
        if (!this.detail) return '消息详情'
        return '消息详情（' + this.detail.id + '）'
      },
      tableLayout() {
        const visible = this.allColumns.filter((col) => this.showColumnKeys.includes(col.dataIndex))
        const prefs = window.ArcoProTablePrefs
        if (prefs && prefs.layoutTableColumns) {
          const preferredWidths = {}
          createDefaultColumns().forEach((col) => {
            const w = Number(col.width != null ? col.width : col.minWidth)
            preferredWidths[col.dataIndex] = Number.isFinite(w) && w > 0 ? w : 120
          })
          return prefs.layoutTableColumns(visible, {
            selectionWidth: 88,
            containerWidth: this.tableHostWidth,
            preferredWidths,
          })
        }
        return { columns: visible, scroll: { x: 1020 } }
      },
      tableScroll() {
        return this.tableLayout.scroll
      },
      columns() {
        return this.tableLayout.columns
      },
      opsBtnSize() {
        const prefs = window.ArcoProTablePrefs
        return prefs && prefs.opsButtonSize ? prefs.opsButtonSize(this.tableSize) : 'small'
      },
      densityOptions() {
        return [
          { label: this.t.densityDefault, value: 'medium' },
          { label: this.t.densityMedium, value: 'small' },
          { label: this.t.densitySmall, value: 'mini' },
        ]
      },
      columnSettingOptions() {
        const dataKeys = this.showColumnKeys.filter((k) => k !== 'operations')
        const onlyOne = dataKeys.length <= 1
        return this.allColumns.map((col) => ({
          label: col.title,
          value: col.dataIndex,
          disabled: col.dataIndex === 'operations' || (onlyOne && dataKeys.includes(col.dataIndex)),
        }))
      },
      expandableConfig() {
        return {
          width: 40,
          rowExpandable: (record) => Array.isArray(record.collapseLogs) && record.collapseLogs.length > 1,
        }
      },
      prefCategories() {
        return store.categories.map((cat) => ({
          ...cat,
          pref: this.preferences[cat.code] || {
            receiveEnabled: true,
            popupEnabled: false,
            soundEnabled: false,
            lockReceive: false,
          },
        }))
      },
    },
    mounted() {
      this._measureTableHost =
        window.ArcoProTablePrefs && ArcoProTablePrefs.createTableHostMeasurer
          ? ArcoProTablePrefs.createTableHostMeasurer(this)
          : () => {}
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
        this._measureTableHost()
      }
      this._onMessagesChange = () => {
        this.msgVersion += 1
        this.preferences = store.getPreferences()
        this.applyListFilter(false)
        if (this.detail) {
          const updated = store.getMessages().find((m) => m.id === this.detail.id)
          if (updated) this.detail = { ...updated }
        }
      }
      window.addEventListener('resize', this._onResize)
      window.addEventListener('arco-pro-messages-change', this._onMessagesChange)
      this.$nextTick(() => this._measureTableHost())
      this.applyListFilter(true)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      if (this._onMessagesChange) window.removeEventListener('arco-pro-messages-change', this._onMessagesChange)
      if (this._measureTableHost && this._measureTableHost.disconnect) {
        this._measureTableHost.disconnect()
      }
    },
    methods: {
      catMeta(code) {
        return store.getCategoryMeta(code)
      },
      levelMeta(level) {
        return store.getLevelMeta(level)
      },
      formatTime(ts) {
        return store.formatDateTime(ts)
      },
      selectRailCategory(code) {
        this.activeView = 'list'
        this.activeCategory = code
        this.pagination.current = 1
        this.selectedKeys = []
        this.applyListFilter(false)
        this.$nextTick(() => this._measureTableHost())
      },
      openSettingsView() {
        this.activeView = 'settings'
      },
      filterMessages() {
        const kw = String(this.form.keyword || '').trim().toLowerCase()
        return store.getMessages().filter((row) => {
          if (this.activeCategory !== 'all' && row.category !== this.activeCategory) return false
          if (this.form.level && row.level !== this.form.level) return false
          if (this.form.readStatus === 'unread' && !row.unread) return false
          if (this.form.readStatus === 'read' && row.unread) return false
          if (kw) {
            const hay = [row.title, row.summary, row.sender, row.bizId, row.id].join(' ').toLowerCase()
            if (!hay.includes(kw)) return false
          }
          if (this.form.createdTime && this.form.createdTime.length === 2) {
            const start = new Date(this.form.createdTime[0]).getTime()
            const end = new Date(this.form.createdTime[1]).getTime() + 24 * 60 * 60 * 1000 - 1
            if (row.lastTriggerAt < start || row.lastTriggerAt > end) return false
          }
          return true
        })
      },
      applyListFilter(withDelay) {
        const run = () => {
          const filtered = this.filterMessages()
          const total = filtered.length
          const maxPage = Math.max(1, Math.ceil(total / this.pagination.pageSize))
          const current = Math.min(this.pagination.current, maxPage)
          const start = (current - 1) * this.pagination.pageSize
          this.data = filtered.slice(start, start + this.pagination.pageSize)
          this.pagination = { ...this.pagination, current, total }
          this.loading = false
        }
        if (withDelay) {
          this.loading = true
          setTimeout(run, 160)
        } else {
          run()
        }
      },
      onSearch() {
        this.pagination.current = 1
        this.selectedKeys = []
        this.applyListFilter(true)
      },
      onReset() {
        this.form = emptyForm()
        this.pagination.current = 1
        this.selectedKeys = []
        this.applyListFilter(true)
      },
      onPageChange(page) {
        this.pagination.current = page
        this.selectedKeys = []
        this.applyListFilter(false)
      },
      onPageSizeChange(pageSize) {
        this.pagination.pageSize = pageSize
        this.pagination.current = 1
        this.selectedKeys = []
        this.applyListFilter(false)
      },
      onSelectionChange(keys) {
        this.selectedKeys = keys
      },
      openDetail(record) {
        if (record.unread) store.markRead([record.id])
        const fresh = store.getMessages().find((m) => m.id === record.id) || record
        this.detail = { ...fresh }
        this.drawerVisible = true
      },
      closeDrawer() {
        this.drawerVisible = false
      },
      toggleRead(record) {
        if (record.unread) {
          store.markRead([record.id])
          ArcoVue.Message.success('已标为已读')
        } else {
          store.markUnread([record.id])
          ArcoVue.Message.info('已标为未读')
        }
      },
      goHandle(record) {
        if (!record) return
        if (record.unread) store.markRead([record.id])
        if (record.jumpRoute) {
          if (window.ArcoProPageProgress) ArcoProPageProgress.navigate(record.jumpRoute)
          else window.location.href = record.jumpRoute
        }
      },
      onDelete(record) {
        openConfirm({
          title: this.t.remove,
          content: this.t.deleteConfirm,
          okText: this.t.remove,
          cancelText: this.t.cancel,
          okButtonProps: { status: 'danger' },
          onOk: () => {
            store.remove([record.id])
            if (this.detail && this.detail.id === record.id) this.drawerVisible = false
            this.selectedKeys = this.selectedKeys.filter((k) => k !== record.id)
            ArcoVue.Message.success(this.t.deleteOk)
          },
        })
      },
      ensureSelection() {
        if (!this.selectedKeys.length) {
          ArcoVue.Message.warning(this.t.selectRequired)
          return false
        }
        return true
      },
      onBatchMarkRead() {
        if (!this.ensureSelection()) return
        const n = store.markRead(this.selectedKeys)
        this.selectedKeys = []
        ArcoVue.Message.success(n ? `已将 ${n} 条消息标为已读` : '所选消息均已为已读')
      },
      onBatchMarkUnread() {
        if (!this.ensureSelection()) return
        const n = store.markUnread(this.selectedKeys)
        this.selectedKeys = []
        ArcoVue.Message.info(n ? `已将 ${n} 条消息标为未读` : '所选消息均已为未读')
      },
      onMarkCategoryRead() {
        const n = store.markAllRead(this.activeCategory)
        ArcoVue.Message.success(n ? `已将当前分类 ${n} 条消息标为已读` : '当前分类暂无未读消息')
      },
      onBatchDelete() {
        if (!this.ensureSelection()) return
        openConfirm({
          title: this.t.batchDelete,
          content: this.t.batchDeleteConfirm,
          okText: this.t.remove,
          cancelText: this.t.cancel,
          okButtonProps: { status: 'danger' },
          onOk: () => {
            const removed = store.remove(this.selectedKeys)
            if (this.detail && this.selectedKeys.includes(this.detail.id)) {
              this.drawerVisible = false
            }
            this.selectedKeys = []
            ArcoVue.Message.success(`已删除 ${removed} 条消息`)
          },
        })
      },
      simulateIncoming(preset) {
        let res = null
        if (preset === 'collapse_alarm') {
          const nextLevel = (4.18 + Math.random() * 0.12).toFixed(2)
          res = store.pushMessage({
            category: 'realtime_alarm',
            subType: 'exceed_guarantee_water',
            level: 'urgent',
            title: `姚江大闸上游站水位超保证阈值（${nextLevel}m）`,
            summary: `当前水位 ${nextLevel}m，超保证水位（4.00m）${(Number(nextLevel) - 4).toFixed(2)}m，10 分钟内连续触发已自动折叠聚合。`,
            collapseDetail: `水位 ${nextLevel}m（超保证 ${(Number(nextLevel) - 4).toFixed(2)}m），连续上涨`,
            sender: '实时水雨工情监测',
            bizType: 'realtime_station',
            bizId: 'ST-YJDZ-01',
            jumpRoute: 'realtime-monitoring.html?station=ST-YJDZ-01',
            jumpLabel: '查看实时监测',
            collapseKey: 'realtime_alarm:ST-YJDZ-01:urgent',
          })
        } else if (preset === 'forecast_warning') {
          res = store.pushMessage({
            category: 'forecast_warning',
            subType: 'flash_flood_warning',
            level: 'urgent',
            title: '小流域山洪预报任务 #SH-20261223-03 触发立即转移预警',
            summary: '鹿亭乡上游断面 1 小时降雨预报超临界雨量阈值，建议立即校核转移范围并发布预警。',
            sender: '预报调度计算引擎',
            bizType: 'forecast_task',
            bizId: 'SH-20261223-03',
            jumpRoute: 'forecast2-tasks.html?taskId=SH-20261223-03',
            jumpLabel: '查看预报任务',
          })
        } else if (preset === 'agent_done') {
          res = store.pushMessage({
            category: 'agent_task',
            subType: 'agent_scheme_compare',
            level: 'important',
            title: '智能体已完成「多方案联合调度比选」分析',
            summary: '已完成 4 套水库群与平原河网联调方案洪峰削减对比，推荐方案三（下游最高水位可降 0.19m）。',
            sender: '防洪调度智能体',
            bizType: 'agent_task',
            bizId: 'AGT-20261223-12',
            jumpRoute: 'forecast2-decision.html',
            jumpLabel: '查看方案比选',
          })
        } else if (preset === 'system_info') {
          res = store.pushMessage({
            category: 'system',
            subType: 'sync_patrol',
            level: 'info',
            title: '水文整编数据库例行巡检完成',
            summary: '今日 17:30 数据中心例行巡检完成，测站接入在线率 99.4%。',
            sender: '统一门户运维中心',
            bizType: 'operation_log',
            bizId: 'SYS-20261223-18',
            jumpRoute: 'portal-operation-logs.html',
            jumpLabel: '查看日志',
          })
        }
        if (!res) return
        if (!res.delivered) {
          ArcoVue.Message.warning('已按个人接收设置拦截该类消息（可在「个人接收与提醒设置」重新开启）')
          return
        }
        if (res.collapsed) {
          ArcoVue.Message.success(`同类监测告警已自动折叠合并（当前累计 ${res.message.triggerCount} 次）`)
        } else {
          ArcoVue.Message.success('已接收新消息并同步顶栏未读角标')
        }
      },
      onResetDemo() {
        store.resetDemoData()
        this.selectedKeys = []
        ArcoVue.Message.success('已恢复消息中心初始样例数据')
      },
      onTogglePref(catCode, field, val) {
        store.setPreference(catCode, { [field]: val })
        const meta = store.getCategoryMeta(catCode)
        ArcoVue.Message.success(`已更新「${meta.label}」设置`)
      },
      onResetPrefs() {
        store.resetPreferences()
        ArcoVue.Message.success('已恢复默认接收与提醒规则')
      },
      onRefreshTable() {
        this.applyListFilter(true)
        ArcoVue.Message.success(this.t.refreshOk)
      },
      onDensityChange(size) {
        this.tableSize = size
        if (window.ArcoProTablePrefs) ArcoProTablePrefs.setDensity(size)
      },
      onColumnCheckChange(key, checked) {
        if (key === 'operations') return
        if (checked) {
          if (!this.showColumnKeys.includes(key)) {
            this.showColumnKeys = [...this.showColumnKeys, key]
          }
        } else {
          const remaining = this.showColumnKeys.filter((k) => k !== key && k !== 'operations')
          if (!remaining.length) {
            ArcoVue.Message.warning('至少保留一列')
            return
          }
          this.showColumnKeys = this.showColumnKeys.filter((k) => k !== key)
        }
      },
      onColDragStart(index, e) {
        this.dragColIndex = index
        e.dataTransfer.effectAllowed = 'move'
        try {
          e.dataTransfer.setData('text/plain', String(index))
        } catch (_) {}
      },
      onColDragOver(index, e) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (this.dragOverColIndex !== index) this.dragOverColIndex = index
      },
      onColDragLeave(index) {
        if (this.dragOverColIndex === index) this.dragOverColIndex = -1
      },
      onColDrop(index) {
        const from = this.dragColIndex
        this.dragColIndex = -1
        this.dragOverColIndex = -1
        if (from < 0 || from === index) return
        const next = this.allColumns.slice()
        const [item] = next.splice(from, 1)
        next.splice(index, 0, item)
        this.allColumns = next
      },
      onColDragEnd() {
        this.dragColIndex = -1
        this.dragOverColIndex = -1
      },
      resetColumnSetting() {
        const defaults = createDefaultColumns()
        this.allColumns = defaults.map((col) => ({ ...col }))
        this.showColumnKeys = defaults.map((col) => col.dataIndex)
      },
    },
    template: `
      <div class="message-list-page list-search-table-page">
        <div class="msg-center-shell">
          <aside class="msg-center-rail">
            <a-card class="general-card msg-center-rail-card" :bordered="false">
              <div class="msg-rail-list" role="navigation" aria-label="消息分类">
                <button
                  v-for="cat in railCategories"
                  :key="cat.code"
                  type="button"
                  class="msg-rail-item"
                  :class="{ 'is-active': activeView === 'list' && activeCategory === cat.code }"
                  @click="selectRailCategory(cat.code)"
                >
                  <span class="msg-rail-item-left">
                    <component :is="cat.icon" />
                    <span class="msg-rail-item-label">{{ cat.label }}</span>
                  </span>
                  <span class="msg-rail-item-right">
                    <span v-if="!cat.receiveEnabled" class="msg-rail-muted-tag">已屏蔽</span>
                    <span v-if="cat.unread" class="msg-rail-badge">{{ cat.unread > 99 ? '99+' : cat.unread }}</span>
                  </span>
                </button>
                <div class="msg-rail-divider"></div>
                <button
                  type="button"
                  class="msg-rail-item"
                  :class="{ 'is-active': activeView === 'settings' }"
                  @click="openSettingsView"
                >
                  <span class="msg-rail-item-left">
                    <icon-settings />
                    <span class="msg-rail-item-label">个人接收与提醒设置</span>
                  </span>
                </button>
              </div>
            </a-card>
          </aside>

          <section v-if="activeView === 'list'" class="msg-center-main">
            <a-alert
              v-if="isCurrentCategoryMuted"
              type="warning"
              class="msg-muted-alert"
              banner
            >
              您已关闭「{{ activeCategoryMeta && activeCategoryMeta.label }}」接收，新产生的非紧急消息将不再投递；如需恢复，请点击右侧或左侧的「个人接收与提醒设置」。
              <template #action>
                <a-button size="mini" type="text" @click="openSettingsView">去开启</a-button>
              </template>
            </a-alert>

            <a-card class="general-card pro-page-card">
              <a-row class="pro-search-panel">
                <a-col :flex="isMobile ? '100%' : 1">
                  <a-form
                    class="pro-search-form"
                    :model="form"
                    :layout="isMobile ? 'vertical' : 'horizontal'"
                    :label-col-props="isMobile ? undefined : { flex: '4.5em' }"
                    :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                    label-align="left"
                  >
                    <a-row :gutter="16">
                      <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xl="12">
                        <a-form-item field="keyword" label="关键词">
                          <a-input
                            v-model="form.keyword"
                            placeholder="标题 / 摘要 / 测站或任务号"
                            allow-clear
                            @press-enter="onSearch"
                          />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xl="12">
                        <a-form-item field="level" label="严重级别">
                          <a-select
                            v-model="form.level"
                            :options="levelOptions"
                            placeholder="全部级别"
                            allow-clear
                          />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xl="12">
                        <a-form-item field="readStatus" label="阅读状态">
                          <a-select
                            v-model="form.readStatus"
                            :options="readStatusOptions"
                            placeholder="全部状态"
                            allow-clear
                          />
                        </a-form-item>
                      </a-col>
                      <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="12" :xl="12">
                        <a-form-item field="createdTime" label="接收时间">
                          <a-range-picker v-model="form.createdTime" class="pro-field-block" />
                        </a-form-item>
                      </a-col>
                    </a-row>
                  </a-form>
                </a-col>
                <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
                <a-col
                  :flex="isMobile ? '100%' : '180px'"
                  class="pro-search-actions"
                  :class="{ 'is-mobile': isMobile }"
                >
                  <a-button type="primary" @click="onSearch">
                    <template #icon><icon-search /></template>{{ t.search }}
                  </a-button>
                  <a-button @click="onReset">
                    <template #icon><icon-refresh /></template>{{ t.reset }}
                  </a-button>
                </a-col>
              </a-row>
            </a-card>

            <a-card class="general-card">
              <div class="pro-toolbar">
                <a-space wrap>
                  <a-button type="primary" :disabled="!selectedKeys.length" @click="onBatchMarkRead">批量标为已读</a-button>
                  <a-button :disabled="!selectedKeys.length" @click="onBatchMarkUnread">批量标为未读</a-button>
                  <a-button @click="onMarkCategoryRead">当前分类全部已读</a-button>
                  <a-dropdown trigger="click" @select="simulateIncoming">
                    <a-button>
                      <template #icon><icon-plus /></template>模拟接收新消息
                    </a-button>
                    <template #content>
                      <a-doption value="collapse_alarm">实时监测告警（触发连续折叠 + 强弹窗）</a-doption>
                      <a-doption value="forecast_warning">预报任务预警（山洪超临界预警）</a-doption>
                      <a-doption value="agent_done">智能体任务提醒（方案比选完成）</a-doption>
                      <a-doption value="system_info">系统消息（用于验证接收开关拦截）</a-doption>
                    </template>
                  </a-dropdown>
                </a-space>
                <div class="pro-toolbar-right">
                  <div class="pro-toolbar-icons">
                    <a-tooltip content="重置样例数据">
                      <a-button class="pro-toolbar-icon-btn" @click="onResetDemo">
                        <template #icon><icon-undo /></template>
                      </a-button>
                    </a-tooltip>
                    <a-tooltip :content="t.refresh">
                      <a-button class="pro-toolbar-icon-btn" @click="onRefreshTable">
                        <template #icon><icon-refresh /></template>
                      </a-button>
                    </a-tooltip>
                    <a-dropdown trigger="click" @select="onDensityChange">
                      <a-tooltip :content="t.density">
                        <a-button class="pro-toolbar-icon-btn">
                          <template #icon><icon-line-height /></template>
                        </a-button>
                      </a-tooltip>
                      <template #content>
                        <a-doption
                          v-for="opt in densityOptions"
                          :key="opt.value"
                          :value="opt.value"
                          :class="{ 'arco-dropdown-option-active': tableSize === opt.value }"
                        >{{ opt.label }}</a-doption>
                      </template>
                    </a-dropdown>
                    <a-popover trigger="click" position="br" content-class="pro-column-popover">
                      <a-tooltip :content="t.columnSetting">
                        <a-button class="pro-toolbar-icon-btn">
                          <template #icon><icon-settings /></template>
                        </a-button>
                      </a-tooltip>
                      <template #content>
                        <div class="pro-column-setting">
                          <div class="pro-column-setting-list">
                            <div
                              v-for="(opt, index) in columnSettingOptions"
                              :key="opt.value"
                              class="pro-column-setting-item"
                              :class="{
                                'is-dragging': dragColIndex === index,
                                'is-drag-over': dragOverColIndex === index && dragColIndex !== index,
                              }"
                              @dragover="onColDragOver(index, $event)"
                              @dragleave="onColDragLeave(index)"
                              @drop.prevent="onColDrop(index)"
                            >
                              <span
                                class="pro-column-drag"
                                draggable="true"
                                @dragstart="onColDragStart(index, $event)"
                                @dragend="onColDragEnd"
                              >
                                <icon-drag-dot-vertical />
                              </span>
                              <a-checkbox
                                :model-value="showColumnKeys.includes(opt.value)"
                                :disabled="opt.disabled"
                                @change="(checked) => onColumnCheckChange(opt.value, checked)"
                              >{{ opt.label }}</a-checkbox>
                            </div>
                          </div>
                          <div class="pro-column-setting-footer">
                            <a-button type="text" size="small" @click="resetColumnSetting">{{ t.columnReset }}</a-button>
                          </div>
                        </div>
                      </template>
                    </a-popover>
                  </div>
                </div>
              </div>

              <a-table
                :columns="columns"
                :data="data"
                :loading="loading"
                :size="tableSize"
                row-key="id"
                :pagination="false"
                :bordered="false"
                :scroll="tableScroll"
                :expandable="expandableConfig"
                v-model:expanded-keys="expandedKeys"
                :row-selection="{ type: 'checkbox', showCheckedAll: true, width: 48 }"
                :selected-keys="selectedKeys"
                @selection-change="onSelectionChange"
              >
                <template #expand-row="{ record }">
                  <div class="msg-collapse-timeline">
                    <div class="msg-collapse-timeline-head">
                      连续告警折叠明细（共 {{ record.triggerCount }} 次触发，首次于 {{ formatTime(record.firstTriggerAt) }}）
                    </div>
                    <div
                      v-for="(log, idx) in record.collapseLogs"
                      :key="idx"
                      class="msg-collapse-timeline-item"
                    >
                      <span class="msg-collapse-timeline-time">{{ formatTime(log.time) }}</span>
                      <span>{{ log.detail }}</span>
                    </div>
                  </div>
                </template>
                <template #title="{ record }">
                  <div class="msg-title-cell">
                    <div class="msg-title-row">
                      <span v-if="record.unread" class="msg-unread-dot" aria-hidden="true"></span>
                      <span class="msg-title-text" :class="{ 'is-unread': record.unread }" :title="record.title">
                        {{ record.title }}
                      </span>
                      <a-tag v-if="record.triggerCount > 1" size="small" color="gold">累计 {{ record.triggerCount }} 次</a-tag>
                    </div>
                    <div class="msg-summary-sub" :title="record.summary">{{ record.summary }}</div>
                  </div>
                </template>
                <template #category="{ record }">
                  <a-tag :color="catMeta(record.category).tagColor" size="small">
                    {{ catMeta(record.category).shortLabel }}
                  </a-tag>
                </template>
                <template #level="{ record }">
                  <a-tag :color="levelMeta(record.level).color" size="small">
                    {{ levelMeta(record.level).label }}
                  </a-tag>
                </template>
                <template #unread="{ record }">
                  <a-badge
                    :status="record.unread ? undefined : 'success'"
                    :color="record.unread ? 'red' : undefined"
                    :text="record.unread ? '未读' : '已读'"
                  />
                </template>
                <template #lastTriggerAt="{ record }"><span class="msg-time-cell">{{ formatTime(record.lastTriggerAt) }}</span></template>
                <template #operations="{ record }">
                  <a-space class="pro-table-ops" :size="4">
                    <a-button type="text" :size="opsBtnSize" @click="openDetail(record)">详情</a-button>
                    <a-button type="text" :size="opsBtnSize" @click="toggleRead(record)">
                      {{ record.unread ? '标已读' : '标未读' }}
                    </a-button>
                    <a-button v-if="record.jumpRoute" type="text" :size="opsBtnSize" @click="goHandle(record)">
                      去处理
                    </a-button>
                    <a-button type="text" status="danger" :size="opsBtnSize" @click="onDelete(record)">删除</a-button>
                  </a-space>
                </template>
              </a-table>

              <div class="pro-table-footer">
                <a-space>
                  <a-button :disabled="!selectedKeys.length" @click="onBatchDelete">批量删除</a-button>
                </a-space>
                <a-pagination
                  v-model:current="pagination.current"
                  :total="pagination.total"
                  :page-size="pagination.pageSize"
                  show-total
                  show-page-size
                  @change="onPageChange"
                  @page-size-change="onPageSizeChange"
                />
              </div>
            </a-card>
          </section>

          <section v-else class="msg-center-main">
            <a-card class="general-card" :bordered="false">
              <div class="msg-pref-header">
                <div>
                  <h2 class="msg-pref-title">个人接收与提醒设置</h2>
                  <p class="msg-pref-desc">按消息类型配置是否接收、强提醒浮窗与提示音；紧急防汛红线告警默认强制接收。</p>
                </div>
                <a-space>
                  <a-button @click="selectRailCategory('all')">返回消息列表</a-button>
                  <a-button type="outline" @click="onResetPrefs">恢复默认</a-button>
                </a-space>
              </div>

              <div class="msg-pref-list">
                <div v-for="item in prefCategories" :key="item.code" class="msg-pref-row">
                  <div class="msg-pref-info">
                    <span class="msg-pref-icon">
                      <component :is="item.icon" />
                    </span>
                    <div>
                      <div class="msg-pref-name-row">
                        <span class="msg-pref-name">{{ item.label }}</span>
                        <a-tag v-if="item.pref.lockReceive" size="small" color="red">
                          <template #icon><icon-lock /></template>核心防汛强制接收
                        </a-tag>
                      </div>
                      <div class="msg-pref-cat-desc">{{ item.desc }}</div>
                    </div>
                  </div>
                  <div class="msg-pref-controls">
                    <div class="msg-pref-ctrl-item">
                      <a-tooltip v-if="item.pref.lockReceive" :content="item.pref.lockTip">
                        <a-switch :model-value="true" disabled />
                      </a-tooltip>
                      <a-switch
                        v-else
                        :model-value="item.pref.receiveEnabled"
                        @change="(val) => onTogglePref(item.code, 'receiveEnabled', val)"
                      />
                      <span class="msg-pref-ctrl-label">接收开启</span>
                    </div>
                    <div class="msg-pref-ctrl-item">
                      <a-switch
                        :model-value="item.pref.popupEnabled"
                        :disabled="!item.pref.receiveEnabled"
                        @change="(val) => onTogglePref(item.code, 'popupEnabled', val)"
                      />
                      <span class="msg-pref-ctrl-label">强提醒浮窗</span>
                    </div>
                    <div class="msg-pref-ctrl-item">
                      <a-switch
                        :model-value="item.pref.soundEnabled"
                        :disabled="!item.pref.receiveEnabled"
                        @change="(val) => onTogglePref(item.code, 'soundEnabled', val)"
                      />
                      <span class="msg-pref-ctrl-label">声音提示</span>
                    </div>
                  </div>
                </div>
              </div>
            </a-card>
          </section>
        </div>

        <a-drawer
          v-if="drawerVisible"
          :visible="true"
          :title="detailDrawerTitle"
          :width="drawerWidth"
          unmount-on-close
          @cancel="closeDrawer"
        >
          <div v-if="detail" class="pro-detail">
            <section class="pro-detail-section">
              <h3 class="pro-detail-section-title">消息概览</h3>
              <div class="pro-detail-grid">
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">消息标题</div>
                  <div class="pro-detail-value">{{ detail.title }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">消息分类</div>
                  <div class="pro-detail-value">
                    <a-tag :color="catMeta(detail.category).tagColor" size="small">
                      {{ catMeta(detail.category).label }}
                    </a-tag>
                  </div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">严重级别</div>
                  <div class="pro-detail-value">
                    <a-tag :color="levelMeta(detail.level).color" size="small">
                      {{ levelMeta(detail.level).label }}
                    </a-tag>
                  </div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">来源模块</div>
                  <div class="pro-detail-value">{{ detail.sender }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">阅读状态</div>
                  <div class="pro-detail-value">
                    <a-badge
                      :status="detail.unread ? undefined : 'success'"
                      :color="detail.unread ? 'red' : undefined"
                      :text="detail.unread ? '未读' : '已读'"
                    />
                  </div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">关联业务号</div>
                  <div class="pro-detail-value">{{ detail.bizId || '—' }}</div>
                </div>
                <div class="pro-detail-field">
                  <div class="pro-detail-label">最新触发时间</div>
                  <div class="pro-detail-value">{{ formatTime(detail.lastTriggerAt) }}</div>
                </div>
              </div>
            </section>

            <section class="pro-detail-section">
              <h3 class="pro-detail-section-title">消息正文</h3>
              <div class="pro-detail-grid">
                <div class="pro-detail-field pro-detail-field--full">
                  <div class="pro-detail-label">详细内容</div>
                  <div class="pro-detail-value pro-detail-value--multiline">{{ detail.summary || '—' }}</div>
                </div>
              </div>
            </section>

            <section v-if="detail.collapseLogs && detail.collapseLogs.length > 1" class="pro-detail-section">
              <h3 class="pro-detail-section-title">连续告警折叠轨迹（累计 {{ detail.triggerCount }} 次）</h3>
              <div class="msg-detail-timeline">
                <div v-for="(log, idx) in detail.collapseLogs" :key="idx" class="msg-detail-timeline-row">
                  <span class="msg-detail-timeline-time">{{ formatTime(log.time) }}</span>
                  <span class="msg-detail-timeline-text">{{ log.detail }}</span>
                </div>
              </div>
            </section>
          </div>
          <template #footer>
            <a-space>
              <a-button v-if="detail" @click="toggleRead(detail)">
                {{ detail.unread ? '标为已读' : '标为未读' }}
              </a-button>
              <a-button @click="closeDrawer">关闭</a-button>
              <a-button v-if="detail && detail.jumpRoute" type="primary" @click="goHandle(detail)">
                {{ detail.jumpLabel || '去处理' }}
              </a-button>
            </a-space>
          </template>
        </a-drawer>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'user/message',
    title: '消息中心',
    pageComponent: MessageListPage,
    hideSider: true,
    hideSystemBreadcrumb: true,
  })
})()
