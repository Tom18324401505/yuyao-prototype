;(function () {
  const ROLE_MAP = {
    baseline: { label: '基准', color: 'arcoblue' },
    compare: { label: '对比', color: 'gray' },
    candidate: { label: '推荐候选', color: 'green' },
  }

  // 原型示意：来源任务与纳入调度（比较名称 / 角色 / 排序）
  const TASKS = {
    S1: {
      key: 'S1',
      name: '姚江闸群联合调度模拟',
      sourceName: '姚江水库 72h 入库洪水预报',
      sourceNo: 'FB20261108001',
      sourceType: '水库',
      stage: '洪水中期',
      scope: '姚江水库库区 · 未来 72h',
      createdAt: '2026-11-08 10:05',
      batches: [
        { key: 'B1', batchNo: 'FB20261108001-01', schemeVersion: '联合调度方案 v2.3', finishTime: '2026-11-08 09:12', alias: '方案 v2.3', role: 'baseline', sort: 1, periodHours: 72, missingMetrics: [] },
        { key: 'B2', batchNo: 'FB20261108001-02', schemeVersion: '联合调度方案 v2.2', finishTime: '2026-11-08 10:40', alias: '方案 v2.2', role: 'candidate', sort: 2, periodHours: 72, missingMetrics: [] },
        { key: 'B3', batchNo: 'FB20261108001-03', schemeVersion: '联合调度方案 v2.1', finishTime: '2026-11-07 21:05', alias: '方案 v2.1', role: 'compare', sort: 3, periodHours: 48, missingMetrics: ['inundation', 'gateOps'] },
      ],
    },
    S3: {
      key: 'S3',
      name: '城区内河排涝模拟',
      sourceName: '城区内河滚动预报',
      sourceNo: 'FB20261107003',
      sourceType: '平原',
      stage: '洪水后期',
      scope: '城区内河片 · 滚动 24h',
      createdAt: '2026-11-08 07:10',
      batches: [
        { key: 'C1', batchNo: 'FB20261107003-02', schemeVersion: '内河排涝方案 v1.1', finishTime: '2026-11-07 16:40', alias: '排涝 v1.1', role: 'baseline', sort: 1, periodHours: 72, missingMetrics: [] },
        { key: 'C2', batchNo: 'FB20261107003-03', schemeVersion: '内河排涝方案 v1.2', finishTime: '2026-11-07 19:30', alias: '排涝 v1.2', role: 'candidate', sort: 2, periodHours: 72, missingMetrics: [] },
      ],
    },
  }

  // 指标口径为原型示意：公式 / 阈值 / 评价方向待 V-08 确认
  const METRIC_DEFS = [
    { key: 'peakLevel', name: '最高控制水位', unit: 'm', rule: '时段最高水位', direction: 'low', configured: true, requiresFullPeriod: false, values: [5.42, 5.38, 5.51] },
    { key: 'peakFlow', name: '最大下泄流量', unit: 'm³/s', rule: '时段最大下泄流量', direction: 'low', configured: false, requiresFullPeriod: false, values: [412, 398, 436] },
    { key: 'peakTime', name: '峰现时间', unit: 'h', rule: '自起涨起算', direction: 'none', configured: false, requiresFullPeriod: false, values: [26, 27, 24] },
    { key: 'overLimit', name: '超汛限水位历时', unit: 'h', rule: '逐时水位高于汛限的累计时长', direction: 'low', configured: true, requiresFullPeriod: true, values: [12.5, 11.0, 14.0] },
    { key: 'inundation', name: '最大淹没面积', unit: 'km²', rule: '淹没范围成果统计', direction: 'low', configured: false, requiresFullPeriod: true, values: [8.6, 8.1, 8.9] },
    { key: 'gateOps', name: '闸泵启闭次数', unit: '次', rule: '工程运行过程统计', direction: 'low', configured: false, requiresFullPeriod: false, values: [18, 16, 21] },
  ]

  // 过程线示意数据：按工程 / 断面分组，调度仅做固定偏移
  const OBJECTS = {
    engineering: [
      { key: 'dp-gate', name: '东排闸 · 闸上水位', unit: 'm', axis: '水位（m）', base: [3.05, 3.28, 3.56, 3.82, 4.01, 4.12, 4.06, 3.94, 3.80, 3.66, 3.52, 3.40, 3.30] },
      { key: 'ms-gate', name: '牟山湖闸 · 闸上水位', unit: 'm', axis: '水位（m）', base: [2.62, 2.75, 2.92, 3.10, 3.22, 3.28, 3.24, 3.16, 3.06, 2.96, 2.88, 2.80, 2.74] },
      { key: 'lh-pump', name: '梁辉泵站 · 排水流量', unit: 'm³/s', axis: '流量（m³/s）', base: [12, 18, 26, 34, 40, 42, 38, 32, 26, 20, 16, 14, 12] },
    ],
    section: [
      { key: 'yaojiang', name: '姚江城区断面 · 水位', unit: 'm', axis: '水位（m）', base: [2.86, 3.02, 3.24, 3.48, 3.66, 3.74, 3.70, 3.58, 3.44, 3.30, 3.18, 3.08, 3.00] },
      { key: 'zhangting', name: '丈亭断面 · 水位', unit: 'm', axis: '水位（m）', base: [2.42, 2.56, 2.74, 2.94, 3.10, 3.18, 3.14, 3.04, 2.92, 2.80, 2.70, 2.62, 2.56] },
    ],
  }

  const TIME_TICKS = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72]

  function nowString() {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return (
      d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes())
    )
  }

  const SimulationComparisonPage = {
    name: 'SimulationComparisonPage',
    data() {
      const query = new URLSearchParams(window.location.search)
      const taskKey = TASKS[query.get('task')] ? query.get('task') : 'S1'
      const task = JSON.parse(JSON.stringify(TASKS[taskKey]))
      return {
        task,
        roleMap: ROLE_MAP,
        roleOptions: [
          { label: '基准', value: 'baseline' },
          { label: '对比', value: 'compare' },
          { label: '推荐候选', value: 'candidate' },
        ],
        pickedKeys: task.batches.map((b) => b.key),
        metricConfig: METRIC_DEFS.reduce((map, def) => {
          map[def.key] = { configured: def.configured, direction: def.direction, threshold: '' }
          return map
        }, {}),
        metricConfigVisible: false,
        metricForm: [],
        objectType: 'engineering',
        objectKey: 'dp-gate',
        conclusion: { overall: '', advantage: '', risk: '', limit: '', reason: '' },
        userChoice: '',
        confirmVisible: false,
        confirmAgree: false,
        confirmRecord: null,
        currentUser: AdminAuth.getUserInfo(),
        batchColumns: [
          { title: '纳入', dataIndex: 'picked', width: 70, slotName: 'picked' },
          { title: '调度号', dataIndex: 'batchNo', width: 180 },
          { title: '方案版本', dataIndex: 'schemeVersion', width: 170 },
          { title: '计算完成', dataIndex: 'finishTime', width: 165 },
          { title: '成果时段', dataIndex: 'periodHours', width: 100, slotName: 'period' },
          { title: '比较名称', dataIndex: 'alias', width: 150 },
          { title: '角色', dataIndex: 'role', width: 150, slotName: 'role' },
          { title: '排序', dataIndex: 'sort', width: 100, slotName: 'sort' },
        ],
      }
    },
    computed: {
      pickedBatches() {
        return this.task.batches
          .filter((b) => this.pickedKeys.indexOf(b.key) >= 0)
          .slice()
          .sort((a, b) => a.sort - b.sort)
      },
      comparisonReady() {
        return this.pickedBatches.length >= 2
      },
      maxPeriod() {
        return Math.max.apply(null, this.task.batches.map((b) => b.periodHours))
      },
      checkItems() {
        if (!this.pickedBatches.length) return []
        const shortBatches = this.pickedBatches.filter((b) => b.periodHours < this.maxPeriod)
        return [
          { label: '同任务', ok: true, note: this.task.sourceNo },
          { label: '同阶段', ok: true, note: this.task.stage },
          {
            label: '同对象',
            ok: true,
            note: '水库工程 + 下游控制断面',
          },
          {
            label: '同时段',
            ok: shortBatches.length === 0,
            note: shortBatches.length
              ? shortBatches.map((b) => b.alias + ' ' + b.periodHours + 'h').join('、') + '，其余 ' + this.maxPeriod + 'h'
              : '均为 ' + this.maxPeriod + 'h',
          },
          { label: '同单位', ok: true, note: '按指标统一单位换算' },
        ]
      },
      hasPeriodWarning() {
        return this.checkItems.some((c) => c.label === '同时段' && !c.ok)
      },
      metricColumns() {
        const cols = [
          { title: '指标', dataIndex: 'name', width: 150, fixed: 'left' },
          { title: '单位', dataIndex: 'unit', width: 76 },
          { title: '口径与方向', dataIndex: 'rule', minWidth: 190 },
        ]
        this.pickedBatches.forEach((b) => {
          cols.push({
            title: b.alias + ' · ' + b.batchNo,
            dataIndex: 'v_' + b.key,
            width: 172,
            slotName: 'metricValue',
          })
        })
        cols.push({ title: '系统比较提示', dataIndex: 'result', minWidth: 240, slotName: 'metricResult' })
        return cols
      },
      metricRows() {
        return METRIC_DEFS.map((def) => {
          const cfg = this.metricConfig[def.key] || {}
          const cells = {}
          this.pickedBatches.forEach((b) => {
            const index = this.task.batches.findIndex((x) => x.key === b.key)
            const comparable = this.isComparable(def, b)
            const value = index >= 0 ? def.values[index] : null
            cells[b.key] = {
              value: comparable ? value : null,
              comparable,
              text: comparable ? this.formatMetricValue(value, def.unit) : '不可比',
            }
          })
          return {
            key: def.key,
            name: def.name,
            unit: def.unit,
            rule: def.rule + (cfg.direction === 'low' ? '（越低越优）' : (cfg.direction === 'high' ? '（越高越优）' : '（不设优劣方向）')),
            cells,
            result: this.evaluateMetric(def, cells, cfg),
          }
        })
      },
      objectGroups() {
        return [
          { label: '工程', value: 'engineering' },
          { label: '断面', value: 'section' },
        ]
      },
      objectOptions() {
        return (OBJECTS[this.objectType] || []).map((o) => ({ label: o.name, value: o.key }))
      },
      currentObject() {
        return (OBJECTS[this.objectType] || []).find((o) => o.key === this.objectKey) || null
      },
      chart() {
        const obj = this.currentObject
        if (!obj || !this.pickedBatches.length) return null
        const batches = this.pickedBatches
        const isLevel = obj.unit === 'm'
        const series = batches.map((b, i) => {
          const values = obj.base.map((v) => {
            if (isLevel) {
              const delta = [-0.06, 0.02, 0.09, 0.05][i % 4]
              return Math.round((v + delta) * 100) / 100
            }
            const factor = [1, 0.96, 1.05, 1.02][i % 4]
            return Math.round(v * factor)
          })
          return { key: b.key, name: b.alias, colorClass: 'sc-line--' + (i % 4), values }
        })
        let min = Infinity
        let max = -Infinity
        series.forEach((s) => s.values.forEach((v) => {
          if (v < min) min = v
          if (v > max) max = v
        }))
        const pad = Math.max((max - min) * 0.18, isLevel ? 0.12 : 2)
        min -= pad
        max += pad
        const left = 66
        const right = 748
        const top = 24
        const bottom = 252
        const xOf = (t) => left + (t / 72) * (right - left)
        const yOf = (v) => bottom - ((v - min) / (max - min)) * (bottom - top)
        const lines = series.map((s) => ({
          key: s.key,
          name: s.name,
          colorClass: s.colorClass,
          points: s.values.map((v, i) => xOf(TIME_TICKS[i]).toFixed(1) + ',' + yOf(v).toFixed(1)).join(' '),
        }))
        const yTicks = []
        for (let i = 0; i < 5; i += 1) {
          const value = min + ((max - min) / 4) * i
          yTicks.push({ y: yOf(value).toFixed(1), label: isLevel ? value.toFixed(2) : String(Math.round(value)) })
        }
        return {
          lines,
          yTicks,
          xTicks: TIME_TICKS.filter((t, i) => i % 2 === 0).map((t) => ({ x: xOf(t).toFixed(1), label: String(t) })),
          yAxisLabel: obj.axis,
          xAxisLabel: '时间（h，自洪水起涨）',
          objectName: obj.name,
          unitNote: '统一时间轴 0—72 h；纵轴单位 ' + obj.unit + '；缺口不补 0，缺失调度以不可比标识。',
        }
      },
      systemSuggestion() {
        const configured = this.metricRows.filter((r) => this.metricConfig[r.key].configured)
        if (!configured.length) {
          return '当前未配置任何指标口径，系统不自动判最优；仅展示同口径数值供人工判断。'
        }
        const parts = configured.map((r) => {
          if (r.result.bestKey) {
            const hit = this.pickedBatches.find((b) => b.key === r.result.bestKey)
            return r.name + '：' + (hit ? hit.alias : r.result.bestKey) + ' 较优'
          }
          return r.name + '：' + r.result.text
        })
        return '系统建议（仅基于已配置口径）：' + parts.join('；') + '。其余指标口径未配置，系统不作优劣判断。'
      },
      chosenBatch() {
        return this.pickedBatches.find((b) => b.key === this.userChoice) || null
      },
    },
    watch: {
      objectType() {
        const list = OBJECTS[this.objectType] || []
        if (list.length && !list.some((o) => o.key === this.objectKey)) {
          this.objectKey = list[0].key
        }
      },
    },
    methods: {
      isPicked(key) {
        return this.pickedKeys.indexOf(key) >= 0
      },
      togglePick(key, checked) {
        if (checked) {
          if (this.pickedKeys.indexOf(key) < 0) this.pickedKeys.push(key)
        } else {
          this.pickedKeys = this.pickedKeys.filter((k) => k !== key)
          if (this.userChoice === key) this.userChoice = ''
        }
      },
      isComparable(def, batch) {
        if (def.requiresFullPeriod && batch.periodHours < this.maxPeriod) return false
        if ((batch.missingMetrics || []).indexOf(def.key) >= 0) return false
        return true
      },
      formatMetricValue(value, unit) {
        if (value == null) return '—'
        if (unit === 'm') return Number(value).toFixed(2)
        if (unit === 'km²') return Number(value).toFixed(1)
        if (unit === 'h') return Number.isInteger(value) ? String(value) : Number(value).toFixed(1)
        return String(value)
      },
      evaluateMetric(def, cells, cfg) {
        if (!cfg.configured) return { tone: 'gray', text: '口径未配置，不自动判最优', bestKey: '' }
        const usable = this.pickedBatches.filter((b) => cells[b.key] && cells[b.key].comparable)
        if (usable.length < 2) {
          return { tone: 'gray', text: '可比调度不足 2 个，不排名', bestKey: '' }
        }
        let best = usable[0]
        usable.forEach((b) => {
          if (cfg.direction === 'low' && cells[b.key].value < cells[best.key].value) best = b
          if (cfg.direction === 'high' && cells[b.key].value > cells[best.key].value) best = b
        })
        if (cfg.direction === 'none') {
          return { tone: 'gray', text: '未设置优劣方向，不排名', bestKey: '' }
        }
        const partial = usable.length < this.pickedBatches.length
        return {
          tone: 'green',
          bestKey: best.key,
          text: '按已配置口径：' + best.alias + ' 较优' + (partial ? '（部分调度不可比，未参与排名）' : ''),
        }
      },
      cellOf(record, column) {
        return record.cells[String(column.dataIndex).slice(2)] || { text: '—', comparable: false }
      },
      isBest(record, column) {
        return record.result.bestKey && record.result.bestKey === String(column.dataIndex).slice(2)
      },
      openMetricConfig() {
        this.metricForm = METRIC_DEFS.map((def) => ({
          key: def.key,
          name: def.name,
          unit: def.unit,
          configured: this.metricConfig[def.key].configured,
          direction: this.metricConfig[def.key].direction,
          threshold: this.metricConfig[def.key].threshold,
        }))
        this.metricConfigVisible = true
      },
      saveMetricConfig() {
        this.metricForm.forEach((row) => {
          this.metricConfig[row.key] = {
            configured: row.configured,
            direction: row.direction,
            threshold: row.threshold,
          }
        })
        this.metricConfigVisible = false
        ArcoVue.Message.success('指标口径已更新（原型示意，规则待 V-08 确认）')
      },
      openConfirm() {
        if (!this.comparisonReady) {
          ArcoVue.Message.warning('至少选择两个成功调度后才能确认推荐')
          return
        }
        if (!this.userChoice) {
          ArcoVue.Message.warning('请先选定推荐调度')
          return
        }
        this.confirmAgree = false
        this.confirmVisible = true
      },
      submitConfirm() {
        if (!this.confirmAgree) {
          ArcoVue.Message.warning('请先勾选二次确认事项')
          return
        }
        const batch = this.chosenBatch
        this.confirmRecord = {
          batchKey: batch.key,
          batchNo: batch.batchNo,
          alias: batch.alias,
          confirmer: this.currentUser.name,
          time: nowString(),
        }
        this.confirmVisible = false
        ArcoVue.Message.success('推荐已确认（示意）；确认推荐不等于执行方案已审核或交付')
      },
      goTasks() {
        window.location.href = './simulation-tasks.html'
      },
      goExecutionPlans() {
        if (!this.confirmRecord) {
          ArcoVue.Message.warning('请先完成推荐确认，再生成执行方案草稿')
          return
        }
        window.location.href = './execution-plans.html?from=' + encodeURIComponent(this.task.key)
      },
    },
    template: `
      <div class="sc-page">
        <div class="sc-topbar">
          <a-button @click="goTasks">
            <template #icon><icon-left /></template>返回模拟任务
          </a-button>
          <a-button type="primary" :disabled="!confirmRecord" @click="goExecutionPlans">
            <template #icon><icon-file /></template>生成执行方案草稿
          </a-button>
        </div>

        <a-card class="general-card pro-page-card sc-summary-card">
          <div class="sc-card-head">
            <span class="sc-card-title">模拟目标摘要</span>
            <a-space>
              <a-tag color="purple" size="small">{{ task.sourceType }}</a-tag>
              <a-tag color="arcoblue" size="small">{{ task.stage }}</a-tag>
            </a-space>
          </div>
          <a-descriptions :column="4" size="medium">
            <a-descriptions-item label="模拟任务">{{ task.name }}</a-descriptions-item>
            <a-descriptions-item label="来源预报任务">{{ task.sourceName }}（{{ task.sourceNo }}）</a-descriptions-item>
            <a-descriptions-item label="阶段 / 范围">{{ task.stage }} · {{ task.scope }}</a-descriptions-item>
            <a-descriptions-item label="创建时间">{{ task.createdAt }}</a-descriptions-item>
            <a-descriptions-item label="纳入调度数">{{ task.batches.length }} 个</a-descriptions-item>
            <a-descriptions-item label="对比调度">{{ pickedBatches.length }} 个</a-descriptions-item>
            <a-descriptions-item label="对比对象">水库工程 + 下游控制断面</a-descriptions-item>
            <a-descriptions-item label="来源追踪">
              <a-tag :color="task.sourceType === '水库' ? 'purple' : 'arcoblue'" size="small">{{ task.sourceType }}</a-tag>
              调度成果引用，不跨任务合并
            </a-descriptions-item>
          </a-descriptions>
          <p class="sc-note">注：上下游关联任务仍是不同任务，仅作上下文追溯，不混作正式对比候选。</p>
        </a-card>

        <a-card class="general-card sc-batch-card">
          <div class="sc-card-head">
            <span class="sc-card-title">成功调度选择与比较角色</span>
            <span class="sc-card-meta">至少两个成功调度</span>
          </div>
          <a-table
            :columns="batchColumns"
            :data="task.batches"
            :bordered="false"
            :pagination="false"
            :scroll="{ x: 1180 }"
            row-key="key"
          >
            <template #picked="{ record }">
              <a-checkbox
                :model-value="isPicked(record.key)"
                @change="(checked) => togglePick(record.key, checked)"
              />
            </template>
            <template #period="{ record }">
              <span>{{ record.periodHours }} h</span>
              <a-tag v-if="record.periodHours < maxPeriod" color="orange" size="small" class="sc-period-tag">偏短</a-tag>
            </template>
            <template #role="{ record }">
              <a-select v-model="record.role" :options="roleOptions" size="small" style="width: 128px" />
            </template>
            <template #sort="{ record }">
              <a-input-number v-model="record.sort" :min="1" :precision="0" size="small" style="width: 100%" />
            </template>
          </a-table>

          <a-alert
            v-if="!comparisonReady"
            type="warning"
            show-icon
            :closable="false"
            class="sc-alert"
          >
            当前仅选择 {{ pickedBatches.length }} 个成功调度，正式对比需至少两个；指标对比、过程线与推荐确认暂不可用。
          </a-alert>
          <a-alert
            v-else
            type="success"
            show-icon
            :closable="false"
            class="sc-alert"
          >已选择 {{ pickedBatches.length }} 个成功调度，可进行正式对比。</a-alert>

          <div class="sc-check-strip">
            <span class="sc-check-strip-label">比较前校验</span>
            <span
              v-for="item in checkItems"
              :key="item.label"
              class="sc-check-item"
              :class="item.ok ? 'is-pass' : 'is-warn'"
            >
              <i class="pro-fa-icon" :class="item.ok ? 'fa-sharp fa-light fa-circle-check' : 'fa-sharp fa-light fa-triangle-exclamation'"></i>
              {{ item.label }}
              <span class="sc-check-note">{{ item.note }}</span>
            </span>
          </div>
          <p v-if="hasPeriodWarning" class="sc-note">存在成果时段不一致的调度：相关指标标记为不可比，不以 0 或空值参与排名。</p>
          <div class="sc-toolbar-line">
            <a-button size="small" @click="openMetricConfig">
              <template #icon><icon-settings /></template>指标配置
            </a-button>
            <span class="sc-toolbar-hint">指标公式、阈值与排名规则待 V-08；未配置时不自动判最优。</span>
          </div>
        </a-card>

        <a-card class="general-card sc-metric-card">
          <div class="sc-card-head">
            <span class="sc-card-title">指标对比</span>
            <span class="sc-card-meta">同任务 / 阶段 / 对象 / 时段 / 单位校验后比较</span>
          </div>
          <template v-if="comparisonReady">
            <a-table
              :columns="metricColumns"
              :data="metricRows"
              :bordered="false"
              :pagination="false"
              :scroll="{ x: 1300 }"
              row-key="key"
            >
              <template #metricValue="{ record, column }">
                <span
                  class="sc-metric-value"
                  :class="{ 'is-uncomparable': !cellOf(record, column).comparable, 'is-best': isBest(record, column) }"
                >
                  {{ cellOf(record, column).text }}
                  <a-tag v-if="isBest(record, column)" color="green" size="small" class="sc-best-tag">优</a-tag>
                </span>
              </template>
              <template #metricResult="{ record }">
                <span class="sc-result-text" :class="record.result.tone === 'green' ? 'is-green' : 'is-gray'">{{ record.result.text }}</span>
              </template>
            </a-table>
            <p class="sc-note">不可比项不参与排序，不以 0 或空值填充；系统仅对已配置口径的指标给出比较提示。</p>
          </template>
          <a-empty v-else description="请选择至少两个成功调度后再进行指标对比" />
        </a-card>

        <a-card class="general-card sc-chart-card">
          <div class="sc-card-head">
            <span class="sc-card-title">过程线叠加</span>
            <a-space>
              <a-radio-group v-model="objectType" type="button" size="small" :options="objectGroups" />
              <a-select v-model="objectKey" :options="objectOptions" size="small" style="width: 220px" />
            </a-space>
          </div>
          <template v-if="comparisonReady && chart">
            <div class="sc-chart-wrap">
              <svg class="sc-chart-svg" viewBox="0 0 780 300" role="img" :aria-label="chart.objectName + ' 过程线叠加'">
                <line x1="66" y1="252" x2="748" y2="252" class="sc-axis" />
                <line x1="66" y1="24" x2="66" y2="252" class="sc-axis" />
                <line v-for="(tick, i) in chart.yTicks" :key="'gy' + i" x1="66" :y1="tick.y" x2="748" :y2="tick.y" class="sc-grid" />
                <line v-for="(tick, i) in chart.xTicks" :key="'gx' + i" :x1="tick.x" y1="24" :x2="tick.x" y2="252" class="sc-grid" />
                <polyline
                  v-for="line in chart.lines"
                  :key="line.key"
                  :points="line.points"
                  class="sc-line"
                  :class="line.colorClass"
                />
                <text
                  v-for="(tick, i) in chart.yTicks"
                  :key="'yt' + i"
                  x="58"
                  :y="Number(tick.y) + 4"
                  class="sc-tick-text"
                  text-anchor="end"
                >{{ tick.label }}</text>
                <text
                  v-for="(tick, i) in chart.xTicks"
                  :key="'xt' + i"
                  :x="tick.x"
                  y="272"
                  class="sc-tick-text"
                  text-anchor="middle"
                >{{ tick.label }}</text>
                <text x="16" y="138" class="sc-axis-text" text-anchor="middle" transform="rotate(-90 16 138)">{{ chart.yAxisLabel }}</text>
                <text x="407" y="292" class="sc-axis-text" text-anchor="middle">{{ chart.xAxisLabel }}</text>
              </svg>
            </div>
            <div class="sc-legend">
              <span v-for="line in chart.lines" :key="line.key" class="sc-legend-item">
                <span class="sc-legend-dot" :class="line.colorClass"></span>{{ line.name }}
              </span>
            </div>
            <p class="sc-note">{{ chart.unitNote }}</p>
          </template>
          <a-empty v-else description="请选择至少两个成功调度后再查看过程线叠加" />
        </a-card>

        <a-card class="general-card sc-conclusion-card">
          <div class="sc-card-head">
            <span class="sc-card-title">结论与推荐确认</span>
            <a-tag color="gray" size="small">系统建议与用户选定分离</a-tag>
          </div>

          <a-form :model="conclusion" layout="vertical">
            <div class="sc-conclusion-grid">
              <a-form-item label="综合评价">
                <a-textarea v-model="conclusion.overall" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录对多调度结果的综合评价" />
              </a-form-item>
              <a-form-item label="方案优势">
                <a-textarea v-model="conclusion.advantage" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录推荐调度的主要优势" />
              </a-form-item>
              <a-form-item label="风险">
                <a-textarea v-model="conclusion.risk" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录需关注的风险" />
              </a-form-item>
              <a-form-item label="局限">
                <a-textarea v-model="conclusion.limit" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录成果与口径局限" />
              </a-form-item>
              <a-form-item label="推荐理由">
                <a-textarea v-model="conclusion.reason" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="记录推荐该调度的理由" />
              </a-form-item>
            </div>
          </a-form>

          <div class="sc-suggestion">
            <div class="sc-suggestion-label">系统建议</div>
            <p class="sc-suggestion-text">{{ systemSuggestion }}</p>
          </div>

          <div class="sc-user-choice">
            <div class="sc-user-choice-main">
              <span class="sc-user-choice-label">用户最终选定</span>
              <a-select
                v-model="userChoice"
                :options="pickedBatches.map((b) => ({ label: b.alias + '（' + b.batchNo + ' · ' + roleMap[b.role].label + '）', value: b.key }))"
                placeholder="请选择推荐调度"
                style="width: 340px"
                :disabled="!comparisonReady"
                allow-clear
              />
              <a-button type="primary" :disabled="!comparisonReady" @click="openConfirm">确认推荐</a-button>
            </div>
            <div v-if="confirmRecord" class="sc-confirm-record">
              <a-alert type="success" show-icon :closable="false">
                已确认推荐：{{ confirmRecord.alias }}（{{ confirmRecord.batchNo }}）· 确认人 {{ confirmRecord.confirmer }} · {{ confirmRecord.time }}。
                确认推荐不等于执行方案已审核或交付。
              </a-alert>
            </div>
            <p v-else class="sc-note">确认推荐仅记录用户选定与确认人 / 时间，不改变方案审核与交付状态。</p>
          </div>
        </a-card>

        <a-modal
          v-if="metricConfigVisible"
          :visible="true"
          title="指标配置"
          title-align="start"
          :width="760"
          :footer="false"
          unmount-on-close
          @cancel="metricConfigVisible = false"
        >
          <a-alert type="info" show-icon :closable="false" class="sc-alert">
            指标公式、阈值与评价方向待 V-08 确认；未配置口径的指标不自动判最优，也不参与排名。
          </a-alert>
          <a-table :columns="[
            { title: '指标', dataIndex: 'name', width: 150 },
            { title: '单位', dataIndex: 'unit', width: 80 },
            { title: '纳入比较', dataIndex: 'configured', width: 110, slotName: 'configured' },
            { title: '评价方向', dataIndex: 'direction', width: 180, slotName: 'direction' },
            { title: '阈值（示意）', dataIndex: 'threshold', minWidth: 160, slotName: 'threshold' }
          ]" :data="metricForm" :bordered="false" :pagination="false" row-key="key">
            <template #configured="{ record }">
              <a-switch v-model="record.configured" size="small" />
            </template>
            <template #direction="{ record }">
              <a-select
                v-model="record.direction"
                size="small"
                :options="[{label:'越低越优',value:'low'},{label:'越高越优',value:'high'},{label:'不设方向',value:'none'}]"
              />
            </template>
            <template #threshold="{ record }">
              <a-input v-model="record.threshold" size="small" placeholder="待 V-08 配置" />
            </template>
          </a-table>
          <div class="sc-modal-footer">
            <a-button @click="metricConfigVisible = false">取消</a-button>
            <a-button type="primary" @click="saveMetricConfig">保存配置</a-button>
          </div>
        </a-modal>

        <a-modal
          v-if="confirmVisible"
          :visible="true"
          title="推荐确认"
          title-align="start"
          :width="560"
          :footer="false"
          unmount-on-close
          @cancel="confirmVisible = false"
        >
          <a-descriptions :column="1" size="medium" class="sc-confirm-desc">
            <a-descriptions-item label="模拟任务">{{ task.name }}</a-descriptions-item>
            <a-descriptions-item label="推荐调度">{{ chosenBatch ? chosenBatch.alias + '（' + chosenBatch.batchNo + '）' : '—' }}</a-descriptions-item>
            <a-descriptions-item label="比较角色">{{ chosenBatch ? roleMap[chosenBatch.role].label : '—' }}</a-descriptions-item>
            <a-descriptions-item label="确认人">{{ currentUser.name }}</a-descriptions-item>
            <a-descriptions-item label="确认时间">{{ '确认后自动记录' }}</a-descriptions-item>
          </a-descriptions>
          <a-alert type="warning" show-icon :closable="false">
            确认推荐为本人的业务选定，不等于执行方案已审核或交付；后续仍需编制、审核并人工交付。
          </a-alert>
          <a-checkbox v-model="confirmAgree" class="sc-confirm-check">
            我已核对指标对比、过程线与局限说明，确认该调度为推荐方案
          </a-checkbox>
          <div class="sc-modal-footer">
            <a-button @click="confirmVisible = false">取消</a-button>
            <a-button type="primary" :disabled="!confirmAgree" @click="submitConfirm">确认推荐</a-button>
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'simulation/comparison',
    title: '多调度对比分析',
    pageComponent: SimulationComparisonPage,
    breadcrumb: true,
  })
})()
