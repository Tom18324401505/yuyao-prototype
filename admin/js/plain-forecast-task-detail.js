;(function () {
  const F = window.ForecastContext
  const D = window.PlainForecastDetailData
  const { columns, display, list, range } = D
  const title = '平原预报任务详情'
  const statuses = F.statusMap
  const query = new URLSearchParams(location.search)
  const table = entries => columns(entries)
  const fill = (row, fields) => Object.fromEntries(fields.map(field => [field, display(row[field])]))
  const tableRows = (rows, map) => rows.map((row, index) => ({ index, ...map(row) }))
  const historyLabels = { import: '导入', bulk: '批量赋值', scale: '缩放', step: '调整步长', restore: '恢复原始过程', manual: '逐行修改', 'change-target': '更换控制对象', 'change-mode': '切换分配方式' }
  const countPoints = value => Array.isArray(value) ? value.length : Array.isArray(value?.points) ? value.points.length : null
  const stateLabel = row => {
    const state = row.state ?? row.operatingState ?? row.enabled
    if (['open', 'on', '开', true].includes(state)) return '开启'
    if (['closed', 'off', '关', false].includes(state)) return '关闭'
    return '—'
  }
  const SnapshotTable = {
    props: { rows: Array, columns: Array },
    computed: { width() { return this.columns.reduce((total, column) => total + column.width, 0) } },
    template: '<a-table size="small" :data="rows" :columns="columns" :scroll="{x:width}" :pagination="rows.length>12?{pageSize:12}:false" :bordered="false" row-key="index" />',
  }
  // 共享水库成果绘图组件的只读适配：不补 72h、不重算调度建议、不读当前工程档案。
  const LinkedReservoirPanel = {
    extends: window.ReservoirResultPanel,
    computed: {
      points() { return this.rows },
      adviceWindows() { return [] },
      stationList() { return [] },
      thresholds() { return [] },
      xDomain() { return this.rows.map(row => row.time) },
      plotPoints() { return this.rows },
      showRain() { return this.visible.rain && this.rainSeries.some(row => D.numeric(row.value) !== null) },
    },
  }
  const fields = {
    outflow: table([['时间', 'time', 175], ['原始出库（m³/s）', 'original'], ['采用出库（m³/s）', 'adopted']]),
    processHistory: table([['操作', 'action'], ['时间', 'time', 175], ['修改前点数', 'before', 120], ['修改后点数', 'after', 120]]),
    adoptedTide: table([['时间', 'time', 175], ['采用潮位（m）', 'value']]),
    gates: table([['水闸', 'name', 155], ['状态', 'enabled', 105], ['闸孔数', 'holeCount', 100], ['孔号', 'hole', 120], ['采用开度（m）', 'opening']]),
    pumps: table([['泵站', 'station', 155], ['机组', 'unitName', 120], ['状态', 'enabled', 105], ['采用流量（m³/s）', 'flow', 175]]),
    districts: table([['片区', 'name', 150], ['实时参考（m³/s）', 'reference', 160], ['采用基值（m³/s）', 'base', 160], ['行系数', 'coefficient', 100], ['采用流量（m³/s）', 'adopted', 165]]),
    waterStats: table([['水库', 'name', 145], ['最高库水位（m）', 'level'], ['出现时间', 'levelTime', 165], ['入库洪峰（m³/s）', 'inflow'], ['峰现时间', 'inflowTime', 165], ['出库洪峰（m³/s）', 'outflow'], ['峰现时间', 'outflowTime', 165]]),
    waterProcess: table([['时间', 'time', 165], ['水位（m）', 'level'], ['入库流量（m³/s）', 'inflow'], ['出库流量（m³/s）', 'outflow'], ['降雨量（mm）', 'rainfall']]),
    plainStats: table([['断面', 'name', 145], ['水位峰值（m）', 'level'], ['水位峰现时间', 'levelTime', 170], ['流量峰值（m³/s）', 'flow'], ['流量峰现时间', 'flowTime', 170]]),
    threshold: table([['断面', 'section', 145], ['阈值名称', 'label'], ['阈值', 'threshold', 120], ['峰值对照', 'comparison', 125], ['依据', 'source', 220]]),
  }

  const InputSnapshot = {
    props: { snapshot: Object },
    components: { SnapshotTable, ForecastInputSeries: window.ForecastInputSeries, PlainParameterEditor: window.PlainParameterEditor },
    data: () => ({ fields }),
    computed: {
      rain() { return this.snapshot.plain || {} },
      adoptedRain() { return this.snapshot.rainfall || this.rain.rainfall || null },
      rainPoints() {
        return list(this.adoptedRain?.rows).map(row => ({ time: row.time, endTime: row.endTime, rainfall: D.numeric(row.rainfall) }))
      },
      rainLabel() { return this.adoptedRain?.name || this.rain.rainName || this.rain.rainSource || '未留存' },
      rainRef() { return this.adoptedRain?.source?.ref || this.adoptedRain?.source?.id || this.rain.rainRef },
      rainTotal() { return this.adoptedRain ? this.adoptedRain.total : this.rain.rainTotal },
      rainRegion() { return this.adoptedRain?.region || this.rain.rainRegion },
      rainStart() { return this.adoptedRain?.start || this.rain.rainStart },
      rainEnd() { return this.adoptedRain?.end || this.rain.rainEnd },
      parameters() { return this.snapshot.parameters || {} },
      waterLevels() { return list(this.parameters.waterLevels) },
      tideBoundaries() { return list(this.parameters.tideBoundaries) },
      gates() {
        return tableRows(list(this.snapshot.gates).flatMap(gate => (list(gate.holes).length ? gate.holes : [{}]).map(hole => ({
          name: gate.name, enabled: stateLabel(gate), holeCount: gate.holeCount ?? (Array.isArray(gate.holes) ? gate.holes.length : null),
          hole: hole.no ?? hole.id, opening: hole.opening,
        }))), row => fill(row, ['name', 'enabled', 'holeCount', 'hole', 'opening']))
      },
      pumps() { return tableRows(list(this.snapshot.pumps), row => ({ ...fill(row, ['station', 'unitName', 'flow']), enabled: stateLabel(row) })) },
      districts() {
        return tableRows(list(this.parameters.districts), row => fill({ name: row.name, reference: row.observedFlow, base: row.baseFlow, coefficient: row.factor, adopted: row.adoptedFlow }, ['name', 'reference', 'base', 'coefficient', 'adopted']))
      },
      districtTotals() {
        const total = field => {
          const values = this.districts.map(row => D.numeric(row[field]))
          return values.length && values.every(value => value !== null) ? D.numeric(values.reduce((sum, value) => sum + value, 0)) : null
        }
        return { observed: total('reference'), adopted: total('adopted') }
      },
      missing() {
        return [
          ['降雨过程', this.rainPoints.some(point => point.rainfall !== null)],
          ['逐库出库', this.outflows.length && this.outflows.every(row => row.process.length || row.constant !== null)],
          ['站点水位', this.waterLevels.length && this.waterLevels.every(row => D.numeric(row.level) !== null)],
          ['潮位边界', this.tideBoundaries.length && this.tideBoundaries.every(row => list(row.adoptedSeries).length)],
          ['重点闸泵配置', this.gates.length && this.pumps.length && this.gates.concat(this.pumps).every(row => row.enabled !== '—')],
          ['片区', this.districts.length && this.districts.every(row => D.numeric(row.adopted) !== null)],
        ].filter(([, present]) => !present).map(([label]) => label)
      },
      outflows() {
        const source = this.snapshot.source
        const copy = this.snapshot.sourceAdoption
        const adopted = source?.independent === false && copy && ['task', 'batch', 'resultVersion', 'scenario'].every(key => source[key] && source[key] === copy[key])
        return tableRows(list(this.snapshot.outflowRows), row => {
          const member = adopted && list(copy.memberRecords).find(item => item.name === row.name && item.outflowRef === row.hydrograph)
          const points = list(row.points)
          const original = row.processAdoption?.originalPoints
          const useLinked = !points.length && member
          const process = useLinked ? D.compareProcess(member.outflowPoints, [], 'outflow') : D.compareProcess(points, original)
          return {
            ...row, constant: D.numeric(row.override), process: tableRows(process, item => item),
            history: tableRows(list(row.processHistory), item => fill({
              action: historyLabels[item.action] || item.action, time: F.formatTime(item.time), before: countPoints(item.before), after: countPoints(item.after),
            }, ['action', 'time', 'before', 'after'])),
            modeLabel: row.mode === 'constant' ? '恒定流量' : row.mode === 'series' ? '时序流量' : row.hydrograph ? '关联过程' : '未留存分配方式',
          }
        })
      },
    },
    methods: {
      display,
      adoptedTides(boundary) { return tableRows(list(boundary.adoptedSeries), row => fill(row, ['time', 'value'])) },
    },
    template: `
      <a-alert v-if="missing.length" class="rftd-alert" type="info" :closable="false">本调度快照缺项：{{ missing.join('、') }}。</a-alert>
      <a-card class="general-card pro-page-card">
        <h3 class="rftd-card-title">采用降雨</h3>
        <a-descriptions :column="1">
          <a-descriptions-item label="降雨来源">{{ rainLabel }}</a-descriptions-item>
          <a-descriptions-item v-if="rainRef" label="采用资料标识">{{ rainRef }}</a-descriptions-item>
          <a-descriptions-item v-if="rainRegion" label="分区">{{ rainRegion }}</a-descriptions-item>
          <a-descriptions-item v-if="rainStart && rainEnd" label="降雨时段">{{ rainStart }} — {{ rainEnd }}</a-descriptions-item>
          <a-descriptions-item label="累计面雨量">{{ rainTotal == null || rainTotal === '' ? '未留存' : display(rainTotal) + ' mm' }}</a-descriptions-item>
          <a-descriptions-item v-if="rain.otherName" label="其他来水">{{ rain.otherName }} · {{ display(rain.otherValue) }} m³/s</a-descriptions-item>
        </a-descriptions>
        <forecast-input-series v-if="rainPoints.some(point => point.rainfall !== null)" :rows="rainPoints" />
      </a-card>
      <a-card class="general-card pro-page-card">
        <h3 class="rftd-card-title">逐库采用出库</h3>
        <details v-for="row in outflows" :key="row.index" class="pfd-process">
          <summary><strong>{{ row.name }}</strong><span>{{ row.modeLabel }}<template v-if="row.constant !== null"> · {{ row.constant }} m³/s</template></span></summary>
          <p v-if="row.evidence">{{ row.evidence }}</p>
          <p v-if="row.processAdoption && row.processAdoption.fileName">{{ row.processAdoption.fileName }}</p>
          <snapshot-table v-if="row.process.length" :rows="row.process" :columns="fields.outflow" />
          <a-empty v-else-if="row.constant === null" description="本调度未留存采用过程点" />
          <template v-if="row.history.length">
            <h4>过程调整记录</h4>
            <snapshot-table :rows="row.history" :columns="fields.processHistory" />
          </template>
        </details>
        <a-empty v-if="!outflows.length" description="本调度未留存逐库出库" />
      </a-card>
      <a-card class="general-card pro-page-card">
        <plain-parameter-editor :model-value="parameters" section="water" read-only />
        <p v-if="!waterLevels.length && rain.riverLevel != null">旧快照河网初值：{{ display(rain.riverLevel) }} m<span v-if="rain.riverNote"> · {{ rain.riverNote }}</span></p>
      </a-card>
      <a-card class="general-card pro-page-card">
        <plain-parameter-editor :model-value="parameters" section="tide" read-only />
        <details v-for="boundary in tideBoundaries" :key="boundary.key" class="pfd-process">
          <summary><strong>{{ boundary.name }}</strong><span>已采用潮位</span></summary>
          <snapshot-table v-if="adoptedTides(boundary).length" :rows="adoptedTides(boundary)" :columns="fields.adoptedTide" />
          <a-empty v-else description="本调度未留存该站采用潮位" />
        </details>
        <p v-if="!tideBoundaries.length && rain.tideStation">旧快照：{{ rain.tideStation }} · {{ display(rain.tideMode) }} · {{ display(rain.tideHigh) }} m</p>
      </a-card>
      <a-card class="general-card pro-page-card">
        <h3 class="rftd-card-title">重点闸泵</h3>
        <h4>水闸逐孔开度</h4>
        <snapshot-table v-if="gates.length" :rows="gates" :columns="fields.gates" />
        <a-empty v-else description="本调度未留存水闸配置" />
        <h4>泵站排水流量</h4>
        <snapshot-table v-if="pumps.length" :rows="pumps" :columns="fields.pumps" />
        <a-empty v-else description="本调度未留存泵站配置" />
      </a-card>
      <a-card class="general-card pro-page-card">
        <h3 class="rftd-card-title">片区参数</h3>
        <a-descriptions v-if="districts.length" :column="1">
          <a-descriptions-item label="实时总量（m³/s）">{{display(districtTotals.observed)}}</a-descriptions-item>
          <a-descriptions-item label="采用总量（m³/s）">{{display(districtTotals.adopted)}}</a-descriptions-item>
        </a-descriptions>
        <snapshot-table v-if="districts.length" :rows="districts" :columns="fields.districts" />
        <a-empty v-else description="本调度未留存片区参数" />
      </a-card>
    `,
  }

  const Page = {
    components: { InputSnapshot, SnapshotTable, LinkedReservoirPanel },
    data() { return { fields, taskKey: query.get('task') || '', dispatchId: query.get('dispatch') || '', tasks: [], water: {}, tab: 'inputs', memberName: '', storageError: '', narrow: innerWidth < 700 } },
    created() {
      try {
        const saved = PlainForecastData.read()
        this.tasks = saved.concat(PlainForecastData.seedTasks.filter(seed => !saved.some(task => task.key === seed.key))).map(task => ({
          ...task, dispatches: task.batches.map(batch => ({ ...batch, status: batch.calcStatus })),
        }))
        if (!this.dispatchId && this.task?.dispatches.length) this.dispatchId = this.task.dispatches[0].id
      } catch (error) { this.storageError = error.message }
      try { this.water = F.waterTasks() } catch { /* 水库存储异常不遮挡本批平原快照 */ }
    },
    mounted() {
      if (this.dispatch) this.syncUrl()
      addEventListener('resize', this.updateViewport)
    },
    beforeUnmount() { removeEventListener('resize', this.updateViewport) },
    computed: {
      context() { return F.resolve(this.tasks, this.taskKey, this.dispatchId) },
      task() { return this.context.task },
      dispatch() { return this.context.dispatch },
      error() { return this.storageError || this.context.error },
      taskStatus() { return this.task ? F.taskProgress(this.task) : null },
      status() { return statuses[this.dispatch?.status] || { label: '状态未提供', color: 'gray' } },
      options() { return (this.task?.dispatches || []).map(row => ({ value: row.id, label: row.id + ' · ' + (statuses[row.status]?.label || '状态未提供') })) },
      snapshot() { return this.dispatch?.snapshot || null },
      period() { return range(this.snapshot) },
      source() { return this.snapshot?.source },
      mode() { return this.source?.independent === true ? '独立发起' : this.source?.independent === false ? '关联水库预报调度' : '未留存' },
      upstream() { return D.exactWaterSource(this.snapshot, this.water) },
      members() { return D.waterMembers(this.upstream) },
      activeMember() { return this.members.find(row => row.name === this.memberName) || this.members[0] },
      waterStats() { return tableRows(D.waterStatistics(this.members, this.upstream.entry), row => row) },
      plainStats() { return this.dispatch ? D.plainStatistics(this.task, this.dispatch, this.period) : null },
      resultsHref() { return F.url('./forecast-results.html', this.taskKey, this.dispatchId) },
      backHref() { return F.url('./plain-forecast-tasks.html', this.task?.key) },
    },
    methods: {
      display,
      indexed(rows) { return tableRows(rows, row => row) },
      waterProcess(rows) { return tableRows(rows, row => fill(row, ['time', 'level', 'inflow', 'outflow', 'rainfall'])) },
      updateViewport() { this.narrow = innerWidth < 700 },
      onDispatch() { this.memberName = ''; this.syncUrl() },
      syncUrl() { history.replaceState(null, '', F.url('./plain-forecast-task-detail.html', this.taskKey, this.dispatchId)) },
    },
    template: `
      <div class="rftd-page pfd-page">
        <div class="rftd-topbar">
          <a-button :href="backHref"><template #icon><icon-left /></template>返回任务列表</a-button>
          <span class="rftd-topbar-title">平原预报任务详情</span>
          <a-tag color="lime" size="small">平原任务</a-tag>
          <a-tag v-if="taskStatus" :color="taskStatus.color" size="small">{{ taskStatus.label }}</a-tag>
        </div>
        <a-alert v-if="error" type="error" :closable="false" class="rftd-alert">{{ error }}</a-alert>
        <a-card v-if="task" class="general-card pro-page-card rftd-summary-card">
          <div class="rftd-summary-head">
            <div class="rftd-summary-title"><h2>{{ snapshot?.identity?.name || task.name }}</h2><p>{{ task.no || task.key }}<template v-if="dispatch"> · {{ dispatch.id }} · {{ status.label }}</template></p></div>
            <a-space class="rftd-dispatch-picker" :size="8">
              <span class="rftd-picker-label">调度</span>
              <a-select v-model="dispatchId" :options="options" class="rftd-dispatch-select" placeholder="请选择调度" :disabled="!options.length" @change="onDispatch" />
            </a-space>
          </div>
          <a-descriptions v-if="dispatch" :column="narrow ? 1 : 2" class="rftd-summary-desc">
            <a-descriptions-item label="工况">{{ mode }}</a-descriptions-item>
            <a-descriptions-item label="场次">{{ snapshot?.identity?.event || '未留存' }}</a-descriptions-item>
            <a-descriptions-item label="起报时间">{{ snapshot?.identity?.startTime || '未留存' }}</a-descriptions-item>
            <a-descriptions-item label="计算时段">{{ period ? period.start + ' — ' + period.end + ' / ' + period.hours + ' h' + (period.legacy ? '（旧记录）' : '') : '未留存' }}</a-descriptions-item>
            <a-descriptions-item v-if="source?.independent === false" label="上游调度">{{ display(source.task) }} / {{ display(source.batch) }}</a-descriptions-item>
            <a-descriptions-item v-if="source?.independent === false" label="版本 / 情景">{{ display(source.resultVersion) }} / {{ display(source.scenario) }}</a-descriptions-item>
          </a-descriptions>
          <a-link v-if="dispatch" :href="resultsHref" class="pfd-results-link">计算与成果</a-link>
        </a-card>
        <a-card v-if="!dispatch && !error" class="general-card pro-page-card">
          <a-empty :description="task ? '该任务尚未创建调度' : '请从任务列表选择平原预报任务'" />
        </a-card>
        <a-tabs v-if="dispatch" v-model:active-key="tab" class="rftd-detail-tabs" destroy-on-hide>
          <a-tab-pane key="inputs" title="入参信息">
            <input-snapshot v-if="snapshot" :key="dispatch.id" :snapshot="snapshot" />
            <a-card v-else class="general-card pro-page-card"><a-empty description="本调度没有留存采用入参快照" /></a-card>
          </a-tab-pane>
          <a-tab-pane key="results" title="水库预报成果">
            <a-card class="general-card pro-page-card" :key="dispatch.id">
              <a-empty v-if="upstream.reason || !members.length" :description="upstream.reason || '所选版本缺少逐库成果资料'" />
              <a-tabs v-else class="rftd-reservoir-tabs" :active-key="activeMember.name" @change="memberName=$event" destroy-on-hide>
                <a-tab-pane v-for="member in members" :key="member.name" :title="member.name">
                  <template v-if="member.name === activeMember.name && member.points.length">
                    <linked-reservoir-panel class="pfd-reservoir-readonly" :rows="member.points" :engineering="member.name" :forecast-start="upstream.entry.start" :start-time="upstream.entry.start" />
                    <snapshot-table :rows="waterProcess(member.points)" :columns="fields.waterProcess" />
                  </template>
                  <a-empty v-else description="所选版本缺少该水库成果过程" />
                </a-tab-pane>
              </a-tabs>
            </a-card>
          </a-tab-pane>
          <a-tab-pane key="water-statistics" title="水库统计分析">
            <a-card class="general-card pro-page-card">
              <snapshot-table v-if="waterStats.length" :rows="waterStats" :columns="fields.waterStats" />
              <a-empty v-else :description="upstream.reason || '所选版本缺少可统计的水库成果过程'" />
            </a-card>
          </a-tab-pane>
          <a-tab-pane key="plain-statistics" title="平原统计分析">
            <a-card class="general-card pro-page-card">
              <a-empty v-if="plainStats.reason" :description="plainStats.reason" />
              <template v-else>
                <h3 class="rftd-card-title">断面峰值</h3>
                <a-alert v-if="plainStats.omitted" type="info" :closable="false">有 {{ plainStats.omitted }} 个断面缺少有效过程，未纳入统计。</a-alert>
                <snapshot-table :rows="indexed(plainStats.sections)" :columns="fields.plainStats" />
                <h3 class="rftd-card-title pfd-subtitle">阈值对照</h3>
                <snapshot-table v-if="plainStats.thresholds.length" :rows="indexed(plainStats.thresholds)" :columns="fields.threshold" />
                <a-empty v-else description="本调度没有留存有来源的断面阈值" />
              </template>
            </a-card>
          </a-tab-pane>
        </a-tabs>
      </div>
    `,
  }
  mountProPage({ pageKey: 'forecast/plain-task-detail', title, pageComponent: Page, breadcrumb: true })
})()
