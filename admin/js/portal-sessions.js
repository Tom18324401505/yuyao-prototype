;(function () {
  const SESSION_STATUS = {
    active: { label: '有效', color: 'green' },
    revoked: { label: '已撤销', color: 'gray' },
    expired: { label: '已过期', color: 'orange' },
  }

  // 原型示意：会话数据不包含令牌、Cookie 或认证参数
  const MOCK_SESSIONS = [
    { id: 'sess-1a2b3c4d5e6f7089', account: 'zhang.gong', name: '张工', org: '余姚市水利局', status: 'active', permVersion: 'v3', issuedAt: '2026-11-08 08:42:11', expiresAt: '2026-11-08 20:42:11', revokedAt: '', lastActiveAt: '2026-11-08 09:35:02' },
    { id: 'sess-2b3c4d5e6f708192', account: 'li.gong', name: '李工', org: '余姚市防汛抗旱指挥部', status: 'active', permVersion: 'v3', issuedAt: '2026-11-08 09:02:36', expiresAt: '2026-11-08 21:02:36', revokedAt: '', lastActiveAt: '2026-11-08 09:41:18' },
    { id: 'sess-3c4d5e6f708192a3', account: 'wang.gong', name: '王工', org: '余姚市水利局', status: 'active', permVersion: 'v2', issuedAt: '2026-11-08 08:15:20', expiresAt: '2026-11-08 20:15:20', revokedAt: '', lastActiveAt: '2026-11-08 09:12:44' },
    { id: 'sess-4d5e6f708192a3b4', account: 'zhao.gong', name: '赵工', org: '余姚市水利局', status: 'revoked', permVersion: 'v3', issuedAt: '2026-11-08 07:30:05', expiresAt: '2026-11-08 19:30:05', revokedAt: '2026-11-08 08:05:20', lastActiveAt: '2026-11-08 08:04:58' },
    { id: 'sess-5e6f708192a3b4c5', account: 'chen.gong', name: '陈工', org: '余姚市河道管理中心', status: 'revoked', permVersion: 'v2', issuedAt: '2026-11-08 06:55:42', expiresAt: '2026-11-08 18:55:42', revokedAt: '2026-11-08 07:20:03', lastActiveAt: '2026-11-08 07:19:40' },
    { id: 'sess-6f708192a3b4c5d6', account: 'sun.gong', name: '孙工', org: '余姚市水利局', status: 'expired', permVersion: 'v2', issuedAt: '2026-11-07 08:10:00', expiresAt: '2026-11-07 20:10:00', revokedAt: '', lastActiveAt: '2026-11-07 19:58:12' },
    { id: 'sess-708192a3b4c5d6e7', account: 'zhou.gong', name: '周工', org: '余姚市水文站', status: 'expired', permVersion: 'v1', issuedAt: '2026-11-07 09:00:13', expiresAt: '2026-11-07 21:00:13', revokedAt: '', lastActiveAt: '2026-11-07 20:31:27' },
    { id: 'sess-8192a3b4c5d6e7f8', account: 'wu.gong', name: '吴工', org: '余姚市水利局', status: 'revoked', permVersion: 'v3', issuedAt: '2026-11-08 08:55:09', expiresAt: '2026-11-08 20:55:09', revokedAt: '2026-11-08 09:10:44', lastActiveAt: '2026-11-08 09:10:30' },
  ]

  function nowString() {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return (
      d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
    )
  }

  function emptySessionForm() {
    return { keyword: '', status: '', issuedRange: [] }
  }

  const PortalSessionsPage = {
    name: 'PortalSessionsPage',
    data() {
      return {
        statusMap: SESSION_STATUS,
        activeTab: 'sessions',
        sessionForm: emptySessionForm(),
        statusOptions: [
          { label: '有效', value: 'active' },
          { label: '已撤销', value: 'revoked' },
          { label: '已过期', value: 'expired' },
        ],
        sessions: MOCK_SESSIONS.map((r) => ({ ...r })),
        sessionPage: { current: 1, pageSize: 10 },
        sessionColumns: [
          { title: '会话 ID', dataIndex: 'id', width: 170, slotName: 'sessionId' },
          { title: '用户', dataIndex: 'name', width: 140, slotName: 'user' },
          { title: '所属组织', dataIndex: 'org', width: 200, ellipsis: true, tooltip: true },
          { title: '状态', dataIndex: 'status', width: 90, slotName: 'status' },
          { title: '权限版本', dataIndex: 'permVersion', width: 90 },
          { title: '签发时间', dataIndex: 'issuedAt', width: 180 },
          { title: '到期时间', dataIndex: 'expiresAt', width: 180 },
          { title: '撤销时间', dataIndex: 'revokedAt', width: 180, slotName: 'revokedAt' },
          { title: '最后活动时间', dataIndex: 'lastActiveAt', width: 180 },
          { title: '操作', dataIndex: 'operations', width: 80, fixed: 'right', slotName: 'operations' },
        ],
        isMobile: typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
      }
    },
    computed: {
      filteredSessions() {
        const f = this.sessionForm
        const kw = String(f.keyword || '').trim().toLowerCase()
        return this.sessions.filter((r) => {
          if (f.status && r.status !== f.status) return false
          if (kw) {
            const account = String(r.account || '').toLowerCase()
            const name = String(r.name || '').toLowerCase()
            if (!account.includes(kw) && !name.includes(kw)) return false
          }
          if (!this.inRange(r.issuedAt, f.issuedRange)) return false
          return true
        })
      },
      pagedSessions() {
        const start = (this.sessionPage.current - 1) * this.sessionPage.pageSize
        return this.filteredSessions.slice(start, start + this.sessionPage.pageSize)
      },
    },
    mounted() {
      this._onResize = () => {
        this.isMobile = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._onResize)
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
    },
    methods: {
      emptySessionForm,
      shortId(id) {
        const value = String(id || '')
        if (value.length <= 16) return value
        return value.slice(0, 14) + '…' + value.slice(-4)
      },
      inRange(value, range) {
        if (!range || range.length !== 2) return true
        const day = String(value || '').slice(0, 10)
        return day >= range[0] && day <= range[1]
      },
      onSearchSessions() {
        this.sessionPage.current = 1
      },
      onResetSessions() {
        this.sessionForm = emptySessionForm()
        this.sessionPage.current = 1
      },
      onSessionPageChange(page) {
        this.sessionPage.current = page
      },
      onSessionPageSizeChange(pageSize) {
        this.sessionPage.pageSize = pageSize
        this.sessionPage.current = 1
      },
      onRefreshSessions() {
        ArcoVue.Message.success('会话列表已刷新（原型示意）')
      },
      onRevoke(record) {
        if (record.status !== 'active') return
        ArcoVue.Modal.confirm({
          simple: true,
          title: '撤销会话',
          content: '撤销后旧票据不得继续访问',
          modalClass: 'pro-confirm-modal',
          width: 360,
          okText: '确认撤销',
          cancelText: '取消',
          okButtonProps: { status: 'danger' },
          onOk: () => {
            record.status = 'revoked'
            record.revokedAt = nowString()
            ArcoVue.Message.success('会话已撤销，旧票据不得继续访问（原型示意）')
          },
        })
      },
    },
    template: `
      <div class="list-search-table-page">
        <a-card class="general-card">
          <div class="ps-page-head">
            <h2 class="pro-menu-title">认证与安全</h2>
            <p class="ps-page-desc">不展示令牌、Cookie 与凭证内容。</p>
          </div>
          <a-tabs v-model:active-key="activeTab" type="rounded" class="ps-tabs">
            <a-tab-pane key="sessions" title="会话管理">
              <a-alert class="ps-tab-alert" type="warning" show-icon :closable="false">
                退出、用户禁用或全部角色组失效须失效相关权限；认证协议与安全参数待 UP-01。
              </a-alert>
              <div class="ps-filter-row">
                <a-row class="pro-search-panel">
                  <a-col :flex="isMobile ? '100%' : 1">
                    <a-form
                      class="pro-search-form ps-filter-form"
                      :model="sessionForm"
                      :layout="isMobile ? 'vertical' : 'horizontal'"
                      :label-col-props="isMobile ? undefined : { flex: '6em' }"
                      :wrapper-col-props="isMobile ? undefined : { flex: 1 }"
                      label-align="left"
                    >
                      <a-row :gutter="16">
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="keyword" label="账号/姓名">
                            <a-input v-model="sessionForm.keyword" placeholder="用户账号或姓名" allow-clear @press-enter="onSearchSessions" />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="status" label="状态">
                            <a-select v-model="sessionForm.status" :options="statusOptions" placeholder="全部" allow-clear />
                          </a-form-item>
                        </a-col>
                        <a-col :xs="24" :sm="isMobile ? 24 : 12" :md="8">
                          <a-form-item field="issuedRange" label="签发时间">
                            <a-range-picker v-model="sessionForm.issuedRange" class="pro-field-block" />
                          </a-form-item>
                        </a-col>
                      </a-row>
                    </a-form>
                  </a-col>
                  <a-divider v-if="!isMobile" class="pro-search-divider" direction="vertical" />
                  <a-col
                    :flex="isMobile ? '100%' : 'none'"
                    class="pro-search-actions is-collapsed"
                    :class="{ 'is-mobile': isMobile }"
                  >
                    <a-button type="primary" @click="onSearchSessions">
                      <template #icon><icon-search /></template>查询
                    </a-button>
                    <a-button @click="onResetSessions">
                      <template #icon><icon-refresh /></template>重置
                    </a-button>
                  </a-col>
                </a-row>
              </div>
              <div class="pro-toolbar">
                <h2 class="pro-menu-title">会话管理</h2>
                <div class="pro-toolbar-right">
                  <span class="ps-toolbar-hint">会话 ID 已截断展示</span>
                  <a-button @click="onRefreshSessions">
                    <template #icon><icon-refresh /></template>刷新
                  </a-button>
                </div>
              </div>
              <a-table
                :columns="sessionColumns"
                :data="pagedSessions"
                :bordered="false"
                :pagination="false"
                :scroll="{ x: 1490 }"
                row-key="id"
              >
                <template #sessionId="{ record }">
                  <span class="ps-id-cell">{{ shortId(record.id) }}</span>
                </template>
                <template #user="{ record }">
                  <div class="ps-user-cell">
                    <span class="ps-user-name">{{ record.name }}</span>
                    <span class="ps-user-account">{{ record.account }}</span>
                  </div>
                </template>
                <template #status="{ record }">
                  <a-tag :color="statusMap[record.status].color" size="small">{{ statusMap[record.status].label }}</a-tag>
                </template>
                <template #revokedAt="{ record }">{{ record.revokedAt || '—' }}</template>
                <template #operations="{ record }">
                  <a-button
                    v-if="record.status === 'active'"
                    type="text"
                    status="danger"
                    size="small"
                    @click="onRevoke(record)"
                  >撤销</a-button>
                  <span v-else class="ps-muted">—</span>
                </template>
              </a-table>
              <div class="pro-table-footer">
                <div class="pro-table-note">共 {{ filteredSessions.length }} 条 · 数据为原型示意</div>
                <a-pagination
                  v-model:current="sessionPage.current"
                  :total="filteredSessions.length"
                  :page-size="sessionPage.pageSize"
                  show-total
                  show-page-size
                  @change="onSessionPageChange"
                  @page-size-change="onSessionPageSizeChange"
                />
              </div>
            </a-tab-pane>
          </a-tabs>
        </a-card>
        <p class="ps-page-note">注：数据为原型示意；不展示令牌、Cookie、凭证与认证参数。</p>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'portal/sessions',
    title: '认证与安全',
    pageComponent: PortalSessionsPage,
    breadcrumb: true,
  })
})()
