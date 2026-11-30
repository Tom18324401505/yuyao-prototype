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

  const DEFAULT_MEMBERS = [
    { key: 'M1', name: '东排闸', type: '水闸', unit: '姚江流域水利工程管理站', owner: '陈工', action: '按计划逐级调整闸门开度' },
    { key: 'M2', name: '牟山湖闸', type: '水闸', unit: '牟山湖片水利站', owner: '李工', action: '分洪前完成闸门与启闭机检查' },
    { key: 'M3', name: '梁辉泵站', type: '泵站', unit: '城区排涝管理所', owner: '周工', action: '按计划排水流量开机运行' },
    { key: 'M4', name: '丈亭断面', type: '监测断面', unit: '余姚水文站', owner: '吴工', action: '逐时水位监测并反馈偏差' },
  ]

  const DEFAULT_POINTS = [
    { key: 'P1', time: '18:00', target: 3.10 },
    { key: 'P2', time: '20:00', target: 3.45 },
    { key: 'P3', time: '22:00', target: 3.80 },
    { key: 'P4', time: '00:00', target: 4.05 },
    { key: 'P5', time: '02:00', target: 4.10 },
    { key: 'P6', time: '04:00', target: 3.90 },
    { key: 'P7', time: '06:00', target: 3.60 },
    { key: 'P8', time: '08:00', target: 3.35 },
    { key: 'P9', time: '10:00', target: 3.20 },
  ]

  const DEFAULT_REQUIREMENTS = '1. 按批准的执行时段逐级调整闸门开度，单次调整幅度不超过 0.30 m；\n2. 泵站开机前确认上下游水位与拦污栅状态，运行中每 2 h 记录一次流量；\n3. 现场执行单位每阶段向调度值班主任反馈进展，出现偏差立即报告，不得自行扩大调度范围。'

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function buildPlan(overrides) {
    return Object.assign(
      {
        key: '',
        name: '',
        type: '闸群联合调度',
        sourceTask: '',
        sourceBatch: '',
        sourceScheme: '',
        resultVersion: 'R-20261108-0912',
        resultPeriod: '2026-11-08 08:00 — 2026-11-11 08:00（72h）',
        version: 'v1.0',
        status: 'draft',
        audit: 'none',
        deliver: 'undelivered',
        updatedAt: '2026-11-08 16:40',
        confirmedBy: '',
        confirmedAt: '',
        startTime: '2026-11-09 18:00',
        endTime: '2026-11-10 18:00',
        requirements: DEFAULT_REQUIREMENTS,
        members: clone(DEFAULT_MEMBERS),
        points: clone(DEFAULT_POINTS),
        changes: [
          { version: 'v1.0', time: '2026-11-08 16:40', type: '生成草稿', reason: '由推荐确认的模拟调度生成执行方案草稿', operator: '王立群' },
        ],
      },
      overrides
    )
  }

  const PLANS = {
    EP1: buildPlan({
      key: 'EP1',
      name: '姚江闸群联合调度执行方案',
      sourceTask: '姚江闸群联合调度模拟',
      sourceBatch: 'FB20261108001-01',
      sourceScheme: '联合调度方案 v2.3',
      version: 'v1.2',
      status: 'confirmed',
      audit: 'passed',
      deliver: 'undelivered',
      updatedAt: '2026-11-09 15:20',
      confirmedBy: '王立群',
      confirmedAt: '2026-11-09 15:02',
      changes: [
        { version: 'v1.2', time: '2026-11-09 15:02', type: '审核通过', reason: '执行时段与工程成员已核对，同意进入交付', operator: '张工' },
        { version: 'v1.2', time: '2026-11-09 10:30', type: '新建版本', reason: '按现场反馈调整梁辉泵站开机时段', operator: '王立群' },
        { version: 'v1.0', time: '2026-11-08 16:40', type: '生成草稿', reason: '由推荐确认的模拟调度生成执行方案草稿', operator: '王立群' },
      ],
    }),
    EP2: buildPlan({
      key: 'EP2',
      name: '姚江闸群联合调度执行方案（对比版）',
      sourceTask: '姚江闸群联合调度模拟',
      sourceBatch: 'FB20261108001-02',
      sourceScheme: '联合调度方案 v2.2',
      status: 'pending',
      audit: 'pending',
      updatedAt: '2026-11-09 09:05',
      changes: [
        { version: 'v1.0', time: '2026-11-09 09:05', type: '提交审核', reason: '按对比调度成果编制并提交审核', operator: '王立群' },
        { version: 'v1.0', time: '2026-11-08 17:10', type: '生成草稿', reason: '由推荐确认的模拟调度生成执行方案草稿', operator: '王立群' },
      ],
    }),
    EP3: buildPlan({
      key: 'EP3',
      name: '城区内河排涝执行方案',
      sourceTask: '城区内河排涝模拟',
      sourceBatch: 'FB20261107003-02',
      sourceScheme: '内河排涝方案 v1.1',
      version: 'v1.1',
      status: 'draft',
      audit: 'returned',
      updatedAt: '2026-11-08 16:40',
      changes: [
        { version: 'v1.1', time: '2026-11-08 16:40', type: '审核退回', reason: '补充泵站责任人与开机时段说明后重新提交', operator: '张工' },
        { version: 'v1.1', time: '2026-11-08 10:20', type: '新建版本', reason: '补充城区片工程成员', operator: '王立群' },
      ],
    }),
    EP4: buildPlan({
      key: 'EP4',
      name: '牟山湖分洪执行方案',
      sourceTask: '牟山湖分洪模拟',
      sourceBatch: 'FB20261105004-01',
      sourceScheme: '分洪运用方案 v1.0',
      type: '蓄滞洪区分洪',
      version: 'v2.0',
      status: 'delivered',
      audit: 'passed',
      deliver: 'delivered',
      updatedAt: '2026-11-06 10:35',
      confirmedBy: '王立群',
      confirmedAt: '2026-11-06 09:48',
      changes: [
        { version: 'v2.0', time: '2026-11-06 10:35', type: '交付', reason: '交付牟山湖片水利站现场执行（业务方案人工交付）', operator: '王立群' },
        { version: 'v2.0', time: '2026-11-06 09:48', type: '审核通过', reason: '分洪时段与工程成员已核对', operator: '张工' },
      ],
    }),
    EP5: buildPlan({
      key: 'EP5',
      name: '三江洪水演进执行方案',
      sourceTask: '三江洪水演进模拟',
      sourceBatch: 'FB20261108002-01',
      sourceScheme: '平原调度方案 v1.4',
      type: '洪水演进',
      status: 'executing',
      audit: 'passed',
      deliver: 'delivered',
      updatedAt: '2026-11-08 14:10',
      confirmedBy: '王立群',
      confirmedAt: '2026-11-08 13:40',
      changes: [
        { version: 'v1.0', time: '2026-11-08 14:10', type: '开始执行', reason: '现场按交付方案开始执行', operator: '陈工' },
        { version: 'v1.0', time: '2026-11-08 13:40', type: '审核通过', reason: '同意交付现场执行', operator: '张工' },
      ],
    }),
    EP6: buildPlan({
      key: 'EP6',
      name: '城区内河排涝执行方案（旧）',
      sourceTask: '城区内河排涝模拟',
      sourceBatch: 'FB20261107003-02',
      sourceScheme: '内河排涝方案 v1.1',
      version: 'v0.9',
      status: 'cancelled',
      audit: 'returned',
      updatedAt: '2026-10-28 11:02',
      changes: [
        { version: 'v0.9', time: '2026-10-28 11:02', type: '取消', reason: '汛情解除，方案取消', operator: '王立群' },
      ],
    }),
  }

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

  const ExecutionPlanEditorPage = {
    name: 'ExecutionPlanEditorPage',
    data() {
      const query = new URLSearchParams(window.location.search)
      const id = query.get('id') && PLANS[query.get('id')] ? query.get('id') : 'EP1'
      const mode = query.get('mode') || 'view'
      return {
        mode,
        statusMap: STATUS_MAP,
        auditMap: AUDIT_MAP,
        deliverMap: DELIVER_MAP,
        plan: clone(PLANS[id]),
        currentUser: AdminAuth.getUserInfo(),
        memberVisible: false,
        memberForm: [],
        newMember: { name: '', type: '水闸', unit: '', owner: '', action: '' },
        memberTypes: [
          { label: '水闸', value: '水闸' },
          { label: '泵站', value: '泵站' },
          { label: '水库', value: '水库' },
          { label: '监测断面', value: '监测断面' },
        ],
        auditVisible: false,
        auditForm: { result: 'pass', opinion: '' },
        deliverVisible: false,
        deliverForm: { unit: '姚江流域水利工程管理站', note: '', agree: false },
        versionVisible: false,
        versionReason: '',
        memberColumns: [
          { title: '成员工程', dataIndex: 'name', width: 150 },
          { title: '类型', dataIndex: 'type', width: 110 },
          { title: '责任单位', dataIndex: 'unit', minWidth: 200, slotName: 'unit' },
          { title: '责任人', dataIndex: 'owner', width: 130, slotName: 'owner' },
          { title: '计划操作', dataIndex: 'action', minWidth: 230, slotName: 'action' },
          { title: '操作', dataIndex: 'ops', width: 80, slotName: 'ops' },
        ],
        pointColumns: [
          { title: '时间', dataIndex: 'time', width: 160, slotName: 'time' },
          { title: '目标值', dataIndex: 'target', width: 180, slotName: 'target' },
          { title: '操作', dataIndex: 'ops', width: 90, slotName: 'ops' },
        ],
        changeColumns: [
          { title: '版本', dataIndex: 'version', width: 90 },
          { title: '时间', dataIndex: 'time', width: 165 },
          { title: '类型', dataIndex: 'type', width: 130, slotName: 'type' },
          { title: '变更原因 / 审核意见', dataIndex: 'reason', minWidth: 320 },
          { title: '操作人', dataIndex: 'operator', width: 110 },
        ],
      }
    },
    computed: {
      readonly() {
        if (this.mode === 'view') return true
        return ['pending', 'confirmed', 'delivered', 'executing', 'finished', 'cancelled'].indexOf(this.plan.status) >= 0
      },
      canSubmit() {
        return this.plan.status === 'draft'
      },
      canAudit() {
        return this.plan.status === 'pending'
      },
      canDeliver() {
        return this.plan.status === 'confirmed' && this.plan.audit === 'passed'
      },
      canVersion() {
        return ['confirmed', 'delivered', 'executing', 'finished', 'cancelled'].indexOf(this.plan.status) >= 0
      },
      confirmLockText() {
        if (this.plan.status === 'delivered') return '当前版本已交付，不可覆盖；如需调整须新建版本并填写变更原因。'
        if (this.plan.status === 'confirmed') return '当前版本已确认，不可覆盖；如需调整须新建版本并填写变更原因。'
        if (this.plan.status === 'executing') return '当前版本执行中，计划内容只读；如需调整须新建版本并履行审核。'
        return '当前版本不可覆盖；如需调整须新建版本并填写变更原因。'
      },
      planChart() {
        const points = this.plan.points.filter((p) => String(p.time || '').trim())
        if (!points.length) return null
        const values = points.map((p) => Number(p.target) || 0)
        let min = Math.min.apply(null, values)
        let max = Math.max.apply(null, values)
        if (max - min < 0.2) {
          min -= 0.1
          max += 0.1
        }
        const pad = (max - min) * 0.16
        min -= pad
        max += pad
        const left = 62
        const right = 742
        const top = 24
        const bottom = 228
        const step = points.length > 1 ? (right - left) / (points.length - 1) : 0
        const dots = points.map((p, i) => {
          const x = points.length > 1 ? left + step * i : (left + right) / 2
          const y = bottom - ((values[i] - min) / (max - min)) * (bottom - top)
          return { key: p.key, x: x.toFixed(1), y: y.toFixed(1), label: p.time, value: values[i] }
        })
        const yTicks = []
        for (let i = 0; i < 4; i += 1) {
          const value = min + ((max - min) / 3) * i
          const y = bottom - ((value - min) / (max - min)) * (bottom - top)
          yTicks.push({ y: y.toFixed(1), label: value.toFixed(2) })
        }
        return {
          dots,
          line: dots.map((d) => d.x + ',' + d.y).join(' '),
          yTicks,
        }
      },
    },
    mounted() {
      if (this.mode === 'audit' && this.canAudit) {
        this.openAudit()
      }
    },
    methods: {
      nextVersion,
      goList() {
        window.location.href = './execution-plans.html'
      },
      openMemberModal() {
        if (this.readonly) {
          ArcoVue.Message.warning(this.confirmLockText)
          return
        }
        this.memberForm = clone(this.plan.members)
        this.newMember = { name: '', type: '水闸', unit: '', owner: '', action: '' }
        this.memberVisible = true
      },
      addMemberRow() {
        const row = this.newMember
        if (!String(row.name || '').trim()) {
          ArcoVue.Message.warning('请填写成员工程名称')
          return
        }
        if (!String(row.unit || '').trim() || !String(row.owner || '').trim()) {
          ArcoVue.Message.warning('请填写责任单位与责任人')
          return
        }
        this.memberForm.push({
          key: 'M' + Date.now(),
          name: String(row.name).trim(),
          type: row.type,
          unit: String(row.unit).trim(),
          owner: String(row.owner).trim(),
          action: String(row.action || '').trim(),
        })
        this.newMember = { name: '', type: '水闸', unit: '', owner: '', action: '' }
      },
      removeMemberRow(index) {
        this.memberForm.splice(index, 1)
      },
      saveMembers() {
        this.plan.members = clone(this.memberForm)
        this.memberVisible = false
        this.plan.updatedAt = nowString()
        ArcoVue.Message.success('工程成员已更新（示意）')
      },
      addPoint() {
        if (this.readonly) return
        this.plan.points.push({ key: 'P' + Date.now(), time: '', target: 0 })
      },
      removePoint(index) {
        if (this.readonly) return
        this.plan.points.splice(index, 1)
      },
      submitForAudit() {
        if (!this.canSubmit) {
          ArcoVue.Message.warning('当前状态不可提交审核')
          return
        }
        ArcoVue.Modal.confirm({
          simple: true,
          titleAlign: 'start',
          width: 420,
          title: '提交审核',
          content: '提交后当前版本进入待审核，审核通过前不可交付；审核期间不可覆盖本版本。',
          okText: '提交审核',
          cancelText: '取消',
          onOk: () => {
            this.plan.status = 'pending'
            this.plan.audit = 'pending'
            this.plan.updatedAt = nowString()
            this.plan.changes.unshift({
              version: this.plan.version,
              time: nowString(),
              type: '提交审核',
              reason: '提交现场执行方案审核',
              operator: this.currentUser.name,
            })
            ArcoVue.Message.success('已提交审核（示意）')
          },
        })
      },
      openAudit() {
        if (!this.canAudit) {
          ArcoVue.Message.warning('仅待审核方案可执行审核操作')
          return
        }
        this.auditForm = { result: 'pass', opinion: '' }
        this.auditVisible = true
      },
      submitAudit() {
        if (this.auditForm.result === 'return' && !String(this.auditForm.opinion || '').trim()) {
          ArcoVue.Message.warning('退回时必须填写审核意见')
          return
        }
        const pass = this.auditForm.result === 'pass'
        this.plan.audit = pass ? 'passed' : 'returned'
        this.plan.status = pass ? 'confirmed' : 'draft'
        this.plan.updatedAt = nowString()
        if (pass) {
          this.plan.confirmedBy = this.currentUser.name
          this.plan.confirmedAt = nowString()
        }
        this.plan.changes.unshift({
          version: this.plan.version,
          time: nowString(),
          type: pass ? '审核通过' : '审核退回',
          reason: String(this.auditForm.opinion || '').trim() || (pass ? '同意方案内容' : '退回修改'),
          operator: this.currentUser.name,
        })
        this.auditVisible = false
        ArcoVue.Message.success(pass ? '审核通过（示意）；方案已确认但尚未交付' : '已退回修改（示意）')
      },
      openDeliver() {
        if (!this.canDeliver) {
          ArcoVue.Message.warning('仅审核通过的已确认方案可交付')
          return
        }
        this.deliverForm = { unit: '姚江流域水利工程管理站', note: '', agree: false }
        this.deliverVisible = true
      },
      confirmDeliver() {
        if (!String(this.deliverForm.unit || '').trim()) {
          ArcoVue.Message.warning('请填写接收单位')
          return
        }
        if (!this.deliverForm.agree) {
          ArcoVue.Message.warning('请先确认交付范围与业务性质')
          return
        }
        this.plan.status = 'delivered'
        this.plan.deliver = 'delivered'
        this.plan.updatedAt = nowString()
        this.plan.changes.unshift({
          version: this.plan.version,
          time: nowString(),
          type: '交付',
          reason: '交付 ' + this.deliverForm.unit + ' 现场执行（业务方案人工交付，不触发设备控制）',
          operator: this.currentUser.name,
        })
        this.deliverVisible = false
        ArcoVue.Message.success('已完成业务方案人工交付（示意），不触发闸泵远程控制')
      },
      openVersion() {
        if (!this.canVersion) {
          ArcoVue.Message.warning('当前状态不可新建版本')
          return
        }
        this.versionReason = ''
        this.versionVisible = true
      },
      confirmVersion() {
        if (!String(this.versionReason || '').trim()) {
          ArcoVue.Message.warning('新建版本必须填写变更原因')
          return
        }
        const from = this.plan.version
        const to = nextVersion(from)
        this.plan.version = to
        this.plan.status = 'draft'
        this.plan.audit = 'none'
        this.plan.deliver = 'undelivered'
        this.plan.updatedAt = nowString()
        this.plan.changes.unshift({
          version: to,
          time: nowString(),
          type: '新建版本',
          reason: String(this.versionReason).trim(),
          operator: this.currentUser.name,
        })
        this.versionVisible = false
        ArcoVue.Message.success('已从 ' + from + ' 新建版本 ' + to + '（示意），原版本保留只读')
      },
    },
    template: `
      <div class="epe-page">
        <div class="epe-topbar">
          <a-button @click="goList">
            <template #icon><icon-left /></template>返回执行方案
          </a-button>
          <a-space>
            <a-button v-if="canSubmit" type="primary" @click="submitForAudit">提交审核</a-button>
            <a-button v-if="canAudit" type="primary" @click="openAudit">审核</a-button>
            <a-button v-if="canDeliver" type="primary" status="success" @click="openDeliver">交付确认</a-button>
            <a-button v-if="canVersion" @click="openVersion">新建版本</a-button>
          </a-space>
        </div>

        <a-card class="general-card pro-page-card epe-state-card">
          <div class="epe-state-head">
            <div class="epe-state-title">
              <span class="epe-plan-name">{{ plan.name }}</span>
              <a-tag color="arcoblue" size="small">{{ plan.type }}</a-tag>
            </div>
            <a-space>
              <a-tag :color="statusMap[plan.status].color">{{ statusMap[plan.status].label }}</a-tag>
              <a-tag :color="auditMap[plan.audit].color">{{ auditMap[plan.audit].label }}</a-tag>
              <a-tag :color="deliverMap[plan.deliver].color">{{ deliverMap[plan.deliver].label }}</a-tag>
            </a-space>
          </div>
          <div class="epe-state-bar">
            <div class="epe-state-item">
              <span class="epe-state-label">当前版本</span>
              <span class="epe-state-value">{{ plan.version }}</span>
            </div>
            <div class="epe-state-item">
              <span class="epe-state-label">方案状态</span>
              <span class="epe-state-value">{{ statusMap[plan.status].label }}</span>
            </div>
            <div class="epe-state-item">
              <span class="epe-state-label">审核状态</span>
              <span class="epe-state-value">{{ auditMap[plan.audit].label }}</span>
            </div>
            <div class="epe-state-item">
              <span class="epe-state-label">交付状态</span>
              <span class="epe-state-value">{{ deliverMap[plan.deliver].label }}</span>
            </div>
            <div class="epe-state-item">
              <span class="epe-state-label">最后更新</span>
              <span class="epe-state-value">{{ plan.updatedAt }}</span>
            </div>
          </div>
          <a-alert v-if="readonly" type="warning" show-icon :closable="false" class="epe-alert">
            {{ confirmLockText }} 交付仅为业务方案人工交付，不触发闸泵远程控制。
          </a-alert>
          <a-alert v-else type="info" show-icon :closable="false" class="epe-alert">
            草稿可调整；提交后进入待审核，审核通过并确认后方可交付。状态覆盖：草稿 / 待审核 / 已确认 / 已交付 / 执行中 / 已结束 / 已取消。
          </a-alert>
        </a-card>

        <a-card class="general-card epe-source-card">
          <div class="epe-card-head">
            <span class="epe-card-title">来源调度与成果</span>
            <span class="epe-card-meta">来源调度只读，不随方案版本改写</span>
          </div>
          <a-descriptions :column="3" size="medium">
            <a-descriptions-item label="来源模拟任务">{{ plan.sourceTask }}</a-descriptions-item>
            <a-descriptions-item label="来源调度">{{ plan.sourceBatch }}</a-descriptions-item>
            <a-descriptions-item label="来源方案版本">{{ plan.sourceScheme }}</a-descriptions-item>
            <a-descriptions-item label="成果版本">{{ plan.resultVersion }}</a-descriptions-item>
            <a-descriptions-item label="成果时段">{{ plan.resultPeriod }}</a-descriptions-item>
            <a-descriptions-item label="推荐确认">
              {{ plan.confirmedBy ? plan.confirmedBy + ' · ' + plan.confirmedAt : '未记录' }}
            </a-descriptions-item>
          </a-descriptions>
          <p class="epe-note">注：推荐确认仅代表用户选定调度，不等于本执行方案已审核或已交付。</p>
        </a-card>

        <a-card class="general-card epe-time-card">
          <div class="epe-card-head">
            <span class="epe-card-title">执行时段与工程成员</span>
            <a-button size="small" :disabled="readonly" @click="openMemberModal">
              <template #icon><icon-settings /></template>成员调整
            </a-button>
          </div>
          <div class="epe-time-row">
            <span class="epe-time-label">执行时段</span>
            <a-input v-model="plan.startTime" :disabled="readonly" class="epe-time-input" />
            <span class="epe-time-sep">至</span>
            <a-input v-model="plan.endTime" :disabled="readonly" class="epe-time-input" />
            <span class="epe-time-hint">按现场可执行时间填写，调整不改变来源成果时段</span>
          </div>
          <a-table
            :columns="memberColumns"
            :data="plan.members"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 980 }"
            row-key="key"
          >
            <template #unit="{ record }">
              <a-input v-model="record.unit" :disabled="readonly" size="small" />
            </template>
            <template #owner="{ record }">
              <a-input v-model="record.owner" :disabled="readonly" size="small" />
            </template>
            <template #action="{ record }">
              <a-input v-model="record.action" :disabled="readonly" size="small" />
            </template>
            <template #ops="{ record, rowIndex }">
              <a-button type="text" size="small" status="danger" :disabled="readonly" @click="plan.members.splice(rowIndex, 1)">移除</a-button>
            </template>
          </a-table>
          <p class="epe-note">工程成员可增减，责任单位与责任人必填；临时新增工程需在执行阶段说明原因。</p>
        </a-card>

        <a-card class="general-card epe-point-card">
          <div class="epe-card-head">
            <span class="epe-card-title">计划过程线编辑</span>
            <div class="epe-card-actions">
              <span class="epe-card-meta">单位：m（水位）/ m³/s（流量），按成员工程记录</span>
              <a-button size="small" :disabled="readonly" @click="addPoint">
                <template #icon><icon-plus /></template>添加节点
              </a-button>
            </div>
          </div>
          <a-row :gutter="16">
            <a-col :xs="24" :lg="10">
              <a-table
                :columns="pointColumns"
                :data="plan.points"
                :bordered="false"
                :pagination="false"
                row-key="key"
              >
                <template #time="{ record }">
                  <a-input v-model="record.time" :disabled="readonly" size="small" placeholder="HH:mm" />
                </template>
                <template #target="{ record }">
                  <a-input-number v-model="record.target" :disabled="readonly" :precision="2" size="small" style="width: 100%" />
                </template>
                <template #ops="{ rowIndex }">
                  <a-button type="text" size="small" status="danger" :disabled="readonly" @click="removePoint(rowIndex)"><template #icon><icon-delete /></template>删除</a-button>
                </template>
              </a-table>
            </a-col>
            <a-col :xs="24" :lg="14">
              <div v-if="planChart" class="epe-chart-wrap">
                <svg class="epe-chart-svg" viewBox="0 0 780 260" role="img" aria-label="计划过程线预览">
                  <line x1="62" y1="228" x2="742" y2="228" class="epe-axis" />
                  <line x1="62" y1="24" x2="62" y2="228" class="epe-axis" />
                  <line v-for="(tick, i) in planChart.yTicks" :key="'gy' + i" x1="62" :y1="tick.y" x2="742" :y2="tick.y" class="epe-grid" />
                  <polyline :points="planChart.line" class="epe-line" />
                  <circle v-for="dot in planChart.dots" :key="'dp' + dot.key" :cx="dot.x" :cy="dot.y" r="3.5" class="epe-point" />
                  <text v-for="(tick, i) in planChart.yTicks" :key="'yt' + i" x="54" :y="Number(tick.y) + 4" class="epe-tick-text" text-anchor="end">{{ tick.label }}</text>
                  <text v-for="dot in planChart.dots" :key="'xl' + dot.key" :x="dot.x" y="248" class="epe-tick-text" text-anchor="middle">{{ dot.label }}</text>
                  <text x="16" y="130" class="epe-axis-text" text-anchor="middle" transform="rotate(-90 16 130)">目标值</text>
                  <text x="402" y="256" class="epe-axis-text" text-anchor="middle">执行时间</text>
                </svg>
              </div>
              <a-empty v-else description="暂无过程线节点" />
            </a-col>
          </a-row>
          <p class="epe-note">调整时间与目标值后预览即时更新；过程线仅描述计划，不代表已下发设备指令。</p>
        </a-card>

        <a-card class="general-card epe-req-card">
          <div class="epe-card-head">
            <span class="epe-card-title">执行要求</span>
            <span class="epe-card-meta">随版本保存，审核与交付时一并确认</span>
          </div>
          <a-textarea v-model="plan.requirements" :disabled="readonly" :auto-size="{ minRows: 4, maxRows: 8 }" placeholder="填写现场执行要求、反馈机制与安全注意事项" />
        </a-card>

        <a-card class="general-card epe-change-card">
          <div class="epe-card-head">
            <span class="epe-card-title">审核 / 确认 / 交付与变更记录</span>
            <a-space>
              <a-button v-if="canSubmit" size="small" type="primary" @click="submitForAudit">提交审核</a-button>
              <a-button v-if="canAudit" size="small" type="primary" @click="openAudit">审核意见</a-button>
              <a-button v-if="canDeliver" size="small" status="success" @click="openDeliver">交付确认</a-button>
              <a-button v-if="canVersion" size="small" @click="openVersion">新建版本</a-button>
            </a-space>
          </div>
          <a-table
            :columns="changeColumns"
            :data="plan.changes"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 900 }"
            :row-key="(record) => record.version + '|' + record.time + '|' + record.type"
          >
            <template #type="{ record }">
              <a-tag :color="record.type === '审核通过' ? 'green' : (record.type === '审核退回' ? 'red' : (record.type === '交付' ? 'arcoblue' : 'gray'))" size="small">{{ record.type }}</a-tag>
            </template>
          </a-table>
          <p class="epe-note">已确认或已交付版本不可覆盖，修改必须新建版本并填写变更原因；交付不代表远程控制闸泵。</p>
        </a-card>

        <a-modal
          v-if="memberVisible"
          :visible="true"
          title="成员调整"
          title-align="start"
          :width="920"
          :footer="false"
          unmount-on-close
          @cancel="memberVisible = false"
        >
          <a-table
            :columns="memberColumns"
            :data="memberForm"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 860 }"
            row-key="key"
          >
            <template #unit="{ record }">
              <a-input v-model="record.unit" size="small" />
            </template>
            <template #owner="{ record }">
              <a-input v-model="record.owner" size="small" />
            </template>
            <template #action="{ record }">
              <a-input v-model="record.action" size="small" />
            </template>
            <template #ops="{ rowIndex }">
              <a-button type="text" size="small" status="danger" @click="removeMemberRow(rowIndex)">移除</a-button>
            </template>
          </a-table>

          <div class="epe-add-member">
            <div class="epe-add-member-title">新增成员工程</div>
            <a-row :gutter="12">
              <a-col :xs="24" :sm="6">
                <a-input v-model="newMember.name" placeholder="工程名称" />
              </a-col>
              <a-col :xs="24" :sm="4">
                <a-select v-model="newMember.type" :options="memberTypes" />
              </a-col>
              <a-col :xs="24" :sm="6">
                <a-input v-model="newMember.unit" placeholder="责任单位" />
              </a-col>
              <a-col :xs="24" :sm="4">
                <a-input v-model="newMember.owner" placeholder="责任人" />
              </a-col>
              <a-col :xs="24" :sm="4">
                <a-button type="outline" long @click="addMemberRow">添加</a-button>
              </a-col>
            </a-row>
            <a-input v-model="newMember.action" placeholder="计划操作（选填）" class="epe-add-member-action" />
          </div>

          <div class="epe-modal-footer">
            <a-button @click="memberVisible = false">取消</a-button>
            <a-button type="primary" @click="saveMembers">保存成员</a-button>
          </div>
        </a-modal>

        <a-modal
          v-if="auditVisible"
          :visible="true"
          title="审核意见"
          title-align="start"
          :width="560"
          :footer="false"
          unmount-on-close
          @cancel="auditVisible = false"
        >
          <a-descriptions :column="2" size="medium" class="epe-modal-desc">
            <a-descriptions-item label="执行方案">{{ plan.name }}</a-descriptions-item>
            <a-descriptions-item label="版本">{{ plan.version }}</a-descriptions-item>
          </a-descriptions>
          <a-form :model="auditForm" layout="vertical">
            <a-form-item label="审核结果" required asterisk-position="end">
              <a-radio-group v-model="auditForm.result">
                <a-radio value="pass">通过</a-radio>
                <a-radio value="return">退回</a-radio>
              </a-radio-group>
            </a-form-item>
            <a-form-item :label="auditForm.result === 'return' ? '审核意见（必填）' : '审核意见'">
              <a-textarea v-model="auditForm.opinion" :auto-size="{ minRows: 3, maxRows: 6 }" placeholder="记录审核意见与修改要求" />
            </a-form-item>
          </a-form>
          <a-alert type="info" show-icon :closable="false">审核通过后方案进入已确认状态；确认不等于交付，仍需单独执行交付确认。</a-alert>
          <div class="epe-modal-footer">
            <a-button @click="auditVisible = false">取消</a-button>
            <a-button type="primary" @click="submitAudit">{{ auditForm.result === 'pass' ? '通过并确认' : '退回修改' }}</a-button>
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
          <a-descriptions :column="2" size="medium" class="epe-modal-desc">
            <a-descriptions-item label="执行方案">{{ plan.name }}</a-descriptions-item>
            <a-descriptions-item label="版本">{{ plan.version }}</a-descriptions-item>
          </a-descriptions>
          <a-form :model="deliverForm" layout="vertical">
            <a-form-item label="接收单位" required asterisk-position="end">
              <a-input v-model="deliverForm.unit" placeholder="填写接收执行的现场单位" />
            </a-form-item>
            <a-form-item label="交付说明">
              <a-textarea v-model="deliverForm.note" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录交付方式、接收人与注意事项（选填）" />
            </a-form-item>
          </a-form>
          <a-alert type="warning" show-icon :closable="false">
            交付仅为业务方案的人工交付，不向闸泵下发控制指令，不改变设备运行状态。
          </a-alert>
          <a-checkbox v-model="deliverForm.agree" class="epe-modal-check">
            我已知悉本次交付为业务方案人工交付，不触发设备远程控制
          </a-checkbox>
          <div class="epe-modal-footer">
            <a-button @click="deliverVisible = false">取消</a-button>
            <a-button type="primary" status="success" :disabled="!deliverForm.agree" @click="confirmDeliver">确认交付</a-button>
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
          <a-descriptions :column="1" size="medium" class="epe-modal-desc">
            <a-descriptions-item label="当前版本">{{ plan.version }}（保留只读）</a-descriptions-item>
            <a-descriptions-item label="新版本号">{{ nextVersion(plan.version) }}</a-descriptions-item>
          </a-descriptions>
          <a-form layout="vertical">
            <a-form-item label="变更原因" required asterisk-position="end">
              <a-textarea v-model="versionReason" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="说明本次变更原因（必填）" />
            </a-form-item>
          </a-form>
          <a-alert type="info" show-icon :closable="false">新版本从草稿重新进入审核与交付；已确认或已交付版本不被覆盖。</a-alert>
          <div class="epe-modal-footer">
            <a-button @click="versionVisible = false">取消</a-button>
            <a-button type="primary" @click="confirmVersion">新建版本</a-button>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'simulation/execution-plan-editor',
    title: '执行方案编制与审核',
    pageComponent: ExecutionPlanEditorPage,
    breadcrumb: true,
  })
})()
