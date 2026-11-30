;(function () {
  const STATUS_MAP = {
    draft: { label: '草稿', color: 'gray' },
    pending: { label: '待审核', color: 'orange' },
    confirmed: { label: '已确认', color: 'arcoblue' },
    delivered: { label: '已交付', color: 'green' },
    executing: { label: '执行中', color: 'cyan' },
    finished: { label: '已结束', color: 'gray' },
    cancelled: { label: '已取消', color: 'gray' },
  }

  const AUDIT_MAP = {
    none: { label: '待提交', color: 'gray' },
    pending: { label: '待审核', color: 'orange' },
    passed: { label: '审核通过', color: 'green' },
    returned: { label: '已退回', color: 'red' },
  }

  const DELIVER_MAP = {
    undelivered: { label: '未交付', color: 'gray' },
    delivered: { label: '已交付', color: 'green' },
  }

  const TYPE_OPTIONS = [
    { label: '闸群联合调度', value: '闸群联合调度' },
    { label: '洪水演进', value: '洪水演进' },
    { label: '蓄滞洪区分洪', value: '蓄滞洪区分洪' },
  ]

  // 原型示意：执行方案主档，来源模拟 / 调度与当前版本
  const SEED_PLANS = [
    {
      key: 'EP1',
      name: '姚江闸群联合调度执行方案',
      type: '闸群联合调度',
      sourceTask: '姚江闸群联合调度模拟',
      sourceBatch: 'FB20261108001-01',
      sourceScheme: '联合调度方案 v2.3',
      version: 'v1.2',
      status: 'confirmed',
      audit: 'passed',
      deliver: 'undelivered',
      updatedAt: '2026-11-09 15:20',
    },
    {
      key: 'EP2',
      name: '姚江闸群联合调度执行方案（对比版）',
      type: '闸群联合调度',
      sourceTask: '姚江闸群联合调度模拟',
      sourceBatch: 'FB20261108001-02',
      sourceScheme: '联合调度方案 v2.2',
      version: 'v1.0',
      status: 'pending',
      audit: 'pending',
      deliver: 'undelivered',
      updatedAt: '2026-11-09 09:05',
    },
    {
      key: 'EP3',
      name: '城区内河排涝执行方案',
      type: '闸群联合调度',
      sourceTask: '城区内河排涝模拟',
      sourceBatch: 'FB20261107003-02',
      sourceScheme: '内河排涝方案 v1.1',
      version: 'v1.1',
      status: 'draft',
      audit: 'none',
      deliver: 'undelivered',
      updatedAt: '2026-11-08 16:40',
    },
    {
      key: 'EP4',
      name: '牟山湖分洪执行方案',
      type: '蓄滞洪区分洪',
      sourceTask: '牟山湖分洪模拟',
      sourceBatch: 'FB20261105004-01',
      sourceScheme: '分洪运用方案 v1.0',
      version: 'v2.0',
      status: 'delivered',
      audit: 'passed',
      deliver: 'delivered',
      updatedAt: '2026-11-06 10:35',
    },
    {
      key: 'EP5',
      name: '三江洪水演进执行方案',
      type: '洪水演进',
      sourceTask: '三江洪水演进模拟',
      sourceBatch: 'FB20261108002-01',
      sourceScheme: '平原调度方案 v1.4',
      version: 'v1.0',
      status: 'executing',
      audit: 'passed',
      deliver: 'delivered',
      updatedAt: '2026-11-08 14:10',
    },
    {
      key: 'EP6',
      name: '城区内河排涝执行方案（旧）',
      type: '闸群联合调度',
      sourceTask: '城区内河排涝模拟',
      sourceBatch: 'FB20261107003-02',
      sourceScheme: '内河排涝方案 v1.1',
      version: 'v0.9',
      status: 'cancelled',
      audit: 'returned',
      deliver: 'undelivered',
      updatedAt: '2026-10-28 11:02',
    },
  ]

  function nowString() {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return (
      d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes())
    )
  }

  function nextVersion(version) {
    const match = String(version || '').match(/^v(\d+)\.(\d+)$/)
    if (!match) return 'v1.0'
    return 'v' + match[1] + '.' + (Number(match[2]) + 1)
  }

  const ExecutionPlansPage = {
    name: 'ExecutionPlansPage',
    data() {
      return {
        statusMap: STATUS_MAP,
        auditMap: AUDIT_MAP,
        deliverMap: DELIVER_MAP,
        typeOptions: TYPE_OPTIONS,
        statusOptions: Object.keys(STATUS_MAP).map((key) => ({ label: STATUS_MAP[key].label, value: key })),
        filter: { status: '', type: '', range: [] },
        plans: SEED_PLANS.map((p) => ({ ...p })),
        submitVisible: false,
        submitTarget: null,
        submitNote: '',
        deliverVisible: false,
        deliverTarget: null,
        deliverForm: { unit: '姚江流域水利工程管理站', note: '', agree: false },
        versionVisible: false,
        versionTarget: null,
        versionReason: '',
        columns: [
          { title: '方案名', dataIndex: 'name', minWidth: 230, ellipsis: true, tooltip: true },
          { title: '来源模拟与调度', dataIndex: 'source', minWidth: 260, slotName: 'source' },
          { title: '当前版本', dataIndex: 'version', width: 100 },
          { title: '审核状态', dataIndex: 'audit', width: 110, slotName: 'audit' },
          { title: '交付状态', dataIndex: 'deliver', width: 110, slotName: 'deliver' },
          { title: '更新时间', dataIndex: 'updatedAt', width: 170 },
          { title: '操作', dataIndex: 'operations', width: 210, fixed: 'right', slotName: 'operations' },
        ],
      }
    },
    computed: {
      filteredPlans() {
        const f = this.filter
        return this.plans.filter((p) => {
          if (f.status && p.status !== f.status) return false
          if (f.type && p.type !== f.type) return false
          if (Array.isArray(f.range) && f.range.length === 2) {
            const day = String(p.updatedAt || '').slice(0, 10)
            if (day < f.range[0] || day > f.range[1]) return false
          }
          return true
        })
      },
      pendingCount() {
        return this.plans.filter((p) => p.status === 'pending').length
      },
    },
    methods: {
      nextVersion,
      onReset() {
        this.filter = { status: '', type: '', range: [] }
      },
      canCompile(record) {
        return record.status === 'draft' || record.audit === 'returned'
      },
      canSubmit(record) {
        return record.status === 'draft' || record.audit === 'returned'
      },
      canDeliver(record) {
        return record.status === 'confirmed' && record.audit === 'passed'
      },
      canVersion(record) {
        return ['confirmed', 'delivered', 'executing', 'finished'].indexOf(record.status) >= 0
      },
      openEditor(record, mode) {
        window.location.href = './execution-plan-editor.html?id=' + encodeURIComponent(record.key) + '&mode=' + mode
      },
      openAudit(record) {
        this.openEditor(record, 'audit')
      },
      onMore(record, action) {
        if (action === 'submit') {
          if (!this.canSubmit(record)) {
            ArcoVue.Message.warning('当前状态不可提交审核')
            return
          }
          this.submitTarget = record
          this.submitNote = ''
          this.submitVisible = true
          return
        }
        if (action === 'deliver') {
          if (!this.canDeliver(record)) {
            ArcoVue.Message.warning('仅审核通过的已确认方案可交付')
            return
          }
          this.deliverTarget = record
          this.deliverForm = { unit: '姚江流域水利工程管理站', note: '', agree: false }
          this.deliverVisible = true
          return
        }
        if (action === 'version') {
          if (!this.canVersion(record)) {
            ArcoVue.Message.warning('当前状态不可新建版本')
            return
          }
          this.versionTarget = record
          this.versionReason = ''
          this.versionVisible = true
        }
      },
      confirmSubmit() {
        const record = this.submitTarget
        if (!record) return
        record.status = 'pending'
        record.audit = 'pending'
        record.updatedAt = nowString()
        this.submitVisible = false
        ArcoVue.Message.success('已提交审核（示意）：' + record.name + ' ' + record.version)
      },
      confirmDeliver() {
        const record = this.deliverTarget
        if (!record) return
        if (!this.deliverForm.unit) {
          ArcoVue.Message.warning('请填写接收单位')
          return
        }
        if (!this.deliverForm.agree) {
          ArcoVue.Message.warning('请先确认交付范围与业务性质')
          return
        }
        record.status = 'delivered'
        record.deliver = 'delivered'
        record.updatedAt = nowString()
        this.deliverVisible = false
        ArcoVue.Message.success('已完成业务方案人工交付（示意），不触发闸泵远程控制')
      },
      confirmVersion() {
        const record = this.versionTarget
        if (!record) return
        if (!String(this.versionReason || '').trim()) {
          ArcoVue.Message.warning('新建版本必须填写变更原因')
          return
        }
        const from = record.version
        record.version = nextVersion(record.version)
        record.status = 'draft'
        record.audit = 'none'
        record.deliver = 'undelivered'
        record.updatedAt = nowString()
        this.versionVisible = false
        ArcoVue.Message.success('已从 ' + from + ' 新建版本 ' + record.version + '（示意），原版本保留只读')
      },
      goSimulation() {
        window.location.href = './simulation-tasks.html'
      },
      goComparison() {
        window.location.href = './simulation-comparison.html'
      },
    },
    template: `
      <div class="ep-page">
        <a-card class="general-card pro-page-card ep-search-card">
          <div class="ep-head">
            <div class="ep-head-main">
              <span class="ep-title">调度执行方案</span>
              <span class="ep-subtitle">来源模拟与调度可追溯；交付仅为业务方案人工交付，不触发闸泵远程控制</span>
            </div>
            <a-space>
              <a-button @click="goSimulation">
                <template #icon><icon-swap /></template>返回调度模拟
              </a-button>
              <a-button type="primary" @click="goComparison">
                <template #icon><icon-plus /></template>从模拟对比创建
              </a-button>
            </a-space>
          </div>
          <a-form
            class="pro-search-form"
            :model="filter"
            layout="horizontal"
            :label-col-props="{ flex: '6em' }"
            :wrapper-col-props="{ flex: 1 }"
            label-align="left"
          >
            <a-row :gutter="16">
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="status" label="方案状态">
                  <a-select v-model="filter.status" :options="statusOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="12" :md="6">
                <a-form-item field="type" label="方案类型">
                  <a-select v-model="filter.type" :options="typeOptions" placeholder="全部" allow-clear />
                </a-form-item>
              </a-col>
              <a-col :xs="24" :sm="24" :md="10">
                <a-form-item field="range" label="更新时间">
                  <a-range-picker v-model="filter.range" format="YYYY-MM-DD" class="pro-field-block" />
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
          <div class="ep-search-actions">
            <a-button @click="onReset">
              <template #icon><icon-refresh /></template>重置
            </a-button>
          </div>
        </a-card>

        <a-card class="general-card ep-table-card">
          <div class="pro-toolbar">
            <div class="pro-toolbar-main">
              <h2 class="pro-menu-title">调度执行方案</h2>
              <span class="ep-count">共 {{ filteredPlans.length }} 个方案</span>
              <a-tag v-if="pendingCount" color="orange" size="small">待审核 {{ pendingCount }}</a-tag>
            </div>
            <span class="ep-toolbar-hint">已确认 / 已交付版本不可覆盖，修改须新建版本并填写变更原因</span>
          </div>
          <a-table
            :columns="columns"
            :data="filteredPlans"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 1280 }"
            row-key="key"
          >
            <template #source="{ record }">
              <div class="ep-source-cell">
                <span class="ep-source-task">{{ record.sourceTask }}</span>
                <span class="ep-source-meta">
                  <a-tag color="arcoblue" size="small">{{ record.type }}</a-tag>
                  <span class="ep-source-batch">{{ record.sourceBatch }}</span>
                </span>
              </div>
            </template>
            <template #audit="{ record }">
              <a-tag :color="auditMap[record.audit].color" size="small">{{ auditMap[record.audit].label }}</a-tag>
            </template>
            <template #deliver="{ record }">
              <a-tag :color="deliverMap[record.deliver].color" size="small">{{ deliverMap[record.deliver].label }}</a-tag>
            </template>
            <template #operations="{ record }">
              <div class="ep-ops">
                <a-button v-if="canCompile(record)" type="text" size="small" @click.stop="openEditor(record, 'edit')">编制</a-button>
                <a-button v-else-if="record.status === 'pending'" type="text" size="small" @click.stop="openAudit(record)">审核</a-button>
                <a-button type="text" size="small" @click.stop="openEditor(record, 'view')"><template #icon><icon-eye /></template>查看</a-button>
                <a-dropdown trigger="click" @select="(action) => onMore(record, action)">
                  <a-button type="text" size="small">
                    <template #icon><icon-drag-dot /></template>
                  </a-button>
                  <template #content>
                    <a-doption value="submit" :disabled="!canSubmit(record)">提交审核</a-doption>
                    <a-doption value="deliver" :disabled="!canDeliver(record)">交付确认</a-doption>
                    <a-doption value="version" :disabled="!canVersion(record)">新建版本</a-doption>
                  </template>
                </a-dropdown>
              </div>
            </template>
          </a-table>
          <div class="pro-table-footer">
            <div class="pro-table-note">注：数据为原型示意；方案状态覆盖草稿、待审核、已确认、已交付、执行中、已结束、已取消。</div>
          </div>
        </a-card>

        <a-modal
          v-if="submitVisible"
          :visible="true"
          title="提交审核"
          title-align="start"
          :width="520"
          :footer="false"
          unmount-on-close
          @cancel="submitVisible = false"
        >
          <a-descriptions :column="1" size="medium">
            <a-descriptions-item label="执行方案">{{ submitTarget ? submitTarget.name : '—' }}</a-descriptions-item>
            <a-descriptions-item label="当前版本">{{ submitTarget ? submitTarget.version : '—' }}</a-descriptions-item>
            <a-descriptions-item label="来源调度">{{ submitTarget ? submitTarget.sourceBatch : '—' }}</a-descriptions-item>
          </a-descriptions>
          <a-form layout="vertical" class="ep-modal-form">
            <a-form-item label="提交说明">
              <a-textarea v-model="submitNote" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="说明本次提交的调整内容（选填）" />
            </a-form-item>
          </a-form>
          <a-alert type="info" show-icon :closable="false">提交后版本进入待审核，审核通过前不可交付；审核期间不可覆盖本版本。</a-alert>
          <div class="ep-modal-footer">
            <a-button @click="submitVisible = false">取消</a-button>
            <a-button type="primary" @click="confirmSubmit">提交审核</a-button>
          </div>
        </a-modal>

        <a-modal
          v-if="deliverVisible"
          :visible="true"
          title="交付确认"
          title-align="start"
          :width="560"
          :footer="false"
          unmount-on-close
          @cancel="deliverVisible = false"
        >
          <a-form :model="deliverForm" layout="vertical">
            <a-form-item label="执行方案">
              <a-input :model-value="deliverTarget ? deliverTarget.name + ' · ' + deliverTarget.version : ''" disabled />
            </a-form-item>
            <a-form-item label="接收单位" required asterisk-position="end">
              <a-input v-model="deliverForm.unit" placeholder="填写接收执行的现场单位" />
            </a-form-item>
            <a-form-item label="交付说明">
              <a-textarea v-model="deliverForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录交付方式、接收人与注意事项（选填）" />
            </a-form-item>
          </a-form>
          <a-alert type="warning" show-icon :closable="false">
            交付仅为业务方案的人工交付，系统不向闸泵下发控制指令，不改变设备运行状态。
          </a-alert>
          <a-checkbox v-model="deliverForm.agree" class="ep-modal-check">
            我已知悉本次交付为业务方案人工交付，不触发设备远程控制
          </a-checkbox>
          <div class="ep-modal-footer">
            <a-button @click="deliverVisible = false">取消</a-button>
            <a-button type="primary" :disabled="!deliverForm.agree" @click="confirmDeliver">确认交付</a-button>
          </div>
        </a-modal>

        <a-modal
          v-if="versionVisible"
          :visible="true"
          title="新建版本"
          title-align="start"
          :width="520"
          :footer="false"
          unmount-on-close
          @cancel="versionVisible = false"
        >
          <a-descriptions :column="1" size="medium">
            <a-descriptions-item label="执行方案">{{ versionTarget ? versionTarget.name : '—' }}</a-descriptions-item>
            <a-descriptions-item label="当前版本">{{ versionTarget ? versionTarget.version : '—' }}（保留只读）</a-descriptions-item>
            <a-descriptions-item label="新版本号">{{ versionTarget ? nextVersion(versionTarget.version) : '—' }}</a-descriptions-item>
          </a-descriptions>
          <a-form layout="vertical" class="ep-modal-form">
            <a-form-item label="变更原因" required asterisk-position="end">
              <a-textarea v-model="versionReason" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="说明本次变更原因（必填）" />
            </a-form-item>
          </a-form>
          <a-alert type="info" show-icon :closable="false">已确认或已交付版本不可覆盖；新版本从草稿重新进入审核与交付。</a-alert>
          <div class="ep-modal-footer">
            <a-button @click="versionVisible = false">取消</a-button>
            <a-button type="primary" @click="confirmVersion">新建版本</a-button>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'simulation/execution-plans',
    title: '调度执行方案',
    pageComponent: ExecutionPlansPage,
    breadcrumb: true,
  })
})()
