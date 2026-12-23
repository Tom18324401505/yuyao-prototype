/**
 * 工程调度模块 v5.0
 * - 工程级运行状态驱动调度：4 类标准操作类型「开启」「加大流量」「减少流量」「关闭」；
 * - 移除「操作后流量」手工录入，水库/水闸支持按开启孔数逐孔填写开度（含统一开度快捷填充）；
 * - 精简重复板块：操作记录 Tab 专注状态栏、表单与操作台账；调度时间轴 Tab 移除重复轮次表与审计日志；
 * - 时间轴顶部新增三口径水量核对（启闭轮次总累计 / 场次监测累计 / 最终复核累计），支持人工复核修正；
 * - 时间轴最早期固定记录台风/洪水场次起始时刻的工程初始状态，并支持按操作类型筛选。
 */
;(function () {
  const cfg = window.FieldWorkPage || { pageKey: 'field/dispatch', title: '工程调度' }
  const STORAGE_KEY = 'yy.field.projectDispatch.v5'
  const FALLBACK_REF_TIME = '2026-12-01 20:00'

  const TYPE_LABEL = { reservoir: '水库', sluice: '水闸', pump: '泵站' }
  const TYPE_COLOR = { reservoir: 'arcoblue', sluice: 'green', pump: 'orange' }
  const OP_TAG_COLOR = {
    开启: 'green',
    加大流量: 'orange',
    减少流量: 'arcoblue',
    关闭: 'gray',
  }

  const PRIORITY_RESERVOIRS = ['四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库', '车厩水库']
  const PRIORITY_SLUICES = [
    '陶家路闸', '临海浦闸', '蜀山大闸', '通明闸', '姚江大闸',
    '后海舍节制闸', '侯青江节制闸', '慈江大闸', '上虞枢纽闸', '斗门闸', '丈亭闸',
  ]
  const PRIORITY_PUMPS = [
    '乐安湖泵站', '泗门泵站', '侯青江泵站', '慈江泵站', '上虞枢纽泵', '陶家路泵站', '梁辉泵站', '牟山湖泵站',
  ]

  const BENEFIT_SCENES = [
    { value: 'supply', label: '供水补水' },
    { value: 'irrigation', label: '农业灌溉' },
    { value: 'ecology', label: '生态补水' },
  ]

  const TIMELINE_FILTERS = [
    { label: '全部', value: 'all' },
    { label: '开启', value: '开启' },
    { label: '加大流量', value: '加大流量' },
    { label: '减少流量', value: '减少流量' },
    { label: '关闭', value: '关闭' },
  ]

  const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100
  const round1 = (v) => Math.round((Number(v) || 0) * 10) / 10
  const clone = (v) => JSON.parse(JSON.stringify(v))

  function volumeTerm(type, mode) {
    if (type === 'reservoir') return mode === 'benefit' ? '放水量' : '下泄水量'
    if (type === 'sluice') return mode === 'benefit' ? '引水量' : '排水量'
    return mode === 'benefit' ? '提水量' : '抽排水量'
  }

  function unitWord(type) {
    return type === 'pump' ? '台' : '孔'
  }

  function countLabel(type) {
    return type === 'pump' ? '运行泵组' : '开启孔数'
  }

  function parseMs(text) {
    if (!text) return NaN
    const norm = String(text).trim().replace('T', ' ').replace(/-/g, '/')
    const ms = new Date(norm).getTime()
    return Number.isFinite(ms) ? ms : NaN
  }

  function pad2(n) { return String(n).padStart(2, '0') }

  function formatStamp(msOrDate) {
    const d = msOrDate instanceof Date ? msOrDate : new Date(msOrDate)
    if (!Number.isFinite(d.getTime())) return ''
    return (
      d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    )
  }

  function shortStamp(text) {
    const s = String(text || '').trim().replace('T', ' ')
    const m = s.match(/^\d{4}-(\d{2}-\d{2}\s+\d{2}:\d{2})/)
    return m ? m[1] : s.slice(0, 16)
  }

  function formatFileSize(bytes) {
    const n = Number(bytes || 0)
    if (!n) return ''
    if (n < 1024) return n + ' B'
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB'
    return (n / (1024 * 1024)).toFixed(2) + ' MB'
  }

  /**
   * 格式化多孔开度展示文本（1~4 孔逐项展示，>4 孔合并摘要）
   */
  function formatOpenings(openings) {
    const arr = Array.isArray(openings) ? openings.map((v) => round2(v)) : []
    if (!arr.length) return '—'
    if (arr.length <= 4) {
      return arr.map((v) => v.toFixed(2)).join(' / ') + ' m'
    }
    const allSame = arr.every((v) => Math.abs(v - arr[0]) < 0.005)
    if (allSame) {
      return `均 ${arr[0].toFixed(2)} m（${arr.length} 孔）`
    }
    return arr.slice(0, 3).map((v) => v.toFixed(2)).join(' / ') + ` …（共${arr.length}孔）`
  }

  function formatOpeningsFull(openings) {
    const arr = Array.isArray(openings) ? openings.map((v) => round2(v)) : []
    if (!arr.length) return ''
    return arr.map((v, i) => `孔${i + 1}: ${v.toFixed(2)}m`).join('，')
  }

  /**
   * 后台估算工程实时流量（仅用于顶部汇总 KPI、左表实时流量及关闭结算积分参考，不要求用户手工录入）
   */
  function estimateLiveFlow(proj, openCount, openings) {
    const cnt = Math.max(0, Math.round(Number(openCount) || 0))
    if (!proj || cnt <= 0) return 0
    if (proj.type === 'pump') {
      return round2(cnt * (proj.singlePumpFlow || 0))
    }
    const arr = Array.isArray(openings) && openings.length ? openings : Array(cnt).fill(0.5)
    const sumOp = arr.reduce((s, v) => s + Math.max(0, Number(v) || 0), 0)
    const maxTotal = Math.max(1, (proj.totalCount || 1) * (proj.maxOpening || 3.5))
    const refCap = Number(proj.maxDischarge || proj.designFlow || proj.safeDischarge || 80)
    const ratio = Math.min(1, sumOp / maxTotal)
    return round2(Math.max(0, refCap * Math.pow(ratio, 0.85)))
  }

  /**
   * 读取水雨情测站台账中的「是否边界站 (boundary === 'yes')」映射
   */
  function loadStationBoundaryMap() {
    const map = {}
    let list = []
    try {
      const seed = window.MonitoringBindingsSeed || []
      if (window.MonitoringPrepStore && typeof window.MonitoringPrepStore.loadStations === 'function') {
        list = window.MonitoringPrepStore.loadStations(seed) || []
      } else {
        const saved = JSON.parse(window.localStorage.getItem('yy.monitoringPrep.v1.stations') || 'null')
        list = Array.isArray(saved) && saved.length ? saved : seed
      }
    } catch (_) {
      list = window.MonitoringBindingsSeed || []
    }
    ;(list || []).forEach((st) => {
      if (st && st.code) map[String(st.code)] = st.boundary === 'yes'
    })
    return map
  }

  /**
   * 解析工程关联的监测流量站角色（读取 EngineeringArchive.monitorBindingsOf）
   * - 水库：优先「出库流量 (reservoir-outflow)」，无则回退「水库主站 (reservoir-main)」
   * - 水闸：「过闸流量 (sluice-flow)」
   * - 泵站：「抽排流量 (pump-flow)」
   */
  function resolveFlowMonitorSource(proj, boundaryMap) {
    const empty = { matched: false, role: '', roleLabel: '', code: '', note: '', isBoundary: false, subText: '未关联测流站（暂按工情估算）' }
    if (!proj || !window.EngineeringArchive || typeof window.EngineeringArchive.monitorBindingsOf !== 'function') {
      return empty
    }
    const bindings = window.EngineeringArchive.monitorBindingsOf(proj.id) || []
    let hit = null
    if (proj.type === 'reservoir') {
      hit = bindings.find((b) => b.role === 'reservoir-outflow')
        || bindings.find((b) => b.role === 'reservoir-main')
    } else if (proj.type === 'sluice') {
      hit = bindings.find((b) => b.role === 'sluice-flow')
    } else if (proj.type === 'pump') {
      hit = bindings.find((b) => b.role === 'pump-flow')
    }
    if (!hit) return empty
    const roleLabel = (typeof window.EngineeringArchive.monitorRoleLabel === 'function')
      ? window.EngineeringArchive.monitorRoleLabel(hit.role)
      : (hit.role || '测流站')
    const bMap = boundaryMap || loadStationBoundaryMap()
    const isBoundary = Boolean(hit.code && bMap[String(hit.code)])
    return {
      matched: true,
      role: hit.role,
      roleLabel,
      code: hit.code || '',
      note: hit.note || '',
      isBoundary,
      subText: `取自「${roleLabel}」站 ${hit.code || ''}`.trim() + (isBoundary ? '（边界站）' : ''),
    }
  }

  function currentUserName() {
    try {
      if (window.AdminAuth && typeof window.AdminAuth.getUserInfo === 'function') {
        const info = window.AdminAuth.getUserInfo()
        if (info && info.name) return info.name
      }
    } catch (_) { /* ignore */ }
    return '王立群'
  }

  function buildFallbackCatalog() {
    return [
      { id: '1', name: '四明湖水库', type: 'reservoir', scale: '大(2)型', floodLimitLevel: 15.28, maxDischarge: 520, downstreamSafeDischarge: 80, dischargeStructures: [{ name: '四明湖溢洪道', openingCount: 3, maxOpening: 4.0, maxDischarge: 520 }] },
      { id: '2', name: '梁辉水库', type: 'reservoir', scale: '中型', floodLimitLevel: 41.5, maxDischarge: 210, downstreamSafeDischarge: 100, dischargeStructures: [{ name: '梁辉溢洪道', openingCount: 2, maxOpening: 3.2, maxDischarge: 210 }] },
      { id: '4', name: '陆埠水库', type: 'reservoir', scale: '中型', floodLimitLevel: 46.19, maxDischarge: 120, downstreamSafeDischarge: 100, dischargeStructures: [{ name: '陆埠溢洪道', openingCount: 2, maxOpening: 2.5, maxDischarge: 120 }] },
      { id: '13', name: '双溪口水库', type: 'reservoir', scale: '中型', floodLimitLevel: 60.1, maxDischarge: 240, downstreamSafeDischarge: 167, dischargeStructures: [{ name: '双溪口溢洪道', openingCount: 3, maxOpening: 3.5, maxDischarge: 240 }] },
      { id: '3', name: '车厩水库', type: 'reservoir', scale: '中型', floodLimitLevel: 36.4, maxDischarge: 185, downstreamSafeDischarge: 90, dischargeStructures: [{ name: '车厩溢洪道', openingCount: 2, maxOpening: 2.8, maxDischarge: 185 }] },
      { id: '15', name: '陶家路闸', type: 'sluice', sluiceType: '挡潮闸', gateCount: 7, designFlow: 320 },
      { id: '16', name: '临海浦闸', type: 'sluice', sluiceType: '挡潮闸', gateCount: 6, designFlow: 240 },
      { id: '5', name: '蜀山大闸', type: 'sluice', sluiceType: '节制闸', gateCount: 3, designFlow: 280 },
      { id: '22', name: '通明闸', type: 'sluice', sluiceType: '节制闸', gateCount: 4, designFlow: 95 },
      { id: '14', name: '姚江大闸', type: 'sluice', sluiceType: '挡潮闸', gateCount: 36, designFlow: 820 },
      { id: '17', name: '后海舍节制闸', type: 'sluice', sluiceType: '节制闸', gateCount: 7, designFlow: 260 },
      { id: '18', name: '侯青江节制闸', type: 'sluice', sluiceType: '节制闸', gateCount: 6, designFlow: 80 },
      { id: '19', name: '慈江大闸', type: 'sluice', sluiceType: '节制闸', gateCount: 4, designFlow: 134 },
      { id: '21', name: '上虞枢纽闸', type: 'sluice', sluiceType: '节制闸', gateCount: 6, designFlow: 220 },
      { id: '20', name: '斗门闸', type: 'sluice', sluiceType: '节制闸', gateCount: 3, designFlow: 150 },
      { id: '6', name: '丈亭闸', type: 'sluice', sluiceType: '挡潮闸', gateCount: 2, designFlow: 160 },
      { id: '7', name: '双溪口水闸', type: 'sluice', sluiceType: '进水闸', gateCount: 2, designFlow: 90 },
      { id: '8', name: '后横江闸', type: 'sluice', sluiceType: '排水（涝）闸', gateCount: 3, designFlow: 65 },
      { id: '25', name: '乐安湖泵站', type: 'pump', purpose: '排涝', unitCount: 6, designFlow: 120 },
      { id: '24', name: '泗门泵站', type: 'pump', purpose: '排涝', unitCount: 4, designFlow: 100 },
      { id: '26', name: '侯青江泵站', type: 'pump', purpose: '排涝', unitCount: 4, designFlow: 80 },
      { id: '28', name: '慈江泵站', type: 'pump', purpose: '排涝', unitCount: 4, designFlow: 100 },
      { id: '27', name: '上虞枢纽泵', type: 'pump', purpose: '排涝', unitCount: 6, designFlow: 165 },
      { id: '23', name: '陶家路泵站', type: 'pump', purpose: '排涝', unitCount: 5, designFlow: 200 },
      { id: '9', name: '梁辉泵站', type: 'pump', purpose: '排涝', unitCount: 4, designFlow: 15 },
      { id: '10', name: '牟山湖泵站', type: 'pump', purpose: '灌溉', unitCount: 2, designFlow: 8.5 },
    ]
  }

  function buildEngineeringCatalog() {
    let raw = []
    try {
      if (window.EngineeringArchive && typeof window.EngineeringArchive.loadActive === 'function') {
        raw = window.EngineeringArchive.loadActive() || []
      } else if (window.EngineeringArchive && typeof window.EngineeringArchive.load === 'function') {
        raw = window.EngineeringArchive.load() || []
      }
    } catch (_) { raw = [] }
    if (!Array.isArray(raw) || !raw.length) raw = buildFallbackCatalog()

    const list = raw
      .filter((r) => r && (r.type === 'reservoir' || r.type === 'sluice' || r.type === 'pump'))
      .map((r) => {
        const type = r.type
        let totalCount = 1
        let maxOpening = 4.0
        let singlePumpFlow = 0
        let facilityName = ''
        const designFlow = Number(r.designFlow || r.maxDischarge || 0)

        if (type === 'reservoir') {
          const structures = Array.isArray(r.dischargeStructures) ? r.dischargeStructures : []
          if (structures.length) {
            facilityName = String((structures[0] && structures[0].name) || '溢洪道').trim()
            totalCount = structures.reduce((sum, ds) => sum + Math.max(1, Number((ds && ds.openingCount) || 1)), 0)
            maxOpening = structures.reduce((mx, ds) => Math.max(mx, Number((ds && ds.maxOpening) || 3.5)), 3.5)
          } else {
            facilityName = `${r.name}溢洪道`
            totalCount = 1
            maxOpening = 3.5
          }
        } else if (type === 'sluice') {
          const gates = Array.isArray(r.gates) ? r.gates : []
          totalCount = Math.max(1, Number(r.gateCount || gates.length || 1))
          maxOpening = gates.length ? Number(gates[0].maxOpening || 5.0) : 5.0
        } else if (type === 'pump') {
          totalCount = Math.max(1, Number(r.unitCount || 1))
          singlePumpFlow = round2(designFlow > 0 ? designFlow / totalCount : 5.0)
        }

        const isBoundary = false
        let metaText = ''
        if (type === 'reservoir') {
          metaText = [
            r.scale || '水库',
            r.floodLimitLevel != null ? `汛限 ${r.floodLimitLevel}m` : '',
            r.downstreamSafeDischarge != null ? `安全泄量 ${r.downstreamSafeDischarge}m³/s` : '',
            `${facilityName}（共 ${totalCount} 孔）`,
          ].filter(Boolean).join(' · ')
        } else if (type === 'sluice') {
          metaText = [
            r.sluiceType || '水闸',
            `共 ${totalCount} 孔`,
            designFlow ? `设计 ${designFlow}m³/s` : '',
          ].filter(Boolean).join(' · ')
        } else {
          metaText = [
            r.purpose ? `${r.purpose}泵站` : '泵站',
            `共 ${totalCount} 台机组`,
            designFlow ? `设计 ${designFlow}m³/s` : '',
            `单泵额定 ${singlePumpFlow}m³/s`,
          ].filter(Boolean).join(' · ')
        }

        return {
          id: String(r.id || r.code || r.name),
          code: r.code || '',
          name: r.name,
          type,
          typeLabel: TYPE_LABEL[type],
          isBoundary,
          metaText,
          facilityName,
          designFlow,
          maxDischarge: Number(r.maxDischarge || designFlow || 0),
          safeDischarge: r.downstreamSafeDischarge != null ? Number(r.downstreamSafeDischarge) : null,
          floodLimitLevel: r.floodLimitLevel != null ? Number(r.floodLimitLevel) : null,
          maxOpening,
          totalCount,
          singlePumpFlow,
        }
      })

    const orderRank = (p) => {
      if (p.type === 'reservoir') {
        const i = PRIORITY_RESERVOIRS.indexOf(p.name)
        return i >= 0 ? i : 50
      }
      if (p.type === 'sluice') {
        const i = PRIORITY_SLUICES.indexOf(p.name)
        return i >= 0 ? 100 + i : 150
      }
      const i = PRIORITY_PUMPS.indexOf(p.name)
      return i >= 0 ? 200 + i : 250
    }
    list.sort((a, b) => orderRank(a) - orderRank(b))
    return list
  }

  function makeRow(partial) {
    return Object.assign({
      id: 'op-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      opType: '开启',
      openCount: 0,
      openings: [], // 多孔开度数组（m）；泵站或关闭为空数组
      opTime: '',
      cycleVolumeWan: null, // 仅「关闭」记录存该次启闭结算总水量（万方）
      operator: '王立群',
      basis: '',
      attachments: [],
    }, partial)
  }

  function makeAtt(name, sizeText, uploadedAt) {
    return {
      id: 'att-' + Math.random().toString(36).slice(2, 8),
      name,
      sizeText: sizeText || '320 KB',
      uploadedAt: uploadedAt || '2026-12-01 10:10',
    }
  }

  function buildSeedStore(catalog) {
    const idOf = (name) => (catalog.find((p) => p.name === name) || {}).id || ''
    const floodEvents = {}
    const floodMonitored = {}
    const floodReviewed = {}
    const addSeed = (name, ops, monitoredVol, reviewedVol) => {
      const pid = idOf(name)
      if (!pid) return
      floodEvents[pid] = ops.map((o, idx) => makeRow({ id: `seed-f-${pid}-${idx + 1}`, ...o }))
      if (monitoredVol != null) floodMonitored[pid] = round2(monitoredVol)
      if (reviewedVol != null) {
        floodReviewed[pid] = { value: round2(reviewedVol), reviewedAt: '2026-12-01 19:00', reviewer: '王立群' }
      }
    }

    // 烟花场次（起始 2026-12-01 08:00）：全部操作时刻严格晚于场次起始时刻
    addSeed('四明湖水库', [
      { opType: '开启', openCount: 1, openings: [0.5], opTime: '2026-12-01 10:00', operator: '陈工', basis: '余防指〔2026〕1201-01号', attachments: [makeAtt('余防指1201-01号调度令.pdf', '412 KB', '2026-12-01 10:05')] },
      { opType: '加大流量', openCount: 2, openings: [0.65, 0.85], opTime: '2026-12-01 13:00', operator: '陈工', basis: '余防指〔2026〕1201-01号', attachments: [makeAtt('四明湖加大泄洪现场.jpg', '1.2 MB', '2026-12-01 13:04')] },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 16:00', cycleVolumeWan: 99.36, operator: '陈工', basis: '首轮预泄结束', attachments: [makeAtt('首轮闭闸确认单.pdf', '268 KB', '2026-12-01 16:06')] },
      { opType: '开启', openCount: 1, openings: [0.6], opTime: '2026-12-01 18:00', operator: '王立群', basis: '余防指〔2026〕1201-03号', attachments: [makeAtt('次轮开启现场.jpg', '980 KB', '2026-12-01 18:05')] },
    ], 104.20, 101.80)

    addSeed('梁辉水库', [
      { opType: '开启', openCount: 1, openings: [0.6], opTime: '2026-12-01 09:30', operator: '李工', basis: '预泄腾库' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 15:30', cycleVolumeWan: 60.48, operator: '李工', basis: '水位降至汛限以下' },
    ], 62.15, null)

    addSeed('陶家路闸', [
      { opType: '开启', openCount: 3, openings: [1.2, 1.2, 1.0], opTime: '2026-12-01 09:00', operator: '周工', basis: '候潮自排窗口开启', attachments: [makeAtt('陶家路闸启闭确认单.pdf', '310 KB', '2026-12-01 09:05')] },
      { opType: '减少流量', openCount: 2, openings: [0.8, 0.8], opTime: '2026-12-01 12:00', operator: '周工', basis: '潮位回涨减流' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 14:30', cycleVolumeWan: 125.28, operator: '周工', basis: '涨潮挡潮闭闸' },
      { opType: '开启', openCount: 3, openings: [1.0, 1.0, 0.9], opTime: '2026-12-01 17:30', operator: '周工', basis: '次轮低潮抢排' },
    ], 129.60, null)

    addSeed('临海浦闸', [
      { opType: '开启', openCount: 2, openings: [1.0, 0.9], opTime: '2026-12-01 09:30', operator: '周工', basis: '候潮自排' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 14:00', cycleVolumeWan: 87.48, operator: '周工', basis: '涨潮闭闸' },
      { opType: '开启', openCount: 2, openings: [0.85, 0.85], opTime: '2026-12-01 17:30', operator: '周工', basis: '低潮复开排水' },
    ], 90.10, null)

    addSeed('蜀山大闸', [
      { opType: '开启', openCount: 2, openings: [0.9, 0.9], opTime: '2026-12-01 10:00', operator: '李工', basis: '姚江干流控泄' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 15:00', cycleVolumeWan: 79.2, operator: '李工', basis: '干流稳流阶段闭闸' },
      { opType: '开启', openCount: 1, openings: [1.0], opTime: '2026-12-01 17:00', operator: '李工', basis: '保持单孔过流' },
    ], 81.40, null)

    addSeed('通明闸', [
      { opType: '开启', openCount: 2, openings: [1.1, 1.0], opTime: '2026-12-01 13:00', operator: '赵工', basis: '边界下泄调度' },
    ], 18.60, null)

    addSeed('姚江大闸', [
      { opType: '开启', openCount: 12, openings: Array(12).fill(0.95), opTime: '2026-12-01 10:00', operator: '赵工', basis: '东泄总口门候潮排涝' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 15:00', cycleVolumeWan: 261.0, operator: '赵工', basis: '潮位顶托闭闸' },
      { opType: '开启', openCount: 10, openings: Array(10).fill(1.1), opTime: '2026-12-01 17:30', operator: '赵工', basis: '落潮抢排' },
    ], 268.50, null)

    addSeed('乐安湖泵站', [
      { opType: '开启', openCount: 2, openings: [], opTime: '2026-12-01 09:00', operator: '吴工', basis: '内河超警强排', attachments: [makeAtt('乐安湖泵站运行日志.pdf', '185 KB', '2026-12-01 09:10')] },
      { opType: '加大流量', openCount: 3, openings: [], opTime: '2026-12-01 11:00', operator: '吴工', basis: '雨强增大增开泵组' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 14:00', cycleVolumeWan: 93.6, operator: '吴工', basis: '阶段强排结束停机' },
      { opType: '开启', openCount: 2, openings: [], opTime: '2026-12-01 15:30', operator: '吴工', basis: '水位复涨复开强排' },
      { opType: '加大流量', openCount: 3, openings: [], opTime: '2026-12-01 17:00', operator: '吴工', basis: '增开至 3 台运行' },
    ], 96.40, null)

    addSeed('泗门泵站', [
      { opType: '开启', openCount: 2, openings: [], opTime: '2026-12-01 11:30', operator: '吴工', basis: '北排二通道抢排' },
    ], 31.20, null)

    addSeed('侯青江泵站', [
      { opType: '开启', openCount: 2, openings: [], opTime: '2026-12-01 10:00', operator: '王立群', basis: '城区河网强排' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 15:00', cycleVolumeWan: 72.0, operator: '王立群', basis: '水位回落停机' },
    ], 70.80, null)

    // 兴利调度（供水补水）示例
    const benefitEvents = {}
    const benefitMonitored = {}
    const addBenefit = (name, ops, monitoredVol) => {
      const pid = idOf(name)
      if (!pid) return
      benefitEvents[pid] = ops.map((o, idx) => makeRow({ id: `seed-b-${pid}-${idx + 1}`, ...o }))
      if (monitoredVol != null) benefitMonitored[pid] = round2(monitoredVol)
    }
    addBenefit('四明湖水库', [
      { opType: '开启', openCount: 1, openings: [0.35], opTime: '2026-12-01 06:00', operator: '陈工', basis: '城镇供水补水' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 12:00', cycleVolumeWan: 25.92, operator: '陈工', basis: '补水完成关闭' },
    ], 26.40)
    addBenefit('通明闸', [
      { opType: '开启', openCount: 1, openings: [0.5], opTime: '2026-12-01 08:00', operator: '赵工', basis: '灌区引水' },
      { opType: '关闭', openCount: 0, openings: [], opTime: '2026-12-01 14:00', cycleVolumeWan: 34.56, operator: '赵工', basis: '引水完毕闭闸' },
    ], 35.10)
    addBenefit('牟山湖泵站', [
      { opType: '开启', openCount: 1, openings: [], opTime: '2026-12-01 10:00', operator: '吴工', basis: '农业灌溉提水' },
    ], 11.80)

    return {
      contexts: {
        'flood:ty-5': {
          calcTime: FALLBACK_REF_TIME,
          eventsByProject: floodEvents,
          monitoredVolumeByProject: floodMonitored,
          reviewedVolumeByProject: floodReviewed,
        },
        'benefit:supply': {
          calcTime: FALLBACK_REF_TIME,
          eventsByProject: benefitEvents,
          monitoredVolumeByProject: benefitMonitored,
          reviewedVolumeByProject: {},
        },
      },
    }
  }

  function loadStore(catalog) {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      if (raw && raw.contexts && typeof raw.contexts === 'object') return raw
    } catch (_) { /* ignore */ }
    return buildSeedStore(catalog)
  }

  function saveStore(store) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)) } catch (_) { /* ignore */ }
  }

  function computeProjectStats(proj, ops) {
    const valid = (ops || [])
      .map((o, idx) => ({ ...o, _idx: idx, _ms: parseMs(o.opTime) }))
      .filter((o) => Number.isFinite(o._ms))
      .sort((a, b) => a._ms - b._ms || a._idx - b._idx)

    if (!valid.length) {
      return {
        status: 'idle',
        statusLabel: '关闭',
        isRunning: false,
        periodText: '—',
        currentOpenCount: 0,
        currentOpenings: [],
        currentFlow: 0,
        runningUnits: 0,
        settledVolumeWan: 0,
        closedCycleCount: 0,
        activeCycleCount: 0,
        runHours: 0,
        lastOpType: '',
        lastOpTime: '',
        lastOpOperator: '',
        lastOpMs: NaN,
        timelineNodes: [],
        activeCyclePreview: null,
      }
    }

    const isPump = proj.type === 'pump'
    const timelineNodes = []
    let activeCycle = null
    let cycleSeq = 0
    let settledVolumeWan = 0
    let closedCycleCount = 0
    let totalSettledHours = 0
    let curOpenCount = 0
    let curOpenings = []
    let curFlow = 0

    valid.forEach((op) => {
      const isClose = op.opType === '关闭'
      const nextCount = isClose ? 0 : Math.max(0, Math.round(Number(op.openCount) || 0))
      const rawOps = Array.isArray(op.openings) ? op.openings : []
      const nextOpenings = (isPump || isClose)
        ? []
        : Array.from({ length: nextCount }, (_, i) => round2(rawOps[i] != null ? rawOps[i] : (rawOps[0] != null ? rawOps[0] : 0.5)))
      const nextFlow = isClose ? 0 : estimateLiveFlow(proj, nextCount, nextOpenings)

      const beforeCount = curOpenCount
      const beforeOpenings = curOpenings.slice()
      let cycleSettledVol = null
      let cycleDurationH = null
      let autoVolWan = null
      let cycleNo = null

      if (!isClose) {
        if (!activeCycle) {
          cycleSeq += 1
          activeCycle = {
            roundNo: cycleSeq,
            startTime: op.opTime,
            lastMs: op._ms,
            lastFlow: nextFlow,
            autoVolWan: 0,
            accHours: 0,
          }
        } else {
          const dtH = Math.max(0, (op._ms - activeCycle.lastMs) / 3600000)
          activeCycle.autoVolWan = round2(activeCycle.autoVolWan + activeCycle.lastFlow * dtH * 0.36)
          activeCycle.accHours = round1(activeCycle.accHours + dtH)
          activeCycle.lastMs = op._ms
          activeCycle.lastFlow = nextFlow
        }
        cycleNo = activeCycle.roundNo
      } else if (activeCycle) {
        const dtH = Math.max(0, (op._ms - activeCycle.lastMs) / 3600000)
        activeCycle.autoVolWan = round2(activeCycle.autoVolWan + activeCycle.lastFlow * dtH * 0.36)
        activeCycle.accHours = round1(activeCycle.accHours + dtH)

        const hasManual = op.cycleVolumeWan !== null && op.cycleVolumeWan !== undefined && op.cycleVolumeWan !== '' && Number.isFinite(Number(op.cycleVolumeWan)) && Number(op.cycleVolumeWan) >= 0
        const finalVol = hasManual ? round2(Number(op.cycleVolumeWan)) : round2(activeCycle.autoVolWan)

        settledVolumeWan = round2(settledVolumeWan + finalVol)
        totalSettledHours = round1(totalSettledHours + activeCycle.accHours)
        closedCycleCount += 1

        cycleNo = activeCycle.roundNo
        cycleSettledVol = finalVol
        cycleDurationH = activeCycle.accHours
        autoVolWan = activeCycle.autoVolWan
        activeCycle = null
      }

      timelineNodes.push({
        id: op.id,
        roundNo: cycleNo,
        opTime: op.opTime,
        opType: op.opType,
        isClose,
        isBaseline: false,
        beforeCount,
        afterCount: nextCount,
        beforeOpenings,
        afterOpenings: nextOpenings,
        cycleSettledVol,
        cycleDurationH,
        autoVolWan,
        operator: op.operator || '值班员',
        basis: op.basis || '',
        attachments: Array.isArray(op.attachments) ? op.attachments : [],
      })

      curOpenCount = nextCount
      curOpenings = nextOpenings
      curFlow = nextFlow
    })

    let activeCyclePreview = null
    if (activeCycle) {
      activeCyclePreview = {
        roundNo: activeCycle.roundNo,
        startTime: activeCycle.startTime,
        lastMs: activeCycle.lastMs,
        lastFlow: activeCycle.lastFlow,
        accVolWan: activeCycle.autoVolWan,
        accHours: activeCycle.accHours,
      }
    }

    const isRunning = Boolean(activeCycle)
    const startText = shortStamp(valid[0].opTime)
    const endText = isRunning ? '至今' : shortStamp(valid[valid.length - 1].opTime)
    const lastOp = valid[valid.length - 1]

    return {
      status: isRunning ? 'running' : 'idle',
      statusLabel: isRunning ? '开启' : '关闭',
      isRunning,
      periodText: `${startText} ~ ${endText}`,
      currentOpenCount: curOpenCount,
      currentOpenings: curOpenings,
      currentFlow: curFlow,
      runningUnits: isPump && isRunning ? curOpenCount : 0,
      settledVolumeWan,
      closedCycleCount,
      activeCycleCount: isRunning ? 1 : 0,
      runHours: totalSettledHours,
      lastOpType: lastOp.opType || '',
      lastOpTime: lastOp.opTime,
      lastOpOperator: lastOp.operator || '',
      lastOpMs: lastOp._ms,
      timelineNodes,
      activeCyclePreview,
    }
  }

  function estimateCloseCycle(preview, closeTimeStr) {
    if (!preview) return { hours: 0, autoVolWan: 0 }
    const closeMs = parseMs(closeTimeStr)
    if (!Number.isFinite(closeMs)) return { hours: preview.accHours, autoVolWan: preview.accVolWan }
    const dtH = Math.max(0, (closeMs - preview.lastMs) / 3600000)
    return {
      hours: round1(preview.accHours + dtH),
      autoVolWan: round2(preview.accVolWan + preview.lastFlow * dtH * 0.36),
    }
  }

  const DispatchPage = {
    name: 'FieldProjectDispatchV5Page',
    data() {
      const catalog = buildEngineeringCatalog()
      const typhoons = (window.FieldTyphoonStore && typeof window.FieldTyphoonStore.read === 'function')
        ? (window.FieldTyphoonStore.read() || [])
        : [{ id: 'ty-5', name: '烟花', code: '202631', type: 'typhoon', startTime: '2026-12-01 08:00', endTime: '' }]
      const store = loadStore(catalog)
      const qs = new URLSearchParams(location.search)
      const qsEventId = qs.get('eventId') || ''
      const qsProjectName = qs.get('projectName') || ''
      const evHit = qsEventId && typhoons.find((t) => t.id === qsEventId)
      const defaultFloodId = (evHit || typhoons.find((t) => t.id === 'ty-5') || typhoons.find((t) => !t.endTime) || typhoons[0] || {}).id || 'ty-5'
      const projHit = qsProjectName && catalog.find((p) => p.name === qsProjectName)
      const defaultProject = projHit || catalog.find((p) => p.name === '四明湖水库') || catalog[0] || null
      return {
        catalog,
        typhoons,
        store,
        dispatchMode: 'flood',
        selectedEventId: defaultFloodId,
        benefitScene: 'supply',
        benefitScenes: BENEFIT_SCENES,
        timelineFilters: TIMELINE_FILTERS,
        timelineFilter: 'all',
        typeFilter: 'all',
        keyword: '',
        page: 1,
        pageSize: 10,
        selectedProjectId: defaultProject ? defaultProject.id : '',
        modalVisible: Boolean(projHit),
        rightTab: 'records',
        timelineDesc: true,
        // 内联状态变更 / 编辑表单
        formOpen: false,
        formMode: 'new',
        editingOpId: '',
        batchOpeningVal: 0.5,
        form: {
          opType: '开启',
          opTime: '',
          openCount: 1,
          openings: [0.5],
          cycleVolumeWan: 0,
          operator: currentUserName(),
          basis: '',
          attachments: [],
        },
        formAutoVolHint: { hours: 0, autoVolWan: 0 },
        // 复核累计水量编辑
        reviewEditing: false,
        reviewDraftVal: 0,
        uploadMode: 'form',
        uploadTargetOpId: '',
      }
    },
    computed: {
      contextKey() {
        return this.dispatchMode === 'flood'
          ? `flood:${this.selectedEventId || 'default'}`
          : `benefit:${this.benefitScene || 'supply'}`
      },
      currentContext() {
        if (!this.store.contexts[this.contextKey]) {
          this.store.contexts[this.contextKey] = {
            calcTime: FALLBACK_REF_TIME,
            eventsByProject: {},
            monitoredVolumeByProject: {},
            reviewedVolumeByProject: {},
          }
        }
        const ctx = this.store.contexts[this.contextKey]
        if (!ctx.monitoredVolumeByProject) ctx.monitoredVolumeByProject = {}
        if (!ctx.reviewedVolumeByProject) ctx.reviewedVolumeByProject = {}
        return ctx
      },
      typhoonOptions() {
        return this.typhoons.map((t) => ({
          label: (window.FieldTyphoonStore && FieldTyphoonStore.eventDisplayLabel)
            ? FieldTyphoonStore.eventDisplayLabel(t)
            : `${t.name}（${t.code}）`,
          value: t.id,
        }))
      },
      activeTyphoon() {
        return this.typhoons.find((t) => t.id === this.selectedEventId) || null
      },
      activeBenefitLabel() {
        return (this.benefitScenes.find((s) => s.value === this.benefitScene) || {}).label || '供水补水'
      },
      eventStartTime() {
        if (this.dispatchMode === 'flood' && this.activeTyphoon && this.activeTyphoon.startTime) {
          return this.activeTyphoon.startTime
        }
        return '2026-12-01 00:00'
      },
      projectRows() {
        const ctx = this.currentContext
        const eventsMap = ctx.eventsByProject || {}
        const monMap = ctx.monitoredVolumeByProject || {}
        const revMap = ctx.reviewedVolumeByProject || {}
        const boundaryMap = loadStationBoundaryMap()
        return this.catalog.map((proj) => {
          const ops = eventsMap[proj.id] || []
          const stats = computeProjectStats(proj, ops)
          const cycleVol = round2(stats.settledVolumeWan || 0)
          const storedMon = monMap[proj.id]
          const monitoredVol = storedMon != null ? round2(storedMon) : (cycleVol > 0 ? round2(cycleVol * 1.03) : 0)
          const revObj = revMap[proj.id]
          const isReviewed = Boolean(revObj && Number.isFinite(Number(revObj.value)))
          const reviewedVol = isReviewed ? round2(Number(revObj.value)) : cycleVol
          const monitorSource = resolveFlowMonitorSource(proj, boundaryMap)
          const isBoundary = Boolean(monitorSource.isBoundary)
          let diffPctText = ''
          if (monitoredVol > 0) {
            const pct = ((reviewedVol - monitoredVol) / monitoredVol) * 100
            diffPctText = `较监测 ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`
          }
          const reconciliation = {
            cycleVol,
            monitoredVol,
            reviewedVol,
            isReviewed,
            reviewer: (revObj && revObj.reviewer) || '',
            reviewedAt: (revObj && revObj.reviewedAt) || '',
            diffPctText,
            monitorSource,
          }
          return {
            ...proj,
            isBoundary,
            opsCount: ops.length,
            stats,
            reconciliation,
            effectiveVolumeWan: reviewedVol,
          }
        })
      },
      filteredProjects() {
        const kw = String(this.keyword || '').trim().toLowerCase()
        return this.projectRows.filter((p) => {
          if (this.typeFilter !== 'all' && p.type !== this.typeFilter) return false
          if (kw && !p.name.toLowerCase().includes(kw) && !(p.code || '').toLowerCase().includes(kw)) return false
          return true
        })
      },
      pagedProjects() {
        const start = (this.page - 1) * this.pageSize
        return this.filteredProjects.slice(start, start + this.pageSize)
      },
      typeCounts() {
        return {
          all: this.catalog.length,
          reservoir: this.catalog.filter((p) => p.type === 'reservoir').length,
          sluice: this.catalog.filter((p) => p.type === 'sluice').length,
          pump: this.catalog.filter((p) => p.type === 'pump').length,
        }
      },
      kpiCards() {
        const isFlood = this.dispatchMode === 'flood'
        const rows = this.projectRows
        const resRows = rows.filter((p) => p.type === 'reservoir')
        const slRows = rows.filter((p) => p.type === 'sluice')
        const pmRows = rows.filter((p) => p.type === 'pump')

        const resTotalVol = round1(resRows.reduce((s, p) => s + p.effectiveVolumeWan, 0))
        const slTotalVol = round1(slRows.reduce((s, p) => s + p.effectiveVolumeWan, 0))
        const pmTotalVol = round1(pmRows.reduce((s, p) => s + p.effectiveVolumeWan, 0))
        const networkVol = round1(slTotalVol + pmTotalVol)

        const runningSluices = slRows.filter((p) => p.stats.isRunning)
        const sluiceOpenHoles = runningSluices.reduce((s, p) => s + p.stats.currentOpenCount, 0)
        const runningPumps = pmRows.filter((p) => p.stats.isRunning)
        const pumpOpenUnits = runningPumps.reduce((s, p) => s + p.stats.currentOpenCount, 0)
        const pumpFlow = round1(pmRows.reduce((s, p) => s + p.stats.currentFlow, 0))

        const boundaryRows = rows.filter((p) => p.isBoundary)
        const activeBoundary = boundaryRows.filter((p) => p.stats.currentFlow > 0)
        const boundaryFlow = round1(boundaryRows.reduce((s, p) => s + p.stats.currentFlow, 0))
        const boundaryNames = activeBoundary.length
          ? activeBoundary.slice(0, 3).map((p) => p.name).join('、') + (activeBoundary.length > 3 ? ` 等${activeBoundary.length}座` : '')
          : (boundaryRows.length ? '当前无在运边界测流工程' : '当前无关联边界测流站的工程')

        return [
          {
            key: 'resVol',
            label: isFlood ? '水库总泄量' : '水库总放水量',
            value: resTotalVol.toFixed(1),
            unit: '万方',
            sub: '按最终复核/闭环口径汇总',
            tone: 'primary',
          },
          {
            key: 'netVol',
            label: isFlood ? '河网共排水' : '河网引调水量',
            value: networkVol.toFixed(1),
            unit: '万方',
            sub: `闸排 ${slTotalVol.toFixed(1)} + 泵排 ${pmTotalVol.toFixed(1)} 万方`,
            tone: 'cyan',
          },
          {
            key: 'gatePumpOpen',
            label: '闸/泵开启数量',
            value: `${runningSluices.length} / ${runningPumps.length}`,
            unit: '座',
            sub: `开启 ${sluiceOpenHoles} 孔 · 运行 ${pumpOpenUnits} 台`,
            tone: 'success',
          },
          {
            key: 'pumpFlow',
            label: '泵站估算总流量',
            value: pumpFlow.toFixed(1),
            unit: 'm³/s',
            sub: '按在运泵组额定流量汇总',
            tone: 'warning',
          },
          {
            key: 'boundaryFlow',
            label: isFlood ? '边界估算流量' : '边界引排流量',
            value: boundaryFlow.toFixed(2),
            unit: 'm³/s',
            sub: boundaryNames,
            tone: 'purple',
          },
        ]
      },
      selectedProject() {
        return this.projectRows.find((p) => p.id === this.selectedProjectId) || this.projectRows[0] || null
      },
      selectedVolTerm() {
        return this.selectedProject ? volumeTerm(this.selectedProject.type, this.dispatchMode) : '过流总水量'
      },
      selectedUnitWord() {
        return this.selectedProject ? unitWord(this.selectedProject.type) : '孔'
      },
      selectedCountLabel() {
        return this.selectedProject ? countLabel(this.selectedProject.type) : '开启孔数'
      },
      selectedOpsNodes() {
        return (this.selectedProject && this.selectedProject.stats && this.selectedProject.stats.timelineNodes) || []
      },
      /**
       * 三口径水量核对：启闭轮次累计 / 场次监测累计 / 最终复核累计
       */
      selectedReconciliation() {
        const proj = this.selectedProject
        if (!proj || !proj.reconciliation) {
          return {
            cycleVol: 0,
            monitoredVol: 0,
            reviewedVol: 0,
            isReviewed: false,
            reviewer: '',
            reviewedAt: '',
            diffPctText: '',
            monitorSource: resolveFlowMonitorSource(null),
          }
        }
        return proj.reconciliation
      },
      /**
       * 时间轴基线起点节点 + 按状态筛选后的节点列表
       */
      timelineNodes() {
        const proj = this.selectedProject
        if (!proj) return []
        const rawNodes = this.selectedOpsNodes.slice()
        const u = unitWord(proj.type)
        const baselineNode = {
          id: `baseline-${this.contextKey}-${proj.id}`,
          isBaseline: true,
          isClose: false,
          opTime: this.eventStartTime,
          opType: this.dispatchMode === 'flood' ? '场次起始' : '调度起始',
          label: this.dispatchMode === 'flood'
            ? `场次「${(this.activeTyphoon && this.activeTyphoon.name) || '当前'}」启动时刻工程状态：关闭（${countLabel(proj.type)} 0 / ${proj.totalCount} ${u}）`
            : `兴利调度「${this.activeBenefitLabel}」启动时刻工程状态：关闭（${countLabel(proj.type)} 0 / ${proj.totalCount} ${u}）`,
          operator: '系统基线',
          attachments: [],
        }

        const filtered = this.timelineFilter === 'all'
          ? [baselineNode].concat(rawNodes)
          : rawNodes.filter((n) => n.opType === this.timelineFilter)

        return this.timelineDesc ? filtered.slice().reverse() : filtered
      },
      currentConditionText() {
        if (!this.selectedProject) return ''
        const st = this.selectedProject.stats
        const u = unitWord(this.selectedProject.type)
        if (!st.isRunning) {
          return `当前未开启（0 / ${this.selectedProject.totalCount} ${u}）`
        }
        if (this.selectedProject.type === 'pump') {
          return `运行 ${st.currentOpenCount} / ${this.selectedProject.totalCount} ${u}`
        }
        return `开启 ${st.currentOpenCount} / ${this.selectedProject.totalCount} ${u} · 开度 ${formatOpenings(st.currentOpenings)}`
      },
      formTitle() {
        if (this.formMode === 'edit') return `编辑操作记录（${this.form.opType}）`
        if (this.form.opType === '关闭') return `运行状态变更：关闭（核算本轮${this.selectedVolTerm}）`
        return `运行状态变更：${this.form.opType}`
      },
      canActionMap() {
        const running = Boolean(this.selectedProject && this.selectedProject.stats.isRunning)
        return {
          开启: !running,
          加大流量: running,
          减少流量: running,
          关闭: running,
        }
      },
    },
    watch: {
      selectedProjectId() {
        this.formOpen = false
        this.reviewEditing = false
      },
      contextKey() {
        this.page = 1
        this.formOpen = false
        this.reviewEditing = false
      },
      typeFilter() { this.page = 1 },
      keyword() { this.page = 1 },
    },
    mounted() {
      this._syncArchive = () => {
        this.catalog = buildEngineeringCatalog()
      }
      window.addEventListener('storage', this._syncArchive)
      window.addEventListener('focus', this._syncArchive)
    },
    beforeUnmount() {
      if (this._syncArchive) {
        window.removeEventListener('storage', this._syncArchive)
        window.removeEventListener('focus', this._syncArchive)
      }
    },
    methods: {
      typeColor(type) { return TYPE_COLOR[type] || 'arcoblue' },
      opTagColor(opType) { return OP_TAG_COLOR[opType] || 'arcoblue' },
      shortStamp,
      unitWord,
      countLabel,
      formatOpenings,
      formatOpeningsFull,
      volumeTermOf(type) { return volumeTerm(type, this.dispatchMode) },
      selectProject(row) {
        this.selectedProjectId = row.id
        this.modalVisible = true
        this.formOpen = false
        this.reviewEditing = false
      },
      closeModal() {
        this.modalVisible = false
        this.formOpen = false
        this.reviewEditing = false
      },
      onModeChange(val) {
        this.dispatchMode = val
        this.formOpen = false
        this.reviewEditing = false
      },
      defaultNextTime() {
        const st = this.selectedProject && this.selectedProject.stats
        const baseMs = st && Number.isFinite(st.lastOpMs)
          ? st.lastOpMs + 3600000
          : parseMs(this.eventStartTime) + 3600000
        return formatStamp(Number.isFinite(baseMs) ? baseMs : Date.now())
      },
      resizeOpenings(arr, count, fallbackVal) {
        const target = Math.max(1, Math.round(Number(count) || 1))
        const fb = round2(fallbackVal != null ? fallbackVal : 0.5)
        const base = Array.isArray(arr) ? arr.slice(0, target) : []
        while (base.length < target) {
          base.push(base.length ? round2(base[base.length - 1]) : fb)
        }
        return base
      },
      openActionForm(opType) {
        const proj = this.selectedProject
        if (!proj || !this.canActionMap[opType]) return
        const st = proj.stats
        const isPump = proj.type === 'pump'
        const nextTime = this.defaultNextTime()
        let openCount = 1
        let openings = []

        if (opType === '开启') {
          openCount = 1
          openings = isPump ? [] : [0.5]
        } else if (opType === '加大流量') {
          openCount = Math.min(proj.totalCount, Math.max(1, st.currentOpenCount + (st.currentOpenCount < proj.totalCount ? 1 : 0)))
          if (!isPump) {
            const raised = (st.currentOpenings || []).map((v) => round2(Math.min(proj.maxOpening, v + 0.2)))
            openings = this.resizeOpenings(raised, openCount, raised.length ? raised[raised.length - 1] : 0.6)
          }
        } else if (opType === '减少流量') {
          openCount = Math.max(1, st.currentOpenCount - (st.currentOpenCount > 1 ? 1 : 0))
          if (!isPump) {
            const lowered = (st.currentOpenings || []).map((v) => round2(Math.max(0.1, v - 0.15)))
            openings = this.resizeOpenings(lowered, openCount, lowered.length ? lowered[0] : 0.4)
          }
        } else if (opType === '关闭') {
          openCount = 0
          openings = []
        }

        const est = opType === '关闭'
          ? estimateCloseCycle(st.activeCyclePreview, nextTime)
          : { hours: 0, autoVolWan: 0 }

        this.formMode = 'new'
        this.editingOpId = ''
        this.batchOpeningVal = openings.length ? openings[0] : 0.5
        this.formAutoVolHint = est
        this.form = {
          opType,
          opTime: nextTime,
          openCount,
          openings,
          cycleVolumeWan: opType === '关闭' ? est.autoVolWan : null,
          operator: currentUserName(),
          basis: '',
          attachments: [],
        }
        this.formOpen = true
        this.rightTab = 'records'
      },
      openEditForm(node) {
        const proj = this.selectedProject
        if (!proj) return
        const rawList = (this.currentContext.eventsByProject && this.currentContext.eventsByProject[proj.id]) || []
        const raw = rawList.find((o) => o.id === node.id)
        if (!raw) return
        const isPump = proj.type === 'pump'
        const isClose = raw.opType === '关闭'
        const cnt = isClose ? 0 : Math.max(1, Math.round(Number(raw.openCount) || 1))
        const opsArr = (isPump || isClose) ? [] : this.resizeOpenings(raw.openings, cnt, 0.5)
        const autoHint = isClose
          ? { hours: node.cycleDurationH || 0, autoVolWan: node.autoVolWan != null ? node.autoVolWan : (raw.cycleVolumeWan || 0) }
          : { hours: 0, autoVolWan: 0 }

        this.formMode = 'edit'
        this.editingOpId = raw.id
        this.batchOpeningVal = opsArr.length ? opsArr[0] : 0.5
        this.formAutoVolHint = autoHint
        this.form = {
          opType: raw.opType,
          opTime: raw.opTime,
          openCount: cnt,
          openings: opsArr,
          cycleVolumeWan: isClose ? (raw.cycleVolumeWan != null ? round2(raw.cycleVolumeWan) : autoHint.autoVolWan) : null,
          operator: raw.operator || currentUserName(),
          basis: raw.basis || '',
          attachments: Array.isArray(raw.attachments) ? clone(raw.attachments) : [],
        }
        this.formOpen = true
        this.rightTab = 'records'
      },
      onFormCountChange(val) {
        const proj = this.selectedProject
        if (!proj || proj.type === 'pump' || this.form.opType === '关闭') return
        const n = Math.max(1, Math.min(proj.totalCount, Math.round(Number(val) || 1)))
        this.form.openings = this.resizeOpenings(this.form.openings, n, 0.5)
      },
      applyBatchOpening() {
        const proj = this.selectedProject
        if (!proj || proj.type === 'pump') return
        const v = round2(Math.max(0.05, Math.min(proj.maxOpening, Number(this.batchOpeningVal) || 0.5)))
        this.form.openings = Array.from({ length: Math.max(1, this.form.openCount) }, () => v)
        ArcoVue.Message.success(`已将全部 ${this.form.openCount} 孔开度统一填入为 ${v.toFixed(2)} m`)
      },
      onFormTimeChange(val) {
        if (this.formMode === 'new' && this.form.opType === '关闭' && this.selectedProject) {
          const est = estimateCloseCycle(this.selectedProject.stats.activeCyclePreview, val)
          this.formAutoVolHint = est
          this.form.cycleVolumeWan = est.autoVolWan
        }
      },
      submitForm() {
        const proj = this.selectedProject
        if (!proj) return
        const isPump = proj.type === 'pump'
        const opType = this.form.opType
        const opTime = String(this.form.opTime || '').trim()
        const opMs = parseMs(opTime)
        if (!Number.isFinite(opMs)) {
          ArcoVue.Message.warning('请选择有效的操作时间')
          return
        }

        let normalizedOpenings = []
        if (opType !== '关闭') {
          const count = Math.round(Number(this.form.openCount) || 0)
          if (count < 1 || count > proj.totalCount) {
            ArcoVue.Message.warning(`${countLabel(proj.type)}须在 1 ~ ${proj.totalCount} ${unitWord(proj.type)}之间`)
            return
          }
          if (!isPump) {
            normalizedOpenings = this.resizeOpenings(this.form.openings, count, 0.5)
            for (let i = 0; i < normalizedOpenings.length; i += 1) {
              const v = Number(normalizedOpenings[i])
              if (!Number.isFinite(v) || v <= 0) {
                ArcoVue.Message.warning(`请填写第 ${i + 1} 个开启孔洞的有效开度（> 0 m）`)
                return
              }
              if (v > proj.maxOpening * 1.05) {
                ArcoVue.Message.warning(`孔 ${i + 1} 开度超过档案上限（${proj.maxOpening} m）`)
                return
              }
            }
          }
          if (this.formMode === 'new' && Number.isFinite(proj.stats.lastOpMs) && opMs < proj.stats.lastOpMs) {
            ArcoVue.Message.warning('新操作时间不能早于上一条操作记录时间')
            return
          }
        } else {
          if (this.formMode === 'new' && proj.stats.activeCyclePreview && opMs < proj.stats.activeCyclePreview.lastMs) {
            ArcoVue.Message.warning('关闭时间不能早于本轮上次操作时间')
            return
          }
          const vol = Number(this.form.cycleVolumeWan)
          if (!Number.isFinite(vol) || vol < 0) {
            ArcoVue.Message.warning(`请输入有效的本轮${volumeTerm(proj.type, this.dispatchMode)}（万方）`)
            return
          }
        }

        if (!this.currentContext.eventsByProject) this.currentContext.eventsByProject = {}
        const list = clone(this.currentContext.eventsByProject[proj.id] || [])
        const operator = String(this.form.operator || currentUserName()).trim() || '值班员'
        const basis = String(this.form.basis || '').trim()
        const payload = {
          opType,
          openCount: opType === '关闭' ? 0 : Math.round(Number(this.form.openCount) || 1),
          openings: (isPump || opType === '关闭') ? [] : normalizedOpenings,
          opTime,
          cycleVolumeWan: opType === '关闭' ? round2(this.form.cycleVolumeWan) : null,
          operator,
          basis,
          attachments: clone(this.form.attachments || []),
        }

        if (this.formMode === 'edit' && this.editingOpId) {
          const idx = list.findIndex((o) => o.id === this.editingOpId)
          if (idx >= 0) list[idx] = { ...list[idx], ...payload }
        } else {
          list.push(makeRow(payload))
        }

        this.currentContext.eventsByProject[proj.id] = list
        const vTerm = volumeTerm(proj.type, this.dispatchMode)
        saveStore(this.store)
        this.formOpen = false
        ArcoVue.Message.success(
          opType === '关闭'
            ? `已记录「关闭」并结算本轮${vTerm} ${payload.cycleVolumeWan.toFixed(2)} 万方`
            : `已记录「${opType}」状态变更`,
        )
      },
      deleteOp(node) {
        const proj = this.selectedProject
        if (!proj) return
        ArcoVue.Modal.confirm({
          title: '删除操作记录',
          content: `确认删除 ${shortStamp(node.opTime)} 的「${node.opType}」记录？删除后将重算该工程启闭轮次与累计水量。`,
          okText: '确认删除',
          onOk: () => {
            const list = (this.currentContext.eventsByProject && this.currentContext.eventsByProject[proj.id]) || []
            this.currentContext.eventsByProject[proj.id] = list.filter((o) => o.id !== node.id)
            if (this.editingOpId === node.id) this.formOpen = false
            saveStore(this.store)
            ArcoVue.Message.success('已删除操作记录并重算统计')
          },
        })
      },
      openReviewEditor() {
        this.reviewDraftVal = this.selectedReconciliation.reviewedVol
        this.reviewEditing = true
      },
      saveReviewVolume() {
        const proj = this.selectedProject
        if (!proj) return
        const val = Number(this.reviewDraftVal)
        if (!Number.isFinite(val) || val < 0) {
          ArcoVue.Message.warning('请输入有效的复核累计水量（万方）')
          return
        }
        this.currentContext.reviewedVolumeByProject[proj.id] = {
          value: round2(val),
          reviewedAt: formatStamp(new Date()),
          reviewer: currentUserName(),
        }
        saveStore(this.store)
        this.reviewEditing = false
        ArcoVue.Message.success(`已保存最终复核累计水量：${val.toFixed(2)} 万方`)
      },
      triggerFormUpload() {
        this.uploadMode = 'form'
        this.uploadTargetOpId = ''
        if (this.$refs.opFileInput) {
          this.$refs.opFileInput.value = ''
          this.$refs.opFileInput.click()
        }
      },
      triggerRowUpload(opId) {
        this.uploadMode = 'row'
        this.uploadTargetOpId = opId
        if (this.$refs.opFileInput) {
          this.$refs.opFileInput.value = ''
          this.$refs.opFileInput.click()
        }
      },
      onOpFilesSelected(evt) {
        const files = evt && evt.target && evt.target.files
        if (!files || !files.length) return
        const nowStr = formatStamp(new Date())
        const atts = Array.from(files).map((f) => makeAtt(f.name, formatFileSize(f.size), nowStr))

        if (this.uploadMode === 'form') {
          this.form.attachments = (this.form.attachments || []).concat(atts)
          ArcoVue.Message.success(`已添加 ${atts.length} 个附件`)
          return
        }
        const proj = this.selectedProject
        if (!proj || !this.uploadTargetOpId) return
        const list = (this.currentContext.eventsByProject && this.currentContext.eventsByProject[proj.id]) || []
        const target = list.find((o) => o.id === this.uploadTargetOpId)
        if (!target) return
        if (!Array.isArray(target.attachments)) target.attachments = []
        target.attachments.push(...atts)
        saveStore(this.store)
        ArcoVue.Message.success(`已为该条记录补传 ${atts.length} 个附件`)
      },
      removeFormAttachment(attId) {
        this.form.attachments = (this.form.attachments || []).filter((a) => a.id !== attId)
      },
      removeRowAttachment(opId, attId) {
        const proj = this.selectedProject
        if (!proj) return
        const list = (this.currentContext.eventsByProject && this.currentContext.eventsByProject[proj.id]) || []
        const target = list.find((o) => o.id === opId)
        if (!target || !Array.isArray(target.attachments)) return
        target.attachments = target.attachments.filter((a) => a.id !== attId)
        saveStore(this.store)
      },
      exportCsv() {
        const headers = ['工程名称', '类型', '运行状态', '开启孔数/泵组', '开度', '最近操作时间', '操作人', '累计水量(万方)']
        const lines = [headers.join(',')]
        this.filteredProjects.forEach((p) => {
          const u = unitWord(p.type)
          const openText = p.stats.isRunning ? `${p.stats.currentOpenCount} / ${p.totalCount} ${u}` : `0 / ${p.totalCount} ${u}`
          const openingText = p.type === 'pump' || !p.stats.isRunning ? '—' : formatOpenings(p.stats.currentOpenings)
          lines.push([
            p.name,
            p.typeLabel,
            p.stats.statusLabel,
            openText,
            openingText,
            p.stats.lastOpTime ? shortStamp(p.stats.lastOpTime) : '—',
            p.stats.lastOpOperator || '—',
            p.effectiveVolumeWan > 0 ? p.effectiveVolumeWan.toFixed(2) : (p.stats.activeCycleCount > 0 ? '关闭后结算' : '—'),
          ].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
        })
        const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `工程调度统计_${this.dispatchMode === 'flood' ? '防洪' : '兴利'}_${formatStamp(new Date()).slice(0, 10)}.csv`
        a.click()
        URL.revokeObjectURL(url)
        ArcoVue.Message.success('已导出当前工程调度统计 CSV')
      },
      resetDemo() {
        ArcoVue.Modal.confirm({
          title: '重置示例数据',
          content: '将清空本地修改并恢复默认工程调度示例记录（含多孔开度、监测与复核水量及附件），是否继续？',
          okText: '确认重置',
          onOk: () => {
            this.store = buildSeedStore(this.catalog)
            saveStore(this.store)
            this.formOpen = false
            this.reviewEditing = false
            this.timelineFilter = 'all'
            ArcoVue.Message.success('已恢复默认示例数据')
          },
        })
      },
    },
    template: `
      <div class="pd-page">
        <input ref="opFileInput" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx" hidden @change="onOpFilesSelected" />

        <!-- 顶部调度模式与场次上下文栏 -->
        <a-card class="general-card pro-page-card pd-panel">
          <div class="pd-context-bar">
            <div class="pd-context-left">
              <a-radio-group :model-value="dispatchMode" type="button" @change="onModeChange">
                <a-radio value="flood">防洪调度</a-radio>
                <a-radio value="benefit">兴利调度</a-radio>
              </a-radio-group>

              <div v-if="dispatchMode === 'flood'" class="pd-context-field">
                <span>关联场次</span>
                <a-select
                  v-model="selectedEventId"
                  :options="typhoonOptions"
                  placeholder="选择台风/洪水场次"
                  allow-search
                  style="width: 210px;"
                />
              </div>
              <div v-else class="pd-context-field">
                <span>调度类别</span>
                <a-select
                  v-model="benefitScene"
                  :options="benefitScenes"
                  allow-search
                  style="width: 160px;"
                />
              </div>

              <span v-if="dispatchMode === 'flood' && activeTyphoon" class="pd-context-meta">
                <span>场次起止：{{ shortStamp(activeTyphoon.startTime) }} ~ {{ activeTyphoon.endTime ? shortStamp(activeTyphoon.endTime) : '进行中' }}</span>
              </span>
            </div>

            <div class="pd-context-right">
              <a-input-search v-model="keyword" placeholder="搜索工程名称" allow-clear style="width: 180px;" />
              <a-button @click="exportCsv">
                <template #icon><icon-download /></template>导出台账
              </a-button>
              <a-button @click="resetDemo">
                <template #icon><icon-refresh /></template>重置示例
              </a-button>
            </div>
          </div>
        </a-card>

        <!-- 顶部 5 项核心汇总 KPI -->
        <div class="pd-kpi-grid" aria-label="工程调度汇总指标">
          <div v-for="k in kpiCards" :key="k.key" class="pd-kpi-card" :class="'is-' + k.tone">
            <span class="pd-kpi-label"><i class="pd-kpi-dot"></i>{{ k.label }}</span>
            <span class="pd-kpi-val">{{ k.value }}<em>{{ k.unit }}</em></span>
            <span class="pd-kpi-sub" :title="k.sub">{{ k.sub }}</span>
          </div>
        </div>

        <!-- 全宽分页工程调度列表 -->
        <a-card class="general-card pro-page-card pd-panel">
          <div class="pd-list-head">
            <h2 class="pro-menu-title">工程调度列表</h2>
            <a-space size="small" wrap>
              <a-radio-group v-model="typeFilter" type="button" size="small">
                <a-radio value="all">全部 ({{ typeCounts.all }})</a-radio>
                <a-radio value="reservoir">水库 ({{ typeCounts.reservoir }})</a-radio>
                <a-radio value="sluice">水闸 ({{ typeCounts.sluice }})</a-radio>
                <a-radio value="pump">泵站 ({{ typeCounts.pump }})</a-radio>
              </a-radio-group>
            </a-space>
          </div>

          <div class="pd-table-wrap">
            <table class="pd-edit-table pd-list-table pd-list-table--full">
              <thead>
                <tr>
                  <th style="min-width:142px;">工程名称</th>
                  <th style="width:68px;">类型</th>
                  <th style="width:82px;">运行状态</th>
                  <th style="width:110px;">开启孔数/泵组</th>
                  <th style="width:138px;">开度</th>
                  <th style="width:112px;">最近操作时间</th>
                  <th style="width:84px;">操作人</th>
                  <th style="width:146px;">累计水量</th>
                  <th style="width:82px;text-align:center;">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in pagedProjects"
                  :key="row.id"
                  class="pd-proj-row"
                  :class="{ 'is-selected': selectedProject && selectedProject.id === row.id }"
                  @click="selectProject(row)"
                >
                  <td>
                    <span class="pd-proj-name-cell">
                      <span>{{ row.name }}</span>
                      <a-tag
                        v-if="row.isBoundary"
                        size="mini"
                        color="purple"
                        :title="row.reconciliation && row.reconciliation.monitorSource ? row.reconciliation.monitorSource.subText : ''"
                      >边界</a-tag>
                    </span>
                  </td>
                  <td><a-tag size="small" :color="typeColor(row.type)">{{ row.typeLabel }}</a-tag></td>
                  <td>
                    <span class="pd-status-pill" :class="'is-' + row.stats.status">
                      <i class="pd-sdot"></i>{{ row.stats.statusLabel }}
                    </span>
                  </td>
                  <td class="pd-num">
                    <span v-if="row.stats.isRunning">{{ row.stats.currentOpenCount }} / {{ row.totalCount }} {{ unitWord(row.type) }}</span>
                    <span v-else class="pd-muted">0 / {{ row.totalCount }} {{ unitWord(row.type) }}</span>
                  </td>
                  <td class="pd-num" :title="formatOpeningsFull(row.stats.currentOpenings)">
                    <span v-if="row.type !== 'pump' && row.stats.isRunning" class="pd-opening-cell">{{ formatOpenings(row.stats.currentOpenings) }}</span>
                    <span v-else class="pd-muted">—</span>
                  </td>
                  <td class="pd-num">
                    <span v-if="row.stats.lastOpTime">{{ shortStamp(row.stats.lastOpTime) }}</span>
                    <span v-else class="pd-muted">—</span>
                  </td>
                  <td>
                    <span v-if="row.stats.lastOpOperator">{{ row.stats.lastOpOperator }}</span>
                    <span v-else class="pd-muted">—</span>
                  </td>
                  <td class="pd-num">
                    <template v-if="row.effectiveVolumeWan > 0">
                      {{ row.effectiveVolumeWan.toFixed(2) }} 万方
                      <a-tag v-if="row.reconciliation && row.reconciliation.isReviewed" size="mini" color="green" style="margin-left:4px;">已复核</a-tag>
                    </template>
                    <span v-else-if="row.stats.activeCycleCount > 0" class="pd-muted">关闭后结算</span>
                    <span v-else class="pd-muted">—</span>
                  </td>
                  <td style="text-align:center;">
                    <a-button type="text" size="mini" @click.stop="selectProject(row)">操作记录</a-button>
                  </td>
                </tr>
                <tr v-if="!pagedProjects.length">
                  <td colspan="9" style="text-align:center;padding:28px;" class="pd-muted">暂无匹配工程</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="pd-pager">
            <a-pagination
              v-model:current="page"
              v-model:page-size="pageSize"
              :total="filteredProjects.length"
              :page-size-options="[10, 20, 50]"
              show-total
              show-page-size
            />
          </div>

          <p class="pd-list-note">
            说明：每次启闭按工程记录运行状态（开启 / 加大流量 / 减少流量 / 关闭）及开启孔数（支持逐孔开度）/运行泵组数；完成「开启 → 关闭」闭环后结算该次过流/下泄总水量（万方）。
          </p>
        </a-card>

        <!-- 居中带蒙层操作与追溯弹窗（参照水雨情测站详情弹窗交互） -->
        <a-modal
          v-model:visible="modalVisible"
          :width="1040"
          :top="40"
          :align-center="false"
          :footer="false"
          :mask="true"
          :mask-closable="true"
          modal-class="pd-op-modal"
          unmount-on-close
          @cancel="closeModal"
        >
          <template #title>
            <div v-if="selectedProject" class="pd-drawer-header-wrap">
              <div class="pd-detail-title-row">
                <span class="pd-detail-title">{{ selectedProject.name }}</span>
                <a-tag size="small" :color="typeColor(selectedProject.type)">{{ selectedProject.typeLabel }}</a-tag>
                <span class="pd-status-pill" :class="'is-' + selectedProject.stats.status">
                  <i class="pd-sdot"></i>{{ selectedProject.stats.statusLabel }}
                </span>
              </div>
              <span class="pd-detail-sub">{{ selectedProject.metaText }}</span>
            </div>
          </template>

          <template v-if="selectedProject">
            <a-tabs v-model:active-key="rightTab" class="pd-detail-tabs" size="small">
              <!-- Tab 1: 操作记录（含三口径水量核对汇总，与顶部摘要实时对齐） -->
              <a-tab-pane key="records" title="操作记录">
                <div class="pd-recon-grid" aria-label="三口径水量核对汇总">
                  <div class="pd-recon-card">
                    <span class="pd-recon-label">启闭轮次总累计水量</span>
                    <span class="pd-recon-val">{{ selectedReconciliation.cycleVol.toFixed(2) }} <em>万方</em></span>
                    <span class="pd-recon-sub">已完结 {{ selectedProject.stats.closedCycleCount }} 轮启闭累加</span>
                  </div>
                  <div class="pd-recon-card">
                    <span class="pd-recon-label">{{ dispatchMode === 'flood' ? '场次监测累计水量' : '时段监测累计水量' }}</span>
                    <span class="pd-recon-val">{{ selectedReconciliation.monitoredVol.toFixed(2) }} <em>万方</em></span>
                    <span class="pd-recon-sub" :title="selectedReconciliation.monitorSource && selectedReconciliation.monitorSource.note">{{ selectedReconciliation.monitorSource ? selectedReconciliation.monitorSource.subText : '未关联测流站（暂按工情估算）' }}</span>
                  </div>
                  <div class="pd-recon-card is-highlight">
                    <div class="pd-recon-top">
                      <span class="pd-recon-label">最终复核累计水量</span>
                      <a-button v-if="!reviewEditing" type="text" size="mini" @click="openReviewEditor">复核修改</a-button>
                    </div>
                    <template v-if="!reviewEditing">
                      <span class="pd-recon-val">
                        {{ selectedReconciliation.reviewedVol.toFixed(2) }} <em>万方</em>
                        <a-tag v-if="selectedReconciliation.isReviewed" size="mini" color="green" style="margin-left:6px;vertical-align:middle;">已复核</a-tag>
                      </span>
                      <span class="pd-recon-sub">
                        {{ selectedReconciliation.diffPctText || '默认取启闭轮次累计值' }}
                        <template v-if="selectedReconciliation.isReviewed && selectedReconciliation.reviewer"> · {{ selectedReconciliation.reviewer }}</template>
                      </span>
                    </template>
                    <div v-else class="pd-recon-edit">
                      <a-input-number v-model="reviewDraftVal" :min="0" :precision="2" size="small" style="width:120px;" />
                      <a-space size="mini" wrap style="margin-top:6px;">
                        <a-button size="mini" @click="reviewDraftVal = selectedReconciliation.cycleVol">取启闭</a-button>
                        <a-button size="mini" @click="reviewDraftVal = selectedReconciliation.monitoredVol">取监测</a-button>
                        <a-button size="mini" type="primary" @click="saveReviewVolume">保存</a-button>
                        <a-button size="mini" type="text" @click="reviewEditing = false">取消</a-button>
                      </a-space>
                    </div>
                  </div>
                </div>

                <div class="pd-state-bar">
                  <span class="pd-state-info">{{ currentConditionText }}</span>
                  <a-space size="small">
                    <a-button size="small" type="primary" :disabled="!canActionMap['开启']" @click="openActionForm('开启')">开启</a-button>
                    <a-button size="small" :disabled="!canActionMap['加大流量']" @click="openActionForm('加大流量')">加大流量</a-button>
                    <a-button size="small" :disabled="!canActionMap['减少流量']" @click="openActionForm('减少流量')">减少流量</a-button>
                    <a-button size="small" status="danger" :disabled="!canActionMap['关闭']" @click="openActionForm('关闭')">关闭</a-button>
                  </a-space>
                </div>

                <!-- 内联状态变更 / 编辑表单 -->
                <div v-if="formOpen" class="pd-action-panel">
                  <div class="pd-action-panel-head">
                    <strong>{{ formTitle }}</strong>
                    <a-button type="text" size="mini" @click="formOpen = false">取消</a-button>
                  </div>

                  <div class="pd-action-grid">
                    <label class="pd-action-field">
                      <span>操作时间</span>
                      <a-date-picker
                        v-model="form.opTime"
                        show-time
                        format="YYYY-MM-DD HH:mm"
                        value-format="YYYY-MM-DD HH:mm"
                        size="small"
                        :allow-clear="false"
                        @change="onFormTimeChange"
                      />
                    </label>

                    <template v-if="form.opType !== '关闭'">
                      <label class="pd-action-field">
                        <span>{{ selectedCountLabel }}（共 {{ selectedProject.totalCount }} {{ selectedUnitWord }}）</span>
                        <a-input-number
                          v-model="form.openCount"
                          :min="1"
                          :max="selectedProject.totalCount"
                          :precision="0"
                          size="small"
                          @change="onFormCountChange"
                        />
                      </label>

                      <label class="pd-action-field">
                        <span>操作人</span>
                        <a-input v-model="form.operator" size="small" placeholder="值班员姓名" />
                      </label>

                      <!-- 多孔开度输入区（水库/水闸） -->
                      <div v-if="selectedProject.type !== 'pump'" class="pd-action-field pd-action-field--full">
                        <div class="pd-opening-head">
                          <span>开度（m）· 支持逐孔填写（当前 {{ form.openCount }} 孔）</span>
                          <div v-if="form.openCount >= 2" class="pd-opening-batch">
                            <span class="pd-muted">统一开度</span>
                            <a-input-number v-model="batchOpeningVal" :min="0.05" :max="selectedProject.maxOpening" :precision="2" :step="0.1" size="mini" style="width:76px;" />
                            <a-button size="mini" type="outline" @click="applyBatchOpening">批量填入</a-button>
                          </div>
                        </div>
                        <div class="pd-openings-wrap">
                          <label v-for="(val, i) in form.openings" :key="'hole-' + i" class="pd-opening-item">
                            <span>孔 {{ i + 1 }}</span>
                            <a-input-number
                              v-model="form.openings[i]"
                              :min="0.01"
                              :max="selectedProject.maxOpening"
                              :precision="2"
                              :step="0.1"
                              :hide-button="true"
                              size="small"
                            />
                          </label>
                        </div>
                      </div>
                    </template>

                    <template v-else>
                      <div class="pd-action-field">
                        <span>关闭后状态</span>
                        <div class="pd-action-static">0 {{ selectedUnitWord }}</div>
                      </div>
                      <label class="pd-action-field">
                        <span>操作人</span>
                        <a-input v-model="form.operator" size="small" placeholder="值班员姓名" />
                      </label>
                      <label class="pd-action-field pd-action-field--full">
                        <span>本轮过流{{ selectedVolTerm }}（万方）</span>
                        <a-input-number v-model="form.cycleVolumeWan" :min="0" :precision="2" size="small" style="max-width:220px;" />
                        <em class="pd-action-hint">
                          本轮历时 {{ formAutoVolHint.hours.toFixed(1) }} h · 分段积分参考值 {{ formAutoVolHint.autoVolWan.toFixed(2) }} 万方（可按实测核定修正）
                        </em>
                      </label>
                    </template>

                    <label class="pd-action-field pd-action-field--full">
                      <span>调度依据</span>
                      <a-input v-model="form.basis" size="small" placeholder="如：余防指〔2026〕1201-01号 / 候潮排水" allow-clear />
                    </label>
                  </div>

                  <div class="pd-action-footer">
                    <div class="pd-action-atts">
                      <a-button size="mini" type="outline" @click="triggerFormUpload">
                        <template #icon><icon-upload /></template>上传附件
                      </a-button>
                      <span v-for="att in form.attachments" :key="att.id" class="pd-att-chip" :title="att.name">
                        <span class="pd-att-chip-name">{{ att.name }}</span>
                        <button type="button" class="pd-att-del" title="移除附件" @click="removeFormAttachment(att.id)">×</button>
                      </span>
                    </div>
                    <a-space size="small">
                      <a-button size="small" @click="formOpen = false">取消</a-button>
                      <a-button size="small" type="primary" @click="submitForm">确认提交</a-button>
                    </a-space>
                  </div>
                </div>

                <!-- 工程级操作记录台账（无操作后流量列、无底部重复轮次表） -->
                <div class="pd-edit-scroll">
                  <table class="pd-edit-table pd-rec-table">
                    <thead>
                      <tr>
                        <th style="width:38px;text-align:center;">序号</th>
                        <th style="width:98px;">操作时间</th>
                        <th style="width:80px;">操作类型</th>
                        <th style="width:78px;">{{ selectedCountLabel }}</th>
                        <th v-if="selectedProject.type !== 'pump'" style="width:136px;">开度</th>
                        <th style="width:108px;">本轮{{ selectedVolTerm }}</th>
                        <th>附件</th>
                        <th style="width:88px;text-align:center;">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(node, idx) in selectedOpsNodes" :key="node.id">
                        <td style="text-align:center;color:var(--color-text-3);">{{ idx + 1 }}</td>
                        <td class="pd-num">{{ shortStamp(node.opTime) }}</td>
                        <td><a-tag size="small" :color="opTagColor(node.opType)">{{ node.opType }}</a-tag></td>
                        <td class="pd-num">
                          <template v-if="node.isClose">0 {{ selectedUnitWord }}</template>
                          <template v-else>{{ node.afterCount }} / {{ selectedProject.totalCount }} {{ selectedUnitWord }}</template>
                        </td>
                        <td v-if="selectedProject.type !== 'pump'" class="pd-num" :title="formatOpeningsFull(node.afterOpenings)">
                          <span class="pd-opening-cell">{{ node.isClose ? '—' : formatOpenings(node.afterOpenings) }}</span>
                        </td>
                        <td class="pd-num">
                          <strong v-if="node.cycleSettledVol !== null" style="color:rgb(var(--primary-6));">{{ node.cycleSettledVol.toFixed(2) }} 万方</strong>
                          <span v-else class="pd-muted">—</span>
                        </td>
                        <td>
                          <div class="pd-att-inline">
                            <span v-for="att in node.attachments" :key="att.id" class="pd-att-chip" :title="att.name + (att.sizeText ? ' (' + att.sizeText + ')' : '')">
                              <span class="pd-att-chip-name">{{ att.name }}</span>
                              <button type="button" class="pd-att-del" title="移除附件" @click="removeRowAttachment(node.id, att.id)">×</button>
                            </span>
                            <a-button type="text" size="mini" class="pd-row-upload-btn" @click="triggerRowUpload(node.id)">
                              <template #icon><icon-upload /></template>上传
                            </a-button>
                          </div>
                        </td>
                        <td style="text-align:center;white-space:nowrap;">
                          <a-button type="text" size="mini" @click="openEditForm(node)">编辑</a-button>
                          <a-button type="text" size="mini" status="danger" @click="deleteOp(node)">删除</a-button>
                        </td>
                      </tr>
                      <tr v-if="!selectedOpsNodes.length">
                        <td :colspan="selectedProject.type !== 'pump' ? 8 : 7" style="text-align:center;padding:24px;" class="pd-muted">
                          暂无调度操作记录，点击上方「开启」开始本轮调度
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </a-tab-pane>

              <!-- Tab 2: 调度时间轴（场次起始基线时间轴 + 状态筛选） -->
              <a-tab-pane key="timeline" title="调度时间轴">
                <div class="pd-sub-title pd-tl-head-controls">
                  <span>操作过程追溯时间轴（{{ timelineNodes.length }} 个节点）</span>
                  <a-space size="small" wrap>
                    <a-radio-group v-model="timelineFilter" type="button" size="mini">
                      <a-radio v-for="f in timelineFilters" :key="f.value" :value="f.value">{{ f.label }}</a-radio>
                    </a-radio-group>
                    <a-button size="mini" type="text" @click="timelineDesc = !timelineDesc">
                      {{ timelineDesc ? '倒序（最新在前）' : '正序（最早在前）' }}
                    </a-button>
                  </a-space>
                </div>

                <ul v-if="timelineNodes.length" class="pd-timeline-list">
                  <li
                    v-for="seg in timelineNodes"
                    :key="seg.id"
                    class="pd-tl-item"
                    :class="{ 'is-close': seg.isClose, 'is-baseline': seg.isBaseline }"
                  >
                    <div class="pd-tl-top">
                      <span>
                        <span class="pd-tl-time">{{ shortStamp(seg.opTime) }}</span>
                        <a-tag size="mini" :color="seg.isBaseline ? 'purple' : opTagColor(seg.opType)" style="margin-left:6px;">{{ seg.opType }}</a-tag>
                        <span v-if="!seg.isBaseline && seg.roundNo" class="pd-muted" style="margin-left:6px;font-size:11.5px;">第 {{ seg.roundNo }} 轮</span>
                      </span>
                      <span class="pd-muted" style="font-size:11.5px;">{{ seg.isBaseline ? '起始基线' : '操作人：' + seg.operator }}</span>
                    </div>
                    <div class="pd-tl-body">
                      <template v-if="seg.isBaseline">
                        <div class="pd-tl-diff">{{ seg.label }}</div>
                      </template>
                      <template v-else>
                        <div class="pd-tl-diff">
                          <template v-if="selectedProject.type === 'pump'">
                            运行泵组：{{ seg.beforeCount }} → {{ seg.afterCount }} {{ selectedUnitWord }}（共 {{ selectedProject.totalCount }} {{ selectedUnitWord }}）
                          </template>
                          <template v-else>
                            开启孔数：{{ seg.beforeCount }} → {{ seg.afterCount }} {{ selectedUnitWord }}（共 {{ selectedProject.totalCount }} {{ selectedUnitWord }}）
                            · 开度：{{ seg.beforeOpenings.length ? formatOpenings(seg.beforeOpenings) : '0.00 m' }} → {{ seg.afterOpenings.length ? formatOpenings(seg.afterOpenings) : '0.00 m' }}
                          </template>
                        </div>
                        <div class="pd-tl-vol">
                          <template v-if="seg.cycleSettledVol !== null">
                            本轮启闭闭环已完成（历时 {{ seg.cycleDurationH }} h）· 本轮过流{{ selectedVolTerm }} <b>{{ seg.cycleSettledVol.toFixed(2) }} 万方</b>
                          </template>
                          <template v-else>
                            本轮运行中，待执行「关闭」后结算{{ selectedVolTerm }}
                          </template>
                          <span v-if="seg.basis">· 依据：{{ seg.basis }}</span>
                        </div>
                        <div v-if="seg.attachments && seg.attachments.length" class="pd-tl-atts">
                          <span v-for="att in seg.attachments" :key="att.id" class="pd-att-chip" :title="att.name">
                            <icon-attachment style="font-size:11px;flex:none;" />
                            <span class="pd-att-chip-name">{{ att.name }}</span>
                          </span>
                        </div>
                      </template>
                    </div>
                  </li>
                </ul>
                <a-empty v-else description="当前筛选条件下暂无调度操作节点" />
              </a-tab-pane>
            </a-tabs>
          </template>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: cfg.pageKey,
    title: cfg.title,
    pageComponent: DispatchPage,
    breadcrumb: true,
  })
})()
