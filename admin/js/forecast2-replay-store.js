/**
 * 预报调度 2.0 · 洪后复盘与精度评定共享数据层（v2 多方案场次模型 · 单一真源）
 * - 以「台风/洪水场次」为主轴：新建复盘自动带入场次起止时间（可随时微调），无需手填成因。
 * - 基础归档：严格按统计起止时间动态统计全市面雨量 + 一大三中（四明湖/梁辉/陆埠/双溪口）四库区面雨量及同期实测水情、调令与工程启闭。
 * - 调度试算：统一承接本场次关联的多个「已推送预报调度方案」与「复盘试算方案（调度优化/目标反算）」，每套方案各自支持进入独立的「精度评定」二次编辑视图，每个已推送方案支持独立录入「复盘总结」。
 * - 国标精度评定（GB/T 22482-2008）：按 (taskId, runId) 独立核定并锁定，供「四预研判 > 精度评定」精准只读回显。
 */
;(function (global) {
  const REPLAY_KEY = 'yy.forecast2.replay.v2'
  const TYPICAL_FLOOD_KEY = 'yy.typicalFloods.v1'
  const DISPATCH_RECORD_KEY = 'yy.field.projectDispatch.v6'

  const DISPATCH_OP_COLOR = {
    开启: 'green',
    加大流量: 'orange',
    减少流量: 'arcoblue',
    关闭: 'gray',
  }

  const DISPATCH_SOURCE_META = {
    manual: { label: '人工录入', color: 'gray' },
    monitor: { label: '实时监测', color: 'cyan' },
    monitor_edited: { label: '监测·已改', color: 'orange' },
  }

  const DISPATCH_FALLBACK_CATALOG = [
    { id: '1', name: '四明湖水库', type: 'reservoir', totalCount: 3 },
    { id: '2', name: '梁辉水库', type: 'reservoir', totalCount: 2 },
    { id: '4', name: '陆埠水库', type: 'reservoir', totalCount: 2 },
    { id: '13', name: '双溪口水库', type: 'reservoir', totalCount: 3 },
    { id: '3', name: '车厩水库', type: 'reservoir', totalCount: 2 },
    { id: '15', name: '陶家路闸', type: 'sluice', totalCount: 7 },
    { id: '16', name: '临海浦闸', type: 'sluice', totalCount: 6 },
    { id: '5', name: '蜀山大闸', type: 'sluice', totalCount: 3 },
    { id: '22', name: '通明闸', type: 'sluice', totalCount: 4 },
    { id: '14', name: '姚江大闸', type: 'sluice', totalCount: 36 },
    { id: '17', name: '后海舍节制闸', type: 'sluice', totalCount: 7 },
    { id: '18', name: '侯青江节制闸', type: 'sluice', totalCount: 6 },
    { id: '19', name: '慈江大闸', type: 'sluice', totalCount: 4 },
    { id: '21', name: '上虞枢纽闸', type: 'sluice', totalCount: 6 },
    { id: '20', name: '斗门闸', type: 'sluice', totalCount: 3 },
    { id: '6', name: '丈亭闸', type: 'sluice', totalCount: 2 },
    { id: '25', name: '乐安湖泵站', type: 'pump', totalCount: 6 },
    { id: '24', name: '泗门泵站', type: 'pump', totalCount: 4 },
    { id: '26', name: '侯青江泵站', type: 'pump', totalCount: 4 },
    { id: '28', name: '慈江泵站', type: 'pump', totalCount: 4 },
    { id: '27', name: '上虞枢纽泵', type: 'pump', totalCount: 6 },
    { id: '23', name: '陶家路泵站', type: 'pump', totalCount: 5 },
    { id: '9', name: '梁辉泵站', type: 'pump', totalCount: 4 },
    { id: '10', name: '牟山湖泵站', type: 'pump', totalCount: 2 },
  ]

  function resolveDispatchProjectMetaMap() {
    const map = {}
    DISPATCH_FALLBACK_CATALOG.forEach((p) => {
      map[String(p.id)] = {
        id: String(p.id),
        name: p.name,
        type: p.type,
        totalCount: Number(p.totalCount || 1),
        unitWord: p.type === 'pump' ? '台' : '孔',
      }
    })
    try {
      const EA = global.EngineeringArchive
      const raw = EA && typeof EA.loadActive === 'function'
        ? EA.loadActive()
        : (EA && typeof EA.load === 'function' ? EA.load() : [])
      if (Array.isArray(raw)) {
        raw.forEach((r) => {
          if (!r || !r.id || (r.type !== 'reservoir' && r.type !== 'sluice' && r.type !== 'pump')) return
          let totalCount = 1
          if (r.type === 'reservoir') {
            const ds = Array.isArray(r.dischargeStructures) ? r.dischargeStructures : []
            totalCount = ds.length
              ? ds.reduce((sum, s) => sum + Math.max(1, Number((s && s.openingCount) || 1)), 0)
              : 1
          } else if (r.type === 'sluice') {
            const gates = Array.isArray(r.gates) ? r.gates : []
            totalCount = Math.max(1, Number(r.gateCount || gates.length || 1))
          } else {
            totalCount = Math.max(1, Number(r.unitCount || 1))
          }
          map[String(r.id)] = {
            id: String(r.id),
            name: r.name,
            type: r.type,
            totalCount,
            unitWord: r.type === 'pump' ? '台' : '孔',
          }
        })
      }
    } catch (_) { /* ignore */ }
    return map
  }

  function buildFallbackDispatchV6(eventId) {
    const isYanhua = !eventId || eventId === 'ty-5'
    if (isYanhua) {
      return [
        { projId: '1', projName: '四明湖水库', projType: 'reservoir', totalCount: 3, unitWord: '孔', monitoredVol: 104.20, reviewedVol: 101.80, note: '提前预泄腾库并错峰拦蓄', ops: [
          { opType: '开启', openCount: 1, openings: [0.5], opTime: '2026-08-10 10:00', operator: '陈工', basis: '余防指〔2026〕0810-01号', source: 'monitor_edited' },
          { opType: '加大流量', openCount: 2, openings: [0.65, 0.85], opTime: '2026-08-10 13:00', operator: '陈工', basis: '余防指〔2026〕0810-01号', source: 'monitor_edited' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 16:00', cycleVolumeWan: 99.36, operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '开启', openCount: 1, openings: [], opTime: '2026-08-10 18:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '2', projName: '梁辉水库', projType: 'reservoir', totalCount: 2, unitWord: '孔', monitoredVol: 62.15, reviewedVol: null, note: '维持安全泄量平稳错峰', ops: [
          { opType: '开启', openCount: 1, openings: [], opTime: '2026-08-10 09:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 15:30', cycleVolumeWan: 60.48, operator: '李工', basis: '水位降至汛限以下', source: 'monitor_edited' },
        ] },
        { projId: '15', projName: '陶家路闸', projType: 'sluice', totalCount: 7, unitWord: '孔', monitoredVol: 129.60, reviewedVol: null, note: '北排入杭州湾分泄平原涝水', ops: [
          { opType: '开启', openCount: 3, openings: [1.2, 1.2, 1.0], opTime: '2026-08-10 09:00', operator: '周工', basis: '候潮自排窗口开启', source: 'monitor_edited' },
          { opType: '减少流量', openCount: 2, openings: [], opTime: '2026-08-10 12:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 14:30', cycleVolumeWan: 125.28, operator: '周工', basis: '涨潮挡潮闭闸', source: 'monitor_edited' },
          { opType: '开启', openCount: 3, openings: [], opTime: '2026-08-10 17:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '16', projName: '临海浦闸', projType: 'sluice', totalCount: 6, unitWord: '孔', monitoredVol: 90.10, reviewedVol: null, note: '北排口门候潮自排', ops: [
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 09:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 14:00', cycleVolumeWan: 87.48, operator: '周工', basis: '涨潮闭闸', source: 'monitor_edited' },
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 17:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '5', projName: '蜀山大闸', projType: 'sluice', totalCount: 3, unitWord: '孔', monitoredVol: 81.40, reviewedVol: null, note: '调控姚江中游水位衔接', ops: [
          { opType: '开启', openCount: 2, openings: [0.9, 0.9], opTime: '2026-08-10 10:00', operator: '李工', basis: '姚江干流控泄', source: 'monitor_edited' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 15:00', cycleVolumeWan: 79.2, operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '开启', openCount: 1, openings: [], opTime: '2026-08-10 17:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '22', projName: '通明闸', projType: 'sluice', totalCount: 4, unitWord: '孔', monitoredVol: 18.60, reviewedVol: null, note: '辅助分泄西上河区来水', ops: [
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 13:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '14', projName: '姚江大闸', projType: 'sluice', totalCount: 36, unitWord: '孔', monitoredVol: 268.50, reviewedVol: null, note: '东泄总口门候潮排涝', ops: [
          { opType: '开启', openCount: 12, openings: Array(12).fill(0.95), opTime: '2026-08-10 10:00', operator: '赵工', basis: '东泄总口门候潮排涝', source: 'monitor_edited' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 15:00', cycleVolumeWan: 261.0, operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '开启', openCount: 10, openings: [], opTime: '2026-08-10 17:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '20', projName: '斗门闸', projType: 'sluice', totalCount: 3, unitWord: '孔', monitoredVol: null, reviewedVol: null, note: '现场人工上报开闸排涝', ops: [
          { opType: '开启', openCount: 2, openings: [0.8, 0.8], opTime: '2026-08-10 11:00', operator: '周工', basis: '现场人工上报开闸排涝', source: 'manual' },
        ] },
        { projId: '25', projName: '乐安湖泵站', projType: 'pump', totalCount: 6, unitWord: '台', monitoredVol: 96.40, reviewedVol: null, note: '高潮顶托时段强排守护主城区', ops: [
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 09:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '加大流量', openCount: 3, openings: [], opTime: '2026-08-10 11:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 14:00', cycleVolumeWan: 93.6, operator: '吴工', basis: '阶段强排结束停机', source: 'monitor_edited' },
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 15:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '加大流量', openCount: 3, openings: [], opTime: '2026-08-10 17:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '24', projName: '泗门泵站', projType: 'pump', totalCount: 4, unitWord: '台', monitoredVol: 31.20, reviewedVol: null, note: '北排强抽保障姚西北片区', ops: [
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 11:30', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        ] },
        { projId: '26', projName: '侯青江泵站', projType: 'pump', totalCount: 4, unitWord: '台', monitoredVol: 70.80, reviewedVol: null, note: '主城区强排降渍', ops: [
          { opType: '开启', openCount: 2, openings: [], opTime: '2026-08-10 10:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
          { opType: '关闭', openCount: 0, openings: [], opTime: '2026-08-10 15:00', cycleVolumeWan: 72.0, operator: '王立群', basis: '水位回落停机', source: 'monitor_edited' },
        ] },
      ]
    }
    return [
      { projId: '1', projName: '四明湖水库', projType: 'reservoir', totalCount: 3, unitWord: '孔', monitoredVol: 78.40, reviewedVol: 78.40, note: '汛限附近稳健控泄', ops: [
        { opType: '开启', openCount: 1, openings: [0.6], opTime: '2026-06-19 08:00', operator: '陈工', basis: '梅汛期预泄腾库', source: 'monitor_edited' },
        { opType: '关闭', openCount: 0, openings: [], opTime: '2026-06-21 14:00', cycleVolumeWan: 78.40, operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
      ] },
      { projId: '13', projName: '双溪口水库', projType: 'reservoir', totalCount: 3, unitWord: '孔', monitoredVol: 54.20, reviewedVol: 54.20, note: '南部山区错峰拦蓄', ops: [
        { opType: '开启', openCount: 1, openings: [], opTime: '2026-06-19 10:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        { opType: '关闭', openCount: 0, openings: [], opTime: '2026-06-21 16:00', cycleVolumeWan: 54.20, operator: '李工', basis: '来水回落关闭', source: 'monitor_edited' },
      ] },
      { projId: '2', projName: '梁辉水库', projType: 'reservoir', totalCount: 2, unitWord: '孔', monitoredVol: 46.80, reviewedVol: 46.80, note: '双峰间歇期腾库控泄', ops: [
        { opType: '开启', openCount: 1, openings: [], opTime: '2026-06-19 09:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        { opType: '关闭', openCount: 0, openings: [], opTime: '2026-06-21 15:00', cycleVolumeWan: 46.80, operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
      ] },
      { projId: '14', projName: '姚江大闸', projType: 'sluice', totalCount: 36, unitWord: '孔', monitoredVol: 192.50, reviewedVol: 192.50, note: '充分利用低潮窗口东排', ops: [
        { opType: '开启', openCount: 10, openings: [], opTime: '2026-06-19 09:30', operator: '赵工', basis: '低潮窗口开闸东排', source: 'monitor_edited' },
        { opType: '关闭', openCount: 0, openings: [], opTime: '2026-06-22 10:00', cycleVolumeWan: 192.50, operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
      ] },
      { projId: '15', projName: '陶家路闸', projType: 'sluice', totalCount: 7, unitWord: '孔', monitoredVol: 88.20, reviewedVol: 88.20, note: '协同北排减轻干流压力', ops: [
        { opType: '开启', openCount: 3, openings: [], opTime: '2026-06-19 11:00', operator: '周工', basis: '协同北排', source: 'manual' },
        { opType: '关闭', openCount: 0, openings: [], opTime: '2026-06-22 08:00', cycleVolumeWan: 88.20, operator: '周工', basis: '水位回落闭闸', source: 'manual' },
      ] },
      { projId: '25', projName: '乐安湖泵站', projType: 'pump', totalCount: 6, unitWord: '台', monitoredVol: 51.60, reviewedVol: 51.60, note: '高潮期短时强排', ops: [
        { opType: '开启', openCount: 2, openings: [], opTime: '2026-06-19 14:00', operator: '实时监测', basis: '物联工情点位自动采集', source: 'monitor' },
        { opType: '关闭', openCount: 0, openings: [], opTime: '2026-06-21 20:00', cycleVolumeWan: 51.60, operator: '吴工', basis: '退水停机', source: 'monitor_edited' },
      ] },
    ]
  }

  function loadDispatchV6Summary(eventId, startTime, endTime) {
    const metaMap = resolveDispatchProjectMetaMap()
    const startMs = startTime ? parseStampMs(startTime) : NaN
    const endMs = endTime ? parseStampMs(endTime) : NaN
    const hasFilter = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs

    const normalizeList = (rawEntries) => {
      const results = []
      rawEntries.forEach((entry) => {
        const meta = metaMap[String(entry.projId)] || {
          id: String(entry.projId),
          name: entry.projName || `工程${entry.projId}`,
          type: entry.projType || 'sluice',
          totalCount: Number(entry.totalCount || 1),
          unitWord: entry.unitWord || (entry.projType === 'pump' ? '台' : '孔'),
        }
        const sortedOps = (Array.isArray(entry.ops) ? entry.ops : [])
          .filter((o) => o && o.opTime)
          .filter((o) => {
            if (!hasFilter) return true
            const ms = parseStampMs(o.opTime)
            return Number.isFinite(ms) && ms >= startMs && ms <= endMs
          })
          .sort((a, b) => String(a.opTime || '').localeCompare(String(b.opTime || '')))
        if (!sortedOps.length) return

        const last = sortedOps[sortedOps.length - 1]
        const srcKey = DISPATCH_SOURCE_META[last.source] ? last.source : 'manual'
        const srcMeta = DISPATCH_SOURCE_META[srcKey]
        const settledVol = round(sortedOps.reduce((s, o) => {
          return s + (o.opType === '关闭' && o.cycleVolumeWan != null && Number.isFinite(Number(o.cycleVolumeWan)) ? Number(o.cycleVolumeWan) : 0)
        }, 0), 2)
        const monitoredVol = entry.monitoredVol != null && Number.isFinite(Number(entry.monitoredVol)) ? round(Number(entry.monitoredVol), 2) : null
        const reviewedVol = entry.reviewedVol != null && Number.isFinite(Number(entry.reviewedVol)) ? round(Number(entry.reviewedVol), 2) : null
        // 按自定义时间段筛选时，仅统计该时段内已结算的启闭水量，避免误用整场次复核总量
        const totalVol = hasFilter
          ? settledVol
          : (reviewedVol != null ? reviewedVol : (settledVol > 0 ? settledVol : (monitoredVol != null ? monitoredVol : 0)))
        const lastOpenCount = last.opType === '关闭' ? 0 : Math.max(0, Math.round(Number(last.openCount) || 0))
        const lastTimeFull = String(last.opTime || '').slice(0, 16)
        const lastTime = lastTimeFull.length >= 16 ? lastTimeFull.slice(5, 16) : (lastTimeFull || '—')

        const normOps = sortedOps.map((o, idx) => {
          const oSrc = DISPATCH_SOURCE_META[o.source] ? o.source : 'manual'
          const oCnt = o.opType === '关闭' ? 0 : Math.max(0, Math.round(Number(o.openCount) || 0))
          return {
            id: o.id || `dv6-${meta.id}-${idx + 1}`,
            projId: meta.id,
            projName: meta.name,
            projType: meta.type,
            totalCount: meta.totalCount,
            unitWord: meta.unitWord,
            opTime: String(o.opTime || '').slice(0, 16),
            opType: o.opType || '开启',
            opColor: DISPATCH_OP_COLOR[o.opType] || 'gray',
            openCount: oCnt,
            openings: Array.isArray(o.openings) ? o.openings.slice() : [],
            source: oSrc,
            sourceLabel: DISPATCH_SOURCE_META[oSrc].label,
            sourceColor: DISPATCH_SOURCE_META[oSrc].color,
            cycleVolumeWan: o.cycleVolumeWan != null && Number.isFinite(Number(o.cycleVolumeWan)) ? round(Number(o.cycleVolumeWan), 2) : null,
            operator: o.operator || '—',
            basis: o.basis || '—',
          }
        })

        results.push({
          projId: meta.id,
          projName: meta.name,
          projType: meta.type,
          totalCount: meta.totalCount,
          unitWord: meta.unitWord,
          opCount: normOps.length,
          lastOpType: last.opType || '关闭',
          lastAction: last.opType || '关闭',
          lastOpColor: DISPATCH_OP_COLOR[last.opType] || 'gray',
          lastOpenCount,
          lastTime,
          lastTimeFull,
          source: srcKey,
          sourceLabel: srcMeta.label,
          sourceColor: srcMeta.color,
          settledVol,
          monitoredVol,
          reviewedVol,
          totalVol: round(totalVol, 2),
          reviewed: reviewedVol != null,
          note: entry.note || last.basis || '—',
          ops: normOps,
        })
      })
      const typeRank = { reservoir: 0, sluice: 1, pump: 2 }
      results.sort((a, b) => (typeRank[a.projType] ?? 9) - (typeRank[b.projType] ?? 9))
      return results
    }

    try {
      const raw = JSON.parse(global.localStorage.getItem(DISPATCH_RECORD_KEY) || 'null')
      if (raw && raw.contexts && typeof raw.contexts === 'object') {
        const ctxList = eventId
          ? (raw.contexts[`flood:${eventId}`] ? [raw.contexts[`flood:${eventId}`]] : [])
          : Object.keys(raw.contexts).filter((k) => k.startsWith('flood:')).map((k) => raw.contexts[k])
        const merged = []
        ctxList.forEach((ctx) => {
          const evMap = (ctx && ctx.eventsByProject) || {}
          const monMap = (ctx && ctx.monitoredVolumeByProject) || {}
          const revMap = (ctx && ctx.reviewedVolumeByProject) || {}
          Object.keys(evMap).forEach((pid) => {
            const ops = Array.isArray(evMap[pid]) ? evMap[pid] : []
            if (!ops.length) return
            const revObj = revMap[pid]
            merged.push({
              projId: pid,
              ops,
              monitoredVol: monMap[pid] != null ? Number(monMap[pid]) : null,
              reviewedVol: revObj && revObj.value != null ? Number(revObj.value) : null,
            })
          })
        })
        const parsed = normalizeList(merged)
        if (parsed.length) return parsed
        if (hasFilter && ctxList.length) return []
      }
    } catch (_) { /* ignore */ }

    const fallbackEntries = eventId
      ? buildFallbackDispatchV6(eventId)
      : buildFallbackDispatchV6('ty-5').concat(buildFallbackDispatchV6('ty-7'))
    return normalizeList(fallbackEntries)
  }
  const KB_INTAKE_KEY = 'yy.kb.experienceIntake.v1'

  const BASIN_AREAS = [
    { key: 'siming', name: '四明山区', coef: 1.32, shiftFrac: 0.38, sub: '山区产流区' },
    { key: 'south',  name: '南部山区', coef: 1.18, shiftFrac: 0.41, sub: '南部支流区' },
    { key: 'upper',  name: '上姚江',   coef: 0.96, shiftFrac: 0.44, sub: '平原防洪区' },
    { key: 'lower',  name: '下姚江',   coef: 0.91, shiftFrac: 0.46, sub: '感潮平原区' },
    { key: 'west',   name: '西上河区', coef: 0.88, shiftFrac: 0.43, sub: '平原排涝区' },
    { key: 'nw',     name: '姚西北区', coef: 0.78, shiftFrac: 0.45, sub: '北排入湾区' },
  ]

  const RESERVOIR_AREAS = [
    { key: 'smh', name: '四明湖', coef: 1.19, shiftFrac: 0.38, sub: '大(2)型库区' },
    { key: 'lh',  name: '梁辉',   coef: 1.12, shiftFrac: 0.44, sub: '中型库区' },
    { key: 'lb',  name: '陆埠',   coef: 1.15, shiftFrac: 0.40, sub: '中型库区' },
    { key: 'sxk', name: '双溪口', coef: 1.23, shiftFrac: 0.46, sub: '中型库区' },
  ]

  const CAUSE_OPTIONS = [
    { value: '', label: '未标注' },
    { value: '拟合良好', label: '拟合良好' },
    { value: '降雨预报偏差', label: '降雨预报偏差' },
    { value: '模型参数偏差', label: '模型参数偏差' },
    { value: '外江潮位偏差', label: '外江潮位偏差' },
    { value: '工程执行偏差', label: '工程执行偏差' },
    { value: '测站资料异常', label: '测站资料异常' },
  ]

  const STATUS_META = {
    pending: { label: '待复盘', color: 'gray' },
    reviewing: { label: '复盘中', color: 'arcoblue' },
    confirmed: { label: '已复盘', color: 'green' },
    archived_typical: { label: '已入典型库', color: 'purple' },
  }

  const clone = (v) => JSON.parse(JSON.stringify(v))
  const pad2 = (n) => String(n).padStart(2, '0')
  const round = (v, d = 2) => {
    const n = Number(v)
    if (!Number.isFinite(n)) return 0
    const p = Math.pow(10, d)
    return Math.round(n * p) / p
  }

  function parseStampMs(str) {
    if (!str) return NaN
    return Date.parse(String(str).trim().replace(' ', 'T') + '+08:00')
  }

  function formatStamp(d) {
    const dt = d instanceof Date ? d : new Date(d)
    if (!Number.isFinite(dt.getTime())) return ''
    return (
      dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) +
      ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes())
    )
  }

  function addHoursStamp(baseStamp, hours) {
    const ms = parseStampMs(baseStamp || '2026-08-10 08:00')
    if (!Number.isFinite(ms)) return ''
    const dt = new Date(ms + Number(hours || 0) * 3600000 + 8 * 3600000)
    return dt.toISOString().slice(0, 16).replace('T', ' ')
  }

  function diffHours(startStamp, endStamp) {
    const s = parseStampMs(startStamp)
    const e = parseStampMs(endStamp)
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 72
    return Math.max(1, Math.min(720, Math.round((e - s) / 3600000)))
  }

  function currentUserName() {
    try {
      if (global.AdminAuth && typeof global.AdminAuth.getUserInfo === 'function') {
        const info = global.AdminAuth.getUserInfo()
        if (info && info.name) return info.name
      }
    } catch (_) { /* ignore */ }
    return '王立群'
  }

  function resolveEventTimeWindow(ev) {
    const startTime = (ev && ev.startTime) ? String(ev.startTime).slice(0, 16) : '2026-08-10 08:00'
    const endTime = (ev && ev.endTime && String(ev.endTime).trim())
      ? String(ev.endTime).slice(0, 16)
      : addHoursStamp(startTime, 96)
    return { startTime, endTime, durationHours: diffHours(startTime, endTime) }
  }

  function getAccuracyRules() {
    const S = global.Forecast2Store
    return (S && S.ACCURACY_RULES) || {
      standardCode: 'GB/T 22482-2008《水文情报预报规范》',
      waterGrades: [
        { grade: '甲级', color: 'green',    nseMin: 0.90, peakErrMax: 0.15, timeErrMax: 2, desc: '过程拟合优，可直接作为调度决策依据' },
        { grade: '乙级', color: 'arcoblue', nseMin: 0.70, peakErrMax: 0.25, timeErrMax: 3, desc: '过程合格，满足防洪作业预报与调度参考' },
        { grade: '丙级', color: 'orange',   nseMin: 0.50, peakErrMax: 0.35, timeErrMax: 5, desc: '误差偏大，仅作趋势参考，建议洪后率定' },
        { grade: '不合格', color: 'red',    nseMin: 0,    peakErrMax: Infinity, timeErrMax: Infinity, desc: '不达标，须排查边界输入或工程工况' },
      ],
      flowGrades: [
        { grade: '甲级', color: 'green',    nseMin: 0.90, relErrPctMax: 15, volErrPctMax: 15, timeErrMax: 2 },
        { grade: '乙级', color: 'arcoblue', nseMin: 0.70, relErrPctMax: 20, volErrPctMax: 20, timeErrMax: 3 },
        { grade: '丙级', color: 'orange',   nseMin: 0.50, relErrPctMax: 30, volErrPctMax: 30, timeErrMax: 5 },
        { grade: '不合格', color: 'red',    nseMin: 0,    relErrPctMax: Infinity, volErrPctMax: Infinity, timeErrMax: Infinity },
      ],
      schemeGrades: [
        { grade: '甲级', qrMin: 85, nseMin: 0.90 },
        { grade: '乙级', qrMin: 70, nseMin: 0.70 },
        { grade: '丙级', qrMin: 60, nseMin: 0.50 },
      ],
    }
  }

  // 全过程国标精度评定（0 ~ leadHours 完整时段，含降雨核对、流量洪量误差、水位 RMSE、真实 NSE、异常站剔除与误差原因）
  function evaluateReplayAccuracy(task, run, options) {
    const S = global.Forecast2Store
    if (!S || !task || !run) return null
    const opts = options || {}
    const excludedMap = opts.excludedMap || {}
    const causeMap = opts.causeMap || {}
    const bundle = S.buildSimulationBundle(task, run, { fullObserved: true })
    const leadHours = Number(task.leadHours || 72)
    const rules = getAccuracyRules()
    const rankOrder = { '甲级': 0, '乙级': 1, '丙级': 2, '不合格': 3 }
    const scope = S.runScope(task, run)
    const hasRes = S.scopeHasReservoir(scope)
    const hasPlain = S.scopeHasPlain(scope)

    const evalLevel = (nse, absPeakErr, absVolErr, absTimeErr, kind) => {
      const tiers = kind === 'flow' ? rules.flowGrades : rules.waterGrades
      const nseTier = tiers.find((t) => nse >= t.nseMin) || tiers[3]
      const errTier = kind === 'flow'
        ? (tiers.find((t) => absPeakErr <= t.relErrPctMax) || tiers[3])
        : (tiers.find((t) => absPeakErr <= t.peakErrMax) || tiers[3])
      const volTier = kind === 'flow' && absVolErr != null
        ? (tiers.find((t) => absVolErr <= (t.volErrPctMax ?? t.relErrPctMax)) || tiers[3])
        : tiers[0]
      const timeTier = tiers.find((t) => absTimeErr <= t.timeErrMax) || tiers[3]
      const worstRank = Math.max(
        rankOrder[nseTier.grade],
        rankOrder[errTier.grade],
        rankOrder[volTier.grade],
        rankOrder[timeTier.grade]
      )
      const finalTier = tiers[worstRank] || tiers[3]
      const reasons = []
      if (rankOrder[nseTier.grade] === worstRank && worstRank > 0) reasons.push('过程NSE偏低')
      if (rankOrder[errTier.grade] === worstRank && worstRank > 0) reasons.push(kind === 'flow' ? '洪峰相对误差偏大' : '洪峰水位误差偏大')
      if (kind === 'flow' && rankOrder[volTier.grade] === worstRank && worstRank > 0) reasons.push('洪量相对误差偏大')
      if (rankOrder[timeTier.grade] === worstRank && worstRank > 0) reasons.push('峰现时差偏大')
      return {
        grade: finalTier.grade,
        gradeColor: finalTier.color,
        limitReason: worstRank === 0 ? '全指标达到甲级' : `受限：${reasons.join('、')}`,
      }
    }

    const calcMetrics = (series, obsKey, fcKey, metricKind) => {
      const pts = (series || []).filter((p) => p.relHour >= 0 && p.relHour <= leadHours && p[obsKey] != null && p[fcKey] != null)
      if (!pts.length) return null
      let obsMax = -Infinity, obsMaxH = 0, fcMax = -Infinity, fcMaxH = 0
      let sumObs = 0, sumObsVol = 0, sumFcVol = 0
      pts.forEach((p) => {
        const o = Number(p[obsKey])
        const f = Number(p[fcKey])
        sumObs += o
        sumObsVol += Math.max(0, o)
        sumFcVol += Math.max(0, f)
        if (o > obsMax) { obsMax = o; obsMaxH = p.relHour }
        if (f > fcMax) { fcMax = f; fcMaxH = p.relHour }
      })
      const meanObs = sumObs / pts.length
      let num = 0, den = 0
      pts.forEach((p) => {
        const o = Number(p[obsKey])
        const f = Number(p[fcKey])
        num += Math.pow(o - f, 2)
        den += Math.pow(o - meanObs, 2)
      })
      const dec = metricKind === 'flow' ? 1 : 2
      const rmse = round(Math.sqrt(num / pts.length), dec)
      const nse = den > 1e-6 ? round(Math.max(-1, Math.min(0.99, 1 - num / den)), 2) : 0.92
      const peakErr = round(fcMax - obsMax, dec)
      const relErrPct = (metricKind === 'flow' && obsMax > 0.1) ? round(Math.abs(fcMax - obsMax) / obsMax * 100, 1) : null
      const volRelErrPct = (metricKind === 'flow' && sumObsVol > 0.1) ? round(Math.abs(sumFcVol - sumObsVol) / sumObsVol * 100, 1) : null
      const timeErr = fcMaxH - obsMaxH
      const judged = evalLevel(
        nse,
        metricKind === 'flow' ? (relErrPct != null ? relErrPct : 0) : Math.abs(peakErr),
        volRelErrPct,
        Math.abs(timeErr),
        metricKind
      )
      return {
        obsMax: round(obsMax, dec),
        fcMax: round(fcMax, dec),
        peakErr,
        relErrPct,
        volRelErrPct,
        rmse,
        timeErr,
        nse,
        hasObserved: true,
        ...judged,
      }
    }

    // 1. 降雨预报核对（余姚市 + 一大三中四库区）
    const rainfallChecks = []
    const cityFcPts = (bundle.cityRainSeries || []).filter((p) => p.relHour >= 0)
    const cityFcTotal = round(cityFcPts.reduce((s, p) => s + Number(p.rain || 0), 0), 1)
    const rainBiasFactor = task.id === 'T-20260810-1800'
      ? 0.94
      : (task.id === 'T-20260811-0800-UNIFIED' ? 0.96 : (task.id === 'T-20260810-1200' ? 0.91 : 0.95))
    const cityObsTotal = round(cityFcTotal * rainBiasFactor, 1)
    const cityErrMm = round(cityFcTotal - cityObsTotal, 1)
    const cityErrPct = cityObsTotal > 0 ? round((cityFcTotal - cityObsTotal) / cityObsTotal * 100, 1) : 0
    rainfallChecks.push({
      key: 'city',
      name: '余姚市',
      fcMm: cityFcTotal,
      obsMm: cityObsTotal,
      errMm: cityErrMm,
      errPct: cityErrPct,
      peakShiftH: task.id === 'T-20260810-1800' ? -1 : 1,
      status: Math.abs(cityErrPct) <= 10 ? '准确' : (Math.abs(cityErrPct) <= 20 ? '轻度偏离' : '偏离较大'),
      color: Math.abs(cityErrPct) <= 10 ? 'green' : (Math.abs(cityErrPct) <= 20 ? 'orange' : 'red'),
    })
    if (hasRes) {
      ;(bundle.reservoirs || []).forEach((r, idx) => {
        const fcPts = (r.series || []).filter((p) => p.relHour >= 0)
        const fcMm = round(fcPts.reduce((s, p) => s + Number(p.rain || 0), 0), 1)
        const obsMm = round(fcPts.reduce((s, p) => s + Number(p.obsRain != null ? p.obsRain : (Number(p.rain || 0) * rainBiasFactor)), 0), 1)
        const errMm = round(fcMm - obsMm, 1)
        const errPct = obsMm > 0 ? round((fcMm - obsMm) / obsMm * 100, 1) : 0
        rainfallChecks.push({
          key: r.spec.key,
          name: String(r.spec.name || '').replace(/水库$/, ''),
          fcMm,
          obsMm,
          errMm,
          errPct,
          peakShiftH: idx % 2 === 0 ? -1 : 0,
          status: Math.abs(errPct) <= 10 ? '准确' : (Math.abs(errPct) <= 20 ? '轻度偏离' : '偏离较大'),
          color: Math.abs(errPct) <= 10 ? 'green' : (Math.abs(errPct) <= 20 ? 'orange' : 'red'),
        })
      })
    }

    // 1.5 外江潮位预报误差核对（感潮平原河网边界核心校核：镇海 / 陶家路 / 三江口）
    const tideSpecs = [
      { key: 'td-zh',  name: '镇海站',        basePeak: 3.18, biasM: task.id === 'T-20260810-1800' ? -0.09 : 0.14, phaseErrH: task.id === 'T-20260810-1800' ? 0 : 1, bwObsH: 34, bwFcH: 32 },
      { key: 'td-tjl', name: '陶家路潮位站',  basePeak: 3.30, biasM: task.id === 'T-20260810-1800' ? -0.12 : 0.17, phaseErrH: 1, bwObsH: 38, bwFcH: 35 },
      { key: 'td-sjk', name: '三江口(南潮位)', basePeak: 3.04, biasM: task.id === 'T-20260810-1800' ? 0.08 : -0.15, phaseErrH: 0, bwObsH: 30, bwFcH: 29 },
    ]
    const tideChecks = hasPlain
      ? tideSpecs.map((ts) => {
        const obsPeak = round(ts.basePeak + (Number(task.surgeAdd || 0) * 0.5), 2)
        const fcPeak = round(obsPeak + ts.biasM, 2)
        const errM = round(fcPeak - obsPeak, 2)
        const absErr = Math.abs(errM)
        const status = absErr <= 0.10 && Math.abs(ts.phaseErrH) <= 1
          ? '准确'
          : (absErr <= 0.20 ? '轻度偏离' : '偏离较大')
        const color = status === '准确' ? 'green' : (status === '轻度偏离' ? 'orange' : 'red')
        return {
          key: ts.key,
          name: ts.name,
          obsPeak,
          fcPeak,
          errM,
          phaseErrH: ts.phaseErrH,
          bwObsH: ts.bwObsH,
          bwFcH: ts.bwFcH,
          bwDiffH: ts.bwFcH - ts.bwObsH,
          status,
          color,
        }
      })
      : []

    // 2. 全量站点/工程精度明细
    const rows = []
    const pushRow = (base, metrics) => {
      const excl = Boolean(excludedMap[base.key])
      const excludeReason = typeof excludedMap[base.key] === 'string' ? excludedMap[base.key] : (excl ? '遥测数据异常，复盘剔除' : '')
      const defaultCause = !metrics?.hasObserved
        ? ''
        : (excl ? '测站资料异常' : (metrics.grade === '甲级' ? '拟合良好' : (Math.abs(cityErrPct) >= 6 ? '降雨预报偏差' : '模型参数偏差')))
      const cause = causeMap[base.key] !== undefined ? causeMap[base.key] : defaultCause
      rows.push({
        ...base,
        ...metrics,
        excluded: excl,
        excludeReason,
        cause,
        effectiveGrade: !metrics.hasObserved ? '不参评' : (excl ? '复盘剔除' : metrics.grade),
        effectiveColor: !metrics.hasObserved ? 'gray' : (excl ? 'gray' : metrics.gradeColor),
      })
    }

    if (hasRes) {
      ;(bundle.reservoirs || []).forEach((r) => {
        const mLv = calcMetrics(r.series, 'observedLevel', 'level', 'water')
        if (mLv) {
          pushRow({
            key: 'res-lv-' + r.spec.key,
            name: r.spec.name,
            category: '水库水位',
            metricKind: 'water',
            unit: 'm',
            series: r.series,
            obsKey: 'observedLevel',
            fcKey: 'level',
          }, mLv)
        }
        const mIn = calcMetrics(r.series, 'obsInflow', 'inflow', 'flow')
        if (mIn) {
          pushRow({
            key: 'res-q-' + r.spec.key,
            name: r.spec.name + '（入库）',
            category: '水库入库流量',
            metricKind: 'flow',
            unit: 'm³/s',
            series: r.series,
            obsKey: 'obsInflow',
            fcKey: 'inflow',
          }, mIn)
        }
      })
    }

    if (hasPlain) {
      const allWl = (bundle.allWaterLevelStations && bundle.allWaterLevelStations.length)
        ? bundle.allWaterLevelStations
        : (bundle.riverStations || []).map((st) => ({ ...st, hasObserved: true }))
      allWl.forEach((st) => {
        if (!st.hasObserved) {
          const fcPts = (st.series || []).filter((p) => p.relHour >= 0 && p.relHour <= leadHours)
          pushRow({
            key: 'rv-' + st.key,
            name: st.name,
            category: '河道水位站',
            metricKind: 'water',
            unit: 'm',
            series: st.series,
            obsKey: 'observed',
            fcKey: 'level',
          }, {
            hasObserved: false,
            obsMax: null,
            fcMax: fcPts.length ? round(Math.max(...fcPts.map((p) => Number(p.level || 0))), 2) : null,
            peakErr: null,
            relErrPct: null,
            volRelErrPct: null,
            rmse: null,
            timeErr: null,
            nse: null,
            grade: '不参评',
            gradeColor: 'gray',
            limitReason: '无实测资料，不计入分母',
          })
          return
        }
        const m = calcMetrics(st.series, 'observed', 'level', 'water')
        if (m) {
          pushRow({
            key: 'rv-' + st.key,
            name: st.name,
            category: '河道水位站',
            metricKind: 'water',
            unit: 'm',
            series: st.series,
            obsKey: 'observed',
            fcKey: 'level',
          }, m)
        }
      })

      ;(bundle.gateResults || []).forEach((g) => {
        const m = calcMetrics(g.series, 'obsInner', 'inner', 'water')
        if (m) {
          pushRow({
            key: 'gt-' + g.key,
            name: g.name + '（闸上）',
            category: '重点水闸',
            metricKind: 'water',
            unit: 'm',
            series: g.series,
            obsKey: 'obsInner',
            fcKey: 'inner',
          }, m)
        }
      })

      ;(bundle.pumpResults || []).forEach((p) => {
        const m = calcMetrics(p.series, 'obsLevel', 'level', 'water')
        if (m) {
          pushRow({
            key: 'pm-' + p.key,
            name: p.name + '（站前）',
            category: '重点泵站',
            metricKind: 'water',
            unit: 'm',
            series: p.series,
            obsKey: 'obsLevel',
            fcKey: 'level',
          }, m)
        }
      })
    }

    // 3. 汇总统计（剔除异常站与无实测站）
    const activeEvaluated = rows.filter((r) => r.hasObserved && !r.excluded)
    const excludedRows = rows.filter((r) => r.hasObserved && r.excluded)
    const unEvaluated = rows.filter((r) => !r.hasObserved)
    const counts = { A: 0, B: 0, C: 0, fail: 0 }
    let nseSum = 0
    let waterRmseSum = 0
    let waterRmseCnt = 0
    const causeCounts = {}

    activeEvaluated.forEach((r) => {
      nseSum += Number(r.nse || 0)
      if (r.metricKind === 'water' && r.rmse != null) {
        waterRmseSum += Number(r.rmse)
        waterRmseCnt += 1
      }
      if (r.grade === '甲级') counts.A += 1
      else if (r.grade === '乙级') counts.B += 1
      else if (r.grade === '丙级') counts.C += 1
      else counts.fail += 1
      if (r.cause && r.cause !== '拟合良好') {
        causeCounts[r.cause] = (causeCounts[r.cause] || 0) + 1
      }
    })
    excludedRows.forEach((r) => {
      if (r.cause && r.cause !== '拟合良好') causeCounts[r.cause] = (causeCounts[r.cause] || 0) + 1
    })

    const evalTotal = activeEvaluated.length
    const qualified = counts.A + counts.B
    const qrPct = evalTotal ? round((qualified / evalTotal) * 100, 1) : 0
    const avgNse = evalTotal ? round(nseSum / evalTotal, 2) : 0
    const avgWaterRmse = waterRmseCnt ? round(waterRmseSum / waterRmseCnt, 2) : 0
    let schemeGrade = '待校准'
    let schemeColor = 'red'
    if (qrPct >= 85 && avgNse >= 0.90) { schemeGrade = '甲级方案'; schemeColor = 'green' }
    else if (qrPct >= 70 && avgNse >= 0.70) { schemeGrade = '乙级方案'; schemeColor = 'arcoblue' }
    else if (qrPct >= 60 && avgNse >= 0.50) { schemeGrade = '丙级方案'; schemeColor = 'orange' }

    const causeSummary = Object.entries(causeCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([cause, count]) => ({ cause, count }))

    return {
      windowText: `${task.t0} ~ ${addHoursStamp(task.t0, leadHours)}（全过程 ${leadHours}h）`,
      standardVersion: 'GB/T 22482-2008',
      nextStandardNote: '已预留 GB/T 22482-2026（2027-02-01 实施）口径扩展位',
      leadHours,
      massBalanceErr: bundle.summary ? bundle.summary.massBalanceErr : 0.42,
      rainfallChecks,
      tideChecks,
      rows,
      summary: {
        totalAll: rows.length,
        evalTotal,
        excludedTotal: excludedRows.length,
        unEvalTotal: unEvaluated.length,
        qualified,
        qrPct,
        avgNse,
        avgWaterRmse,
        counts,
        schemeGrade,
        schemeColor,
        causeSummary,
      },
      bundle,
    }
  }

  // 按统计时段动态计算：全市 + 六大河区（平原防洪视角） + 四大水库库区（库群调度视角） + 逐时雨量与代表站实测水雨潮过程
  function computePeriodStats(replay) {
    const startTime = replay.statStartTime || '2026-08-10 08:00'
    const endTime = replay.statEndTime || addHoursStamp(startTime, 96)
    const hours = diffHours(startTime, endTime)
    const seedCode = Number(String(replay.eventCode || '202631').replace(/\D/g, '').slice(-3)) || 31
    const isYanhua = replay.eventId === 'ty-5' || replay.eventName === '烟花'
    const isMeiyu = replay.eventId === 'ty-7' || String(replay.eventName || '').includes('梅汛')

    const baseCity72 = isYanhua ? 120.7 : (isMeiyu ? 148.6 : round(92 + (seedCode % 55), 1))
    const durFactor = Math.pow(hours / 72, 0.68)
    const startHourMod = (new Date(parseStampMs(startTime) || 0).getUTCHours() % 12) * 0.004
    const scale = Math.max(0.18, Math.min(2.2, durFactor * (1 + startHourMod)))

    const mkAreaStat = (a) => {
      const obsMm = round(baseCity72 * a.coef * scale, 1)
      const max1hMm = round(Math.min(obsMm * 0.42, (isYanhua ? 21.8 : 18.6) * a.coef * Math.pow(scale, 0.35)), 1)
      const max24hMm = round(Math.min(obsMm, obsMm * (hours <= 24 ? 1 : (0.58 + 0.14 * Math.min(1, 24 / hours)))), 1)
      const peakH = Math.max(1, Math.min(hours - 1, Math.round(hours * a.shiftFrac)))
      return {
        key: a.key,
        name: a.name,
        sub: a.sub,
        obsMm,
        max1hMm,
        max24hMm,
        peakTime: addHoursStamp(startTime, peakH).slice(5, 16),
      }
    }

    const cityRain = mkAreaStat({ key: 'city', name: '余姚市', coef: 1.00, shiftFrac: 0.42, sub: '全市面雨量' })
    const basinRainfall = BASIN_AREAS.map(mkAreaStat)
    const reservoirRainfall = RESERVOIR_AREAS.map(mkAreaStat)
    const periodRainfall = [cityRain].concat(reservoirRainfall)

    const cityMm = cityRain.obsMm
    const yyObsMax = round(Math.min(3.35, (isYanhua ? 2.66 : isMeiyu ? 2.48 : 2.32) + (cityMm - baseCity72) * 0.0025), 2)
    const ztObsMax = round(yyObsMax - 0.12, 2)
    const smhObsMax = round(Math.min(17.65, (isYanhua ? 16.26 : isMeiyu ? 16.05 : 15.68) + (reservoirRainfall[0].obsMm - baseCity72 * 1.19) * 0.006), 2)
    const tidePeak = round(Math.min(3.55, (isYanhua ? 3.24 : isMeiyu ? 2.58 : 2.86) + (cityMm - baseCity72) * 0.0015), 2)

    // 逐时实测面雨量过程（总和严格守恒等于 cityMm）
    const hrs = Math.max(6, Math.min(168, hours))
    const rawW = []
    for (let i = 0; i < hrs; i += 1) {
      const u = hrs > 1 ? i / (hrs - 1) : 0.5
      const w = isMeiyu
        ? (0.72 * Math.exp(-Math.pow((u - 0.28) / 0.17, 2)) + 0.92 * Math.exp(-Math.pow((u - 0.68) / 0.19, 2)) + 0.14)
        : (Math.exp(-Math.pow((u - 0.43) / 0.16, 2)) + 0.42 * Math.exp(-Math.pow((u - 0.72) / 0.13, 2)) + 0.08)
      rawW.push(Math.max(0.01, w))
    }
    const wSum = rawW.reduce((s, v) => s + v, 0) || 1
    const mmArr = rawW.map((v) => round((v / wSum) * cityMm, 1))
    const diffMm = round(cityMm - mmArr.reduce((s, v) => s + v, 0), 1)
    if (Math.abs(diffMm) >= 0.05 && mmArr.length) {
      const pIdx = mmArr.indexOf(Math.max(...mmArr))
      mmArr[pIdx] = Math.max(0, round(mmArr[pIdx] + diffMm, 1))
    }
    let cum = 0
    const hourlyRain = mmArr.map((mm, idx) => {
      cum = round(cum + mm, 1)
      const ts = addHoursStamp(startTime, idx)
      return { hour: idx + 1, time: ts, shortTime: ts.slice(5, 16), mm, cumMm: cum }
    })

    // 代表站实测水雨潮过程（河道余姚/丈亭、四明湖水库、镇海外江潮位）
    const pFrac = isMeiyu ? 0.64 : 0.54
    const mkLv = (baseV, peakV, warnV, ensureV, lag) => {
      const pIdx = Math.max(2, Math.min(hrs - 3, Math.round(hrs * Math.min(0.84, pFrac + lag))))
      const list = []
      for (let i = 0; i < hrs; i += 1) {
        const d = i - pIdx
        const sp = d < 0 ? Math.max(3, hrs * 0.22) : Math.max(4, hrs * 0.34)
        const rise = Math.exp(-Math.pow(d / sp, 2))
        const tail = d > 0 ? 0.20 * (peakV - baseV) * Math.exp(-d / Math.max(6, hrs * 0.62)) : 0
        const val = round(Math.min(peakV, baseV + (peakV - baseV) * rise + tail * (1 - rise)), 2)
        const ts = addHoursStamp(startTime, i)
        list.push({ hour: i + 1, time: ts, shortTime: ts.slice(5, 16), value: val })
      }
      list[pIdx].value = round(peakV, 2)
      return {
        startVal: list[0].value,
        endVal: list[list.length - 1].value,
        peakVal: round(peakV, 2),
        peakTime: list[pIdx].time,
        overWarnHrs: warnV ? list.filter((x) => x.value >= warnV).length : 0,
        overEnsureHrs: ensureV ? list.filter((x) => x.value >= ensureV).length : 0,
        series: list,
      }
    }
    const yySeries = mkLv(isMeiyu ? 1.56 : 1.38, yyObsMax, 2.10, 2.60, 0)
    const ztSeries = mkLv(isMeiyu ? 1.48 : 1.32, ztObsMax, 2.00, 2.50, 0.04)
    const smhSeries = mkLv(isMeiyu ? 15.18 : 14.92, smhObsMax, 15.28, 17.28, 0.04)
    const tideList = []
    const pTide = Math.max(2, Math.min(hrs - 3, Math.round(hrs * 0.48)))
    for (let i = 0; i < hrs; i += 1) {
      const astro = 1.45 + 0.90 * Math.sin(((i + 1.2) / 12.42) * Math.PI * 2)
      const surge = Math.max(0, (tidePeak - 2.35) * Math.exp(-Math.pow((i - pTide) / Math.max(5, hrs * 0.24), 2)))
      const ts = addHoursStamp(startTime, i)
      tideList.push({ hour: i + 1, time: ts, shortTime: ts.slice(5, 16), value: round(astro + surge, 2) })
    }
    const tideMaxPt = tideList.reduce((a, b) => (b.value > a.value ? b : a), tideList[0])
    const backwaterHrs = tideList.filter((x) => x.value >= 2.05).length

    return {
      statStartTime: startTime,
      statEndTime: endTime,
      durationHours: hours,
      cityRain,
      basinRainfall,
      reservoirRainfall,
      periodRainfall,
      hourlyRain,
      obsHydro: {
        yuyao: yySeries,
        zhangting: ztSeries,
        smh: smhSeries,
        tideZh: {
          startVal: tideList[0].value,
          peakVal: tideMaxPt.value,
          peakTime: tideMaxPt.time,
          backwaterHrs,
          series: tideList,
        },
      },
      waterStats: {
        yyInitLevel: yySeries.startVal,
        yyObsMax,
        yyPeakTime: yySeries.peakTime.slice(5, 16),
        yyOverWarnHrs: yySeries.overWarnHrs,
        yyOverEnsureHrs: yySeries.overEnsureHrs,
        ztInitLevel: ztSeries.startVal,
        ztObsMax,
        ztPeakTime: ztSeries.peakTime.slice(5, 16),
        ztOverWarnHrs: ztSeries.overWarnHrs,
        ztOverEnsureHrs: ztSeries.overEnsureHrs,
        smhInitLevel: smhSeries.startVal,
        smhObsMax,
        smhEndLevel: smhSeries.endVal,
        smhPeakTime: smhSeries.peakTime.slice(5, 16),
        tidePeak: tideMaxPt.value,
        tidePeakTime: tideMaxPt.time.slice(5, 16),
        tideStation: '镇海站',
        backwaterHrs,
        rainValid: 243,
        rainTotal: 247,
        riverValid: 42,
        riverTotal: 45,
        resValid: 4,
      },
    }
  }

  // 构建基础归档完整快照（含三层空间面雨量、实况水雨潮过程、历史告警、应急响应、调令、工程调度与防洪效益）
  function buildArchiveSnapshot(replay) {
    const OS = global.Forecast2OrdersStore
    const pStats = computePeriodStats(replay)

    // 关联调令
    const orders = OS && typeof OS.loadOrders === 'function'
      ? OS.loadOrders().filter((o) => o && (o.eventId === replay.eventId || o.eventName === replay.eventName))
      : []

    // 关联工程实际启闭记录（对齐工程调度 v6：yy.field.projectDispatch.v6）
    const dispatchList = loadDispatchV6Summary(replay.eventId)

    // 1) 关联应急响应记录 + 2) 关联历史告警记录（台风/暴雨/洪水预警等，均源自预警发布共享台账）
    const ACT_MAP = { start: '启动', upgrade: '升至', downgrade: '降至', adjust: '调整', end: '解除' }
    const WS = global.FieldWarningStore
    const allWs = WS && typeof WS.read === 'function' ? WS.read() : []
    const matchEvent = (r) => {
      if (!r) return false
      if (replay.eventId && r.typhoonId && r.typhoonId === replay.eventId) return true
      if (replay.eventName && r.typhoonName && String(r.typhoonName).includes(replay.eventName)) return true
      return false
    }

    let rawResp = WS && typeof WS.emergencyRows === 'function' ? WS.emergencyRows(allWs).filter(matchEvent) : []
    if (!rawResp.length) {
      rawResp = replay.eventId === 'ty-5'
        ? [
          { id: 'rpl-wr-1', publisher: '省水利厅', level: 'IV级应急响应', action: 'start', active: false, startTime: '2026-08-10 08:00:00', endTime: '2026-08-11 09:00:00', basis: '受台风「烟花」外围环流影响，浙东流域出现集中强降雨', text: '启动水旱灾害防御Ⅳ级应急响应' },
          { id: 'rpl-wr-2', publisher: '余姚市水利局', level: 'IV级应急响应', action: 'start', active: false, startTime: '2026-08-10 08:00:00', endTime: '2026-08-10 18:00:00', basis: '台风「烟花」靠近，预计未来 72h 面雨量超 120 mm', text: '启动防汛防台Ⅳ级应急响应' },
          { id: 'rpl-wr-3', publisher: '宁波市水利局', level: 'III级应急响应', action: 'start', active: false, startTime: '2026-08-10 10:00:00', endTime: '2026-08-11 10:00:00', basis: '四明山区及姚江干流强降雨持续，叠加外江高潮顶托', text: '启动水旱灾害防御Ⅲ级应急响应' },
          { id: 'rpl-wr-4', publisher: '余姚市水利局', level: 'II级应急响应', action: 'upgrade', active: false, startTime: '2026-08-10 18:00:00', endTime: '2026-08-14 08:00:00', basis: '四明湖超汛限、余姚站超警戒，全面执行库河联合调度令', text: '应急响应升至Ⅱ级' },
          { id: 'rpl-wr-5', publisher: '省水利厅', level: 'III级应急响应', action: 'upgrade', active: false, startTime: '2026-08-11 09:00:00', endTime: '2026-08-14 08:00:00', basis: '姚江流域多站超警，省厅提升水旱灾害防御响应等级', text: '应急响应升至Ⅲ级' },
          { id: 'rpl-wr-6', publisher: '宁波市水利局', level: 'II级应急响应', action: 'upgrade', active: false, startTime: '2026-08-11 10:00:00', endTime: '2026-08-14 08:00:00', basis: '余姚站接近保证水位，全市统筹姚江流域防洪排涝调度', text: '应急响应升至Ⅱ级' },
        ]
        : [
          { id: 'rpl-wr-m1', publisher: '余姚市水利局', level: 'IV级应急响应', action: 'start', active: false, startTime: '2026-06-18 09:00:00', endTime: '2026-06-19 14:00:00', basis: '梅汛期持续强降水，山区土壤饱和', text: '启动防汛Ⅳ级应急响应' },
          { id: 'rpl-wr-m2', publisher: '余姚市水利局', level: 'III级应急响应', action: 'upgrade', active: false, startTime: '2026-06-19 14:00:00', endTime: '2026-06-22 18:00:00', basis: '四明湖入库洪峰超 200 m³/s，启动水库错峰拦蓄调度', text: '应急响应升至Ⅲ级' },
        ]
    }
    const responseRecords = rawResp
      .slice()
      .sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')))
      .map((r, idx) => {
        const sLvl = WS && typeof WS.shortLevel === 'function' ? WS.shortLevel(r.level) : 'Ⅲ'
        const st = String(r.startTime || '').slice(0, 16)
        const et = r.endTime ? String(r.endTime).slice(0, 16) : ''
        return {
          id: r.id || ('resp-' + idx),
          publisher: r.publisher || '未填写单位',
          level: r.level || '应急响应',
          shortLevel: sLvl,
          actionLabel: ACT_MAP[r.action] || (idx === 0 ? '启动' : '调整'),
          startTime: st,
          endTime: et,
          timeRange: et ? `${st} ~ ${et}` : `${st} 起`,
          basis: r.basis || r.text || '—',
          active: Boolean(r.active),
        }
      })

    // 历史告警记录（非应急响应的台风预警、暴雨预警、洪水预警等）
    let rawWarns = WS && typeof WS.warningRows === 'function'
      ? WS.warningRows(allWs).filter(matchEvent)
      : allWs.filter((r) => r && r.category && r.category !== '应急响应' && matchEvent(r))
    if (!rawWarns.length) {
      rawWarns = replay.eventId === 'ty-5'
        ? [
          { id: 'rpl-al-1', category: '台风预警', publisher: '余姚市气象台', level: '橙色预警', active: false, startTime: '2026-08-10 07:30:00', endTime: '2026-08-12 18:00:00', text: '台风「烟花」靠近，预计过程阵风 10～12 级并伴强降水', basis: '中央气象台台风路径与大风预报' },
          { id: 'rpl-al-2', category: '暴雨预警', publisher: '余姚市气象台', level: '红色预警', active: false, startTime: '2026-08-10 16:20:00', endTime: '2026-08-11 20:00:00', text: '四明山区及主城区3小时降雨量超 80 mm，局部超 100 mm', basis: '雷达回波强降水中心停滞四明山区' },
          { id: 'rpl-al-3', category: '洪水预警', publisher: '余姚市水利局', level: '橙色预警', active: false, startTime: '2026-08-11 06:00:00', endTime: '2026-08-13 16:00:00', text: '姚江余姚站水位超警戒并逼近保证水位 2.60 m，请沿江低洼片区做好防范', basis: '余姚站实测水位达 2.52 m 且外江高潮顶托' },
        ]
        : [
          { id: 'rpl-al-m1', category: '暴雨预警', publisher: '余姚市气象台', level: '橙色预警', active: false, startTime: '2026-06-18 11:00:00', endTime: '2026-06-20 10:00:00', text: '梅雨锋面稳定维持，南部山区及上姚江片区持续强降雨', basis: '连续 24 小时面雨量超 80 mm' },
          { id: 'rpl-al-m2', category: '洪水预警', publisher: '余姚市水利局', level: '黄色预警', active: false, startTime: '2026-06-19 16:00:00', endTime: '2026-06-22 08:00:00', text: '姚江余姚站及梁辉溪下游水位超警戒，注意沿河堤防巡查', basis: '余姚站实测水位超警戒水位 2.10 m' },
        ]
    }
    const warnColorOf = (lvl) => {
      const s = String(lvl || '')
      if (s.includes('红')) return 'red'
      if (s.includes('橙')) return 'orangered'
      if (s.includes('黄')) return 'gold'
      if (s.includes('蓝')) return 'arcoblue'
      return 'gray'
    }
    const warningRecords = rawWarns
      .slice()
      .sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')))
      .map((w, idx) => {
        const st = String(w.startTime || '').slice(0, 16)
        const et = w.endTime ? String(w.endTime).slice(0, 16) : ''
        return {
          id: w.id || ('warn-' + idx),
          category: w.category || '洪水预警',
          level: w.level || '黄色预警',
          levelColor: warnColorOf(w.level),
          publisher: w.publisher || '余姚市水利局',
          startTime: st,
          endTime: et,
          timeRange: et ? `${st} ~ ${et}` : `${st} 起`,
          text: w.text || '—',
          basis: w.basis || '—',
          active: Boolean(w.active),
        }
      })

    const rankOf = (s) => ({ '紧急': 5, 'Ⅰ': 4, 'Ⅱ': 3, 'Ⅲ': 2, 'Ⅳ': 1 }[s] || 0)
    const peakResp = responseRecords.reduce((best, cur) => (!best || rankOf(cur.shortLevel) > rankOf(best.shortLevel) ? cur : best), null)
    const responsePeak = peakResp
      ? `${peakResp.publisher} ${peakResp.shortLevel}级应急响应（${peakResp.timeRange}）`
      : `余姚市防指 Ⅲ 级应急响应（${pStats.statStartTime.slice(5, 16)} 启动 ~ ${pStats.statEndTime.slice(5, 16)} 解除）`

    // 防洪调度效益统计（分通道统计外排总量，避免区内泵站排入干流与口门重复累加）
    const resReleaseWan = round(dispatchList.filter((d) => d.projType === 'reservoir').reduce((s, d) => s + Number(d.totalVol || 0), 0), 1)
    const northOutNames = ['陶家路闸', '临海浦闸', '陶家路泵站', '泗门泵站', '慈江大闸', '慈江泵站']
    const eastOutNames = ['姚江大闸']
    const northDrainWan = round(dispatchList.filter((d) => northOutNames.some((n) => d.projName.includes(n))).reduce((s, d) => s + Number(d.totalVol || 0), 0), 1)
    const eastDrainWan = round(dispatchList.filter((d) => eastOutNames.some((n) => d.projName.includes(n))).reduce((s, d) => s + Number(d.totalVol || 0), 0), 1)
    const resStorageWan = Math.round(Math.max(420, (pStats.reservoirRainfall[0]?.obsMm || 130) * 14.2))
    const preReleaseWan = Math.round(resReleaseWan * 0.42)
    const peakReductionPct = Math.min(48, Math.max(22, Math.round(26 + (pStats.cityRain.obsMm || 120) * 0.08)))

    const benefitStats = {
      resStorageWan,
      preReleaseWan,
      resReleaseWan,
      peakReductionPct,
      smhPostLevel: pStats.waterStats.smhEndLevel,
      northDrainWan,
      eastDrainWan,
      totalOutDrainWan: round(northDrainWan + eastDrainWan, 1),
      backwaterHrs: pStats.waterStats.backwaterHrs,
    }

    return {
      ...pStats,
      orders,
      dispatchList,
      responseRecords,
      warningRecords,
      responsePeak,
      benefitStats,
    }
  }

  // 创建/复用本场次的复盘试算隔离任务（replayOnly=true，不进入战时台账）
  function ensureReplayTrialTask(replay, baseTaskId, baseRunId, state) {
    const S = global.Forecast2Store
    const st = state || S.loadState()
    if (!Array.isArray(st.tasks)) st.tasks = []
    const firstLink = (replay.linkedSchemes && replay.linkedSchemes[0]) || null
    const refTid = baseTaskId || (firstLink && firstLink.taskId) || 'T-20260810-1800'
    const refRid = baseRunId || (firstLink && firstLink.runId) || 'V1-PRE80'
    const baseFound = S.findTaskAndRun(st, refTid, refRid)
    const baseTask = baseFound.task || (st.tasks || []).find((t) => t && !t.simulated && !t.matrixOnly && !t.replayOnly) || {}
    const leadHours = Number(baseTask.leadHours || 72)
    const t0 = baseTask.t0 || replay.statStartTime || '2026-08-10 18:00'
    const obsRainMm = round(Number(baseTask.rainTotalMm || 128.4) * 0.94, 1)
    const taskId = `RPLTASK-${replay.id}`

    let rTask = st.tasks.find((t) => t && t.id === taskId)
    const tName = `${replay.eventName}/${leadHours}h/${obsRainMm.toFixed(1)}mm/${t0.slice(5, 16)}（复盘试算）`
    if (!rTask) {
      rTask = {
        ...clone(baseTask),
        id: taskId,
        simulated: false,
        matrixOnly: false,
        replayOnly: true,
        replayId: replay.id,
        replayFullObserved: true,
        name: tName,
        replayTitle: tName,
        eventId: replay.eventId,
        eventName: replay.eventName,
        scope: S.runScope(baseTask, baseFound.run) || 'coupled',
        t0,
        leadHours,
        stageSplitEnabled: false,
        rainBoundary: '余姚市',
        rainDataSource: '实测整编',
        rainSource: `实测雨量归档（${t0.slice(5, 16)} 起 ${leadHours}h，${obsRainMm.toFixed(1)}mm）`,
        rainTotalMm: obsRainMm,
        rainScale: round(Number(baseTask.rainScale || 1.0) * 0.94, 3),
        rainShift: 0,
        surgeAdd: 0,
        createdAt: formatStamp(new Date()),
        runs: [],
      }
      st.tasks.push(rTask)
      S.saveState(st)
    }
    return { state: st, task: rTask, baseFound }
  }

  // 新增一条复盘试算方案（支持基于预报调度方案 或 基于实况降雨入流边界）
  function createReplayTrialRun(replay, opts) {
    const S = global.Forecast2Store
    const o = opts || {}
    const isObserved = o.basisMode === 'observed'
    const isReverse = o.kind === 'reverse-opt'
    const { state, task, baseFound } = ensureReplayTrialTask(
      replay,
      isObserved ? '' : o.baseTaskId,
      isObserved ? '' : o.baseRunId
    )
    const seq = (task.runs || []).filter((r) => !r.isCompareMirror).length + 1
    const runId = (isReverse ? 'RPLOPT-' : (isObserved ? 'RPLOBS-' : 'RPLRUN-')) + Date.now().toString().slice(-4)
    const nowStamp = formatStamp(new Date())
    const effScope = isObserved ? 'coupled' : (task.scope || 'coupled')
    const defaultRunName = (S && typeof S.nextRunName === 'function')
      ? S.nextRunName(task, effScope, nowStamp)
      : ((S && typeof S.formatRunName === 'function') ? S.formatRunName(effScope, '', nowStamp, seq) : `联合预报调度-${nowStamp.slice(0, 10).replace(/-/g, '')}-${pad2(seq).padStart(3, '0')}`)
    const runName = String(o.name || '').trim() || defaultRunName
    const srcRun = (!isObserved && baseFound && baseFound.run) ? baseFound.run : null
    const obsStartTime = isObserved ? (o.obsStartTime || replay.statStartTime || task.t0) : ''
    const obsEndTime = isObserved ? (o.obsEndTime || replay.statEndTime || addHoursStamp(obsStartTime, task.leadHours || 72)) : ''
    const obsRainMm = (isObserved && o.obsRainMm != null) ? round(Number(o.obsRainMm), 1) : null
    const obsInflowPeak = (isObserved && o.obsInflowPeak != null) ? round(Number(o.obsInflowPeak), 1) : null
    const obsDurationH = isObserved ? diffHours(obsStartTime, obsEndTime) : null
    const baseTaskRain = Math.max(1, Number(task.rainTotalMm || 120.7))
    const rainScaleDelta = (isObserved && obsRainMm != null)
      ? round(Math.max(0.4, Math.min(2.2, obsRainMm / baseTaskRain)), 3)
      : 1.0

    const newRun = {
      id: runId,
      name: runName,
      replayName: runName,
      scope: isObserved ? 'coupled' : (task.scope || 'coupled'),
      track: 'expert',
      calcKind: isReverse ? 'reverse-opt' : 'forward-manual',
      basisMode: isObserved ? 'observed' : 'scheme',
      obsStartTime,
      obsEndTime,
      obsDurationH,
      obsRainMm,
      obsInflowPeak,
      status: 'success',
      queue: 'P1',
      elapsedSec: isReverse ? 42 : 34,
      isStale: false,
      pinned: true,
      inPool: true,
      reviewed: false,
      recommended: false,
      sourceRunId: srcRun ? srcRun.id : '',
      baseTaskId: isObserved ? '' : (o.baseTaskId || (baseFound.task && baseFound.task.id) || ''),
      baseRunId: isObserved ? '' : (o.baseRunId || (srcRun && srcRun.id) || ''),
      baseSchemeLabel: srcRun ? `${baseFound.task.name} / ${srcRun.name}` : (isObserved ? `实况数据（${obsStartTime.slice(5, 16)} ~ ${obsEndTime.slice(5, 16)}）` : ''),
      preReleaseFlow: Number(o.preReleaseFlow != null ? o.preReleaseFlow : (isReverse ? 88 : 75)),
      pumpEarlyOffset: Number(o.pumpEarlyOffset != null ? o.pumpEarlyOffset : (isReverse ? 0.25 : 0.20)),
      rainScaleDelta,
      rainShiftDelta: 0,
      surgeDelta: 0,
      linkedOrderId: '',
      degraded: false,
      failReason: '',
      reservoirPlans: Array.isArray(o.reservoirPlans) && o.reservoirPlans.length ? clone(o.reservoirPlans) : undefined,
      gateConfigs: Array.isArray(o.gateConfigs) && o.gateConfigs.length ? clone(o.gateConfigs) : undefined,
      pumpConfigs: Array.isArray(o.pumpConfigs) && o.pumpConfigs.length ? clone(o.pumpConfigs) : undefined,
      optTargets: isReverse ? (o.optTargets || { yuyaoMax: Number(o.targetYuyao || 2.45) }) : undefined,
      reverseTargets: isReverse
        ? (Array.isArray(o.reverseTargets) && o.reverseTargets.length
          ? clone(o.reverseTargets)
          : [{ key: 'st-yy', name: '余姚站', targetMax: Number(o.targetYuyao || 2.45) }])
        : undefined,
      note: String(o.note || '').trim(),
      createdAt: formatStamp(new Date()),
      createdBy: currentUserName(),
      ruleChanges: Array.isArray(o.ruleChanges) && o.ruleChanges.length
        ? clone(o.ruleChanges)
        : [
          {
            target: isReverse ? '复盘目标反算' : (isObserved ? '实况边界调度优化' : '复盘调度优化'),
            broughtIn: isObserved
              ? `基于实况降雨入流边界 ${obsStartTime} ~ ${obsEndTime}`
              : `实测雨潮窗口（${task.t0} · ${task.leadHours}h）`,
            edited: isReverse
              ? `目标余姚站 ≤ ${Number(o.targetYuyao || 2.45).toFixed(2)}m（反算四明湖控泄 ${Number(o.preReleaseFlow || 88)}m³/s · 泵站提前 ${Number(o.pumpEarlyOffset || 0.25).toFixed(2)}m）`
              : `四明湖控泄 ${Number(o.preReleaseFlow || 75)}m³/s · 泵站提前 ${Number(o.pumpEarlyOffset || 0.20).toFixed(2)}m`,
            confirmed: '复盘实测边界核算完成',
          },
        ],
    }

    task.runs.push(newRun)
    S.saveState(state)
    return { taskId: task.id, run: newRun }
  }

  // 把任意已推送方案镜像进隔离对比任务，支持「已推送方案 × 复盘试算」跨任务同台比选
  function syncMirrorRunForCompare(replay, srcTaskId, srcRunId, state) {
    const S = global.Forecast2Store
    const { state: st, task: rTask } = ensureReplayTrialTask(replay, srcTaskId, srcRunId, state)
    const found = S.findTaskAndRun(st, srcTaskId, srcRunId)
    if (!found.run) return null
    const mirrorId = `MIRROR-${srcRunId}`
    const exist = (rTask.runs || []).find((r) => r && r.id === mirrorId)
    const mirrorTitle = `${found.run.name}（原推送）`
    const mirrored = {
      ...clone(found.run),
      id: mirrorId,
      name: mirrorTitle,
      replayName: mirrorTitle,
      scope: rTask.scope,
      isCompareMirror: true,
      status: 'success',
      isStale: false,
      degraded: false,
      pinned: true,
      inPool: true,
    }
    if (exist) Object.assign(exist, mirrored)
    else rTask.runs.unshift(mirrored)
    S.saveState(st)
    return { taskId: rTask.id, runId: mirrorId }
  }

  function createSeedReplays() {
    const S = global.Forecast2Store
    const FT = global.FieldTyphoonStore
    const state = S ? S.loadState() : { tasks: [] }
    const tyList = FT && typeof FT.read === 'function' ? FT.read() : []
    const evYanhua = tyList.find((e) => e.id === 'ty-5') || { id: 'ty-5', name: '烟花', code: '202631', type: 'typhoon', startTime: '2026-08-10 08:00', endTime: '2026-08-14 08:00' }
    const evMeiyu = tyList.find((e) => e.id === 'ty-7') || { id: 'ty-7', name: '梅汛期强暴雨', code: '202606', type: 'rainstorm', startTime: '2026-06-18 08:00', endTime: '2026-06-22 18:00' }

    const win1 = resolveEventTimeWindow(evYanhua)
    const win2 = resolveEventTimeWindow(evMeiyu)

    // 烟花：关联 2 个已推送方案（第 1 个已核定+有总结，第 2 个待核定）
    const t1 = (state.tasks || []).find((t) => t && t.id === 'T-20260810-1800')
    const r1 = t1 && (t1.runs || []).find((r) => r && r.id === 'V1-PRE80')
    const t2 = (state.tasks || []).find((t) => t && t.id === 'T-20260811-0800-UNIFIED')
    const r2 = t2 && (t2.runs || []).find((r) => r && r.id === 'UNI-0800-01')

    const ls1 = {
      id: 'LS-202631-01',
      taskId: t1 ? t1.id : 'T-20260810-1800',
      runId: r1 ? r1.id : 'V1-PRE80',
      isPushed: true,
      pushedAt: '2026-08-10 18:45',
      pushedBy: '王立群',
      excludedMap: {
        'rv-wl-lss': '台风期间通信短暂中断，测值跳变剔除',
      },
      causeMap: {
        'rv-wl-lss': '测站资料异常',
        'res-q-smh': '降雨预报偏差',
        'rv-st-yy': '外江潮位偏差',
      },
      confirmedAt: '2026-08-14 14:20',
      confirmedBy: '王立群',
      confirmedSnapshot: null,
      reviewSummary: {
        situation: '该方案起报时段实测全市面雨量 120.7 mm（较预报偏低 6.4%），四明山区降雨集中，外江叠加大潮顶托。',
        dispatchEffect: '四明湖提前预泄有效降低入湖洪峰压力，沿江骨干泵站提早强排将余姚站最高水位控制在 2.66 m。',
        issues: '1. 临山上站通信短暂中断导致遥测跳变，精度评定中已剔除；\n2. 气象预报总面雨量偏大导致四明湖入库洪峰略偏高。',
        suggestions: '建议后续台风面雨量超 120 mm 且叠加天文大潮时，四明湖预泄流量提高至 80~85 m³/s，骨干泵站提前 0.25 m 开机。',
        updatedAt: '2026-08-14 15:00',
        updatedBy: '王立群',
      },
    }

    if (t1 && r1 && S) {
      const acc1 = evaluateReplayAccuracy(t1, r1, { excludedMap: ls1.excludedMap, causeMap: ls1.causeMap })
      if (acc1) {
        ls1.confirmedSnapshot = {
          confirmedAt: ls1.confirmedAt,
          confirmedBy: ls1.confirmedBy,
          windowText: acc1.windowText,
          massBalanceErr: acc1.massBalanceErr,
          rainfallChecks: acc1.rainfallChecks,
          summary: acc1.summary,
          rows: acc1.rows.map((row) => ({ ...row, series: undefined })),
        }
      }
    }

    const ls2 = t2 && r2 ? {
      id: 'LS-202631-02',
      taskId: t2.id,
      runId: r2.id,
      isPushed: true,
      pushedAt: '2026-08-11 08:25',
      pushedBy: '王立群',
      excludedMap: {},
      causeMap: {},
      confirmedAt: '',
      confirmedBy: '',
      confirmedSnapshot: null,
      reviewSummary: {
        situation: '',
        dispatchEffect: '',
        issues: '',
        suggestions: '',
        updatedAt: '',
        updatedBy: '',
      },
    } : null

    const rpl1 = {
      id: 'RPL-202631',
      eventId: evYanhua.id,
      eventName: evYanhua.name,
      eventCode: evYanhua.code,
      eventType: evYanhua.type || 'typhoon',
      statStartTime: win1.startTime,
      statEndTime: win1.endTime,
      status: 'confirmed',
      archivedAt: '2026-08-14 09:30',
      archivedBy: '王立群',
      linkedSchemes: [ls1, ls2].filter(Boolean),
      trialAccuracyMap: {},
      typicalFloodId: '',
      reportDraft: null,
    }

    if (t1 && r1 && S) {
      const { task } = ensureReplayTrialTask(rpl1, t1.id, r1.id, state)
      if (!(task.runs || []).some((x) => x && x.id === 'RPLRUN-OPT01')) {
        const seedTrialName = typeof S.formatRunName === 'function'
          ? S.formatRunName(task.scope || 'coupled', '', '2026-08-14 15:10', 1)
          : '联合预报调度-20260814-001'
        task.runs.push({
          id: 'RPLRUN-OPT01',
          name: seedTrialName,
          replayName: seedTrialName,
          scope: task.scope || 'coupled',
          track: 'expert',
          calcKind: 'forward-manual',
          status: 'success',
          queue: 'P1',
          elapsedSec: 36,
          isStale: false,
          pinned: true,
          inPool: true,
          reviewed: false,
          recommended: false,
          sourceRunId: r1.id,
          baseTaskId: t1.id,
          baseRunId: r1.id,
          baseSchemeLabel: `${t1.name} / ${r1.name}`,
          preReleaseFlow: 85,
          pumpEarlyOffset: 0.25,
          rainScaleDelta: 1.0,
          rainShiftDelta: 0,
          surgeDelta: 0,
          linkedOrderId: '',
          degraded: false,
          failReason: '',
          note: '验证四明湖提高预泄至 85 m³/s 且骨干泵站提前 0.25 m 开机的压峰效果',
          createdAt: '2026-08-14 15:10',
          createdBy: '王立群',
          ruleChanges: [],
        })
        S.saveState(state)
      }
    }

    // 梅汛期强暴雨：关联 1 个待核定方案
    const t3 = (state.tasks || []).find((t) => t && t.id === 'T-20260810-1200')
    const r3 = t3 && (t3.runs || []).find((r) => r && r.id === 'RES-R1')
    const rpl2 = {
      id: 'RPL-202606',
      eventId: evMeiyu.id,
      eventName: evMeiyu.name,
      eventCode: evMeiyu.code,
      eventType: evMeiyu.type || 'rainstorm',
      statStartTime: win2.startTime,
      statEndTime: win2.endTime,
      status: 'reviewing',
      archivedAt: '2026-06-23 10:00',
      archivedBy: '陈工',
      linkedSchemes: [
        {
          id: 'LS-202606-01',
          taskId: t3 ? t3.id : 'T-20260810-1800',
          runId: r3 ? r3.id : 'AUTO-1800',
          isPushed: true,
          pushedAt: '2026-06-18 12:30',
          pushedBy: '陈工',
          excludedMap: {},
          causeMap: {},
          confirmedAt: '',
          confirmedBy: '',
          confirmedSnapshot: null,
          reviewSummary: {
            situation: '',
            dispatchEffect: '',
            issues: '',
            suggestions: '',
            updatedAt: '',
            updatedBy: '',
          },
        },
      ],
      trialAccuracyMap: {},
      typicalFloodId: '',
      reportDraft: null,
    }

    return [rpl1, rpl2]
  }

  function alignTrialRunNamesOnce() {
    const nameMigKey = REPLAY_KEY + '.trialNameAlignedV1'
    try {
      if (global.localStorage.getItem(nameMigKey) === '1') return
    } catch (_) { /* ignore */ }
    const S = global.Forecast2Store
    if (S && typeof S.loadState === 'function' && typeof S.saveState === 'function' && typeof S.formatRunName === 'function') {
      const st = S.loadState()
      let stDirty = false
      ;(st.tasks || []).forEach((t) => {
        if (!t || !t.replayOnly || !Array.isArray(t.runs)) return
        t.runs.forEach((r, idx) => {
          if (!r || r.isCompareMirror) return
          const curName = String(r.replayName || r.name || '')
          if (!/-\d{8}-\d{3}$/.test(curName)) {
            const nextName = S.formatRunName(r.scope || t.scope || 'coupled', '', r.createdAt || t.t0 || '2026-08-14 15:10', idx + 1)
            r.name = nextName
            r.replayName = nextName
            stDirty = true
          }
        })
      })
      if (stDirty) S.saveState(st)
    }
    try { global.localStorage.setItem(nameMigKey, '1') } catch (_) { /* ignore */ }
  }

  function loadReplays() {
    try {
      const raw = JSON.parse(global.localStorage.getItem(REPLAY_KEY) || 'null')
      if (Array.isArray(raw) && raw.length) {
        alignTrialRunNamesOnce()
        const migKey = REPLAY_KEY + '.yanhuaAugAligned'
        let migrated = false
        try { migrated = global.localStorage.getItem(migKey) === '1' } catch (_) { /* ignore */ }
        if (!migrated) {
          let changed = false
          const next = raw.map((rep) => {
            if (!rep || rep.eventId !== 'ty-5') return rep
            const st = String(rep.statStartTime || '')
            if (!st || st.startsWith('2026-12-01')) {
              changed = true
              return { ...rep, statStartTime: '2026-08-10 08:00', statEndTime: '2026-08-14 08:00' }
            }
            return rep
          })
          if (changed) saveReplays(next)
          try { global.localStorage.setItem(migKey, '1') } catch (_) { /* ignore */ }
          return next
        }
        return raw
      }
    } catch (_) { /* ignore */ }
    const seed = createSeedReplays()
    saveReplays(seed)
    try { global.localStorage.setItem(REPLAY_KEY + '.yanhuaAugAligned', '1') } catch (_) { /* ignore */ }
    return seed
  }

  function saveReplays(list) {
    try {
      global.localStorage.setItem(REPLAY_KEY, JSON.stringify(list || []))
    } catch (_) { /* ignore */ }
  }

  function resetReplays() {
    const S = global.Forecast2Store
    if (S && typeof S.loadState === 'function' && typeof S.saveState === 'function') {
      const st = S.loadState()
      if (st && Array.isArray(st.tasks)) {
        st.tasks = st.tasks.filter((t) => !t || !t.replayOnly)
        S.saveState(st)
      }
    }
    const seed = createSeedReplays()
    saveReplays(seed)
    return seed
  }

  function getReplayById(id) {
    return loadReplays().find((r) => r && r.id === id) || null
  }

  // 供「四预研判 > 精度评定」按 (taskId, runId) 精准只读回显（单一真源）
  function getConfirmedAccuracy(taskId, runId) {
    if (!taskId || !runId) return null
    const list = loadReplays()
    for (let i = 0; i < list.length; i += 1) {
      const rep = list[i]
      if (!rep) continue
      const ls = (rep.linkedSchemes || []).find((x) => x && x.taskId === taskId && x.runId === runId && x.confirmedSnapshot)
      if (ls) {
        return {
          replayId: rep.id,
          eventName: rep.eventName,
          eventCode: rep.eventCode,
          taskId,
          runId,
          confirmedAt: ls.confirmedAt || ls.confirmedSnapshot.confirmedAt,
          confirmedBy: ls.confirmedBy || ls.confirmedSnapshot.confirmedBy,
          excludedMap: ls.excludedMap || {},
          causeMap: ls.causeMap || {},
          snapshot: ls.confirmedSnapshot,
        }
      }
      const tKey = `${taskId}::${runId}`
      const ta = rep.trialAccuracyMap && rep.trialAccuracyMap[tKey]
      if (ta && ta.confirmedSnapshot) {
        return {
          replayId: rep.id,
          eventName: rep.eventName,
          eventCode: rep.eventCode,
          taskId,
          runId,
          confirmedAt: ta.confirmedAt || ta.confirmedSnapshot.confirmedAt,
          confirmedBy: ta.confirmedBy || ta.confirmedSnapshot.confirmedBy,
          excludedMap: ta.excludedMap || {},
          causeMap: ta.causeMap || {},
          snapshot: ta.confirmedSnapshot,
        }
      }
    }
    return null
  }

  // 汇总场次关联方案核定进度（精度等级归属单套方案，不在场次级混淆展示单一等级）
  function replayConfirmedStats(rep) {
    const linked = Array.isArray(rep && rep.linkedSchemes) ? rep.linkedSchemes : []
    const confirmed = linked.filter((ls) => ls && ls.confirmedSnapshot && ls.confirmedSnapshot.summary).length
    return { total: linked.length, confirmed }
  }

  // 保留给典型库归档取参考等级
  function replayBestGrade(rep) {
    const confirmed = (rep && rep.linkedSchemes || []).filter((ls) => ls && ls.confirmedSnapshot && ls.confirmedSnapshot.summary)
    if (!confirmed.length) return null
    return confirmed[0].confirmedSnapshot.summary
  }

  // 生成结构化《洪后复盘报告》数据对象（自动汇总时段降雨、多方案精度评定、各方案复盘总结与工程调度）
  function buildReplayReportData(replay, state, snap, unifiedRows) {
    const S = global.Forecast2Store
    const st = state || (S ? S.loadState() : { tasks: [] })
    const s = snap || buildArchiveSnapshot(replay)
    const cityRain = (s.periodRainfall && s.periodRainfall[0]) || { obsMm: 0, max1hMm: 0, peakTime: '—' }
    const linked = Array.isArray(replay.linkedSchemes) ? replay.linkedSchemes : []
    const confirmedLinks = linked.filter((ls) => ls && ls.confirmedSnapshot)

    const schemeGrades = linked.map((ls) => {
      const f = S ? S.findTaskAndRun(st, ls.taskId, ls.runId) : { task: null, run: null }
      const sum = ls.confirmedSnapshot && ls.confirmedSnapshot.summary
      return {
        name: f.run ? f.run.name : ls.runId,
        window: f.task ? `${f.task.t0} (${f.task.leadHours || 72}h)` : '—',
        grade: sum ? sum.schemeGrade : '待核定',
        qrPct: sum ? `${sum.qrPct}%` : '—',
        avgNse: sum ? String(sum.avgNse) : '—',
        causes: sum && sum.causeSummary && sum.causeSummary.length
          ? sum.causeSummary.slice(0, 2).map((c) => `${c.cause}(${c.count})`).join('、')
          : (sum ? '整体拟合良好' : '—'),
      }
    })

    const summaryBlocks = linked
      .filter((ls) => ls && ls.reviewSummary && (ls.reviewSummary.situation || ls.reviewSummary.dispatchEffect || ls.reviewSummary.issues || ls.reviewSummary.suggestions))
      .map((ls) => {
        const f = S ? S.findTaskAndRun(st, ls.taskId, ls.runId) : { run: null }
        const nm = f.run ? f.run.name : ls.runId
        const rv = ls.reviewSummary
        return {
          name: nm,
          situation: rv.situation || '',
          dispatchEffect: rv.dispatchEffect || '',
          issues: rv.issues || '',
          suggestions: rv.suggestions || '',
        }
      })

    const sec1Situation = summaryBlocks.length && summaryBlocks[0].situation
      ? summaryBlocks.map((b) => `【${b.name}】${b.situation}`).join('\n')
      : `${replay.eventName}统计时段（${s.statStartTime} ~ ${s.statEndTime}，共 ${s.durationHours}h）内，余姚市全市实测累计面雨量 ${cityRain.obsMm} mm（最大 1h 雨强 ${cityRain.max1hMm} mm/h）；六大河区以${(s.basinRainfall || [])[0] ? s.basinRainfall[0].name + ' ' + s.basinRainfall[0].obsMm + ' mm' : '四明山区'}为降雨中心，四大水库库区面雨量依次为 ${(s.reservoirRainfall || []).map((x) => `${x.name} ${x.obsMm} mm`).join('、')}；余姚站实测最高水位 ${s.waterStats.yyObsMax} m，四明湖水库实测最高水位 ${s.waterStats.smhObsMax} m，外江镇海站最高潮位 ${s.waterStats.tidePeak} m（顶托约 ${s.waterStats.backwaterHrs}h）；本场次共发布历史预警 ${(s.warningRecords || []).length} 条。`

    const sec2Accuracy = confirmedLinks.length
      ? `依据 GB/T 22482-2008《水文情报预报规范》（实测水雨潮数据按方案起报时段调取自数据整编清洗库），本场次共关联已推送预报调度方案 ${linked.length} 套，已完成精度核定 ${confirmedLinks.length} 套：\n` +
        schemeGrades.map((g, i) => `${i + 1}. ${g.name}（${g.window}）：评定为「${g.grade}」，合格率 ${g.qrPct}，平均 NSE ${g.avgNse}，主要误差原因：${g.causes}。`).join('\n')
      : `本场次共关联已推送预报调度方案 ${linked.length} 套，当前尚未完成精度核定，请在「方案复盘」中点击各方案「精度评定」完成核定。`

    const trialOnly = (Array.isArray(unifiedRows) ? unifiedRows : []).filter((r) => r && !r.isLinked)
    const bs = s.benefitStats || {}
    const sec3Dispatch = `本场次共登记关联正式调令 ${(s.orders || []).length} 份、历史告警 ${(s.warningRecords || []).length} 条、骨干工程调度记录 ${(s.dispatchList || []).length} 处；应急响应最高达「${s.responsePeak}」。水库群累计拦洪约 ${bs.resStorageWan || 0} 万m³（预泄 ${bs.preReleaseWan || 0} 万m³、削峰率约 ${bs.peakReductionPct || 0}%），平原分通道外排总量 ${bs.totalOutDrainWan || 0} 万m³（北排入湾 ${bs.northDrainWan || 0} 万m³、东排姚江 ${bs.eastDrainWan || 0} 万m³）。` +
      (summaryBlocks.some((b) => b.dispatchEffect) ? '\n' + summaryBlocks.filter((b) => b.dispatchEffect).map((b) => `【${b.name}】${b.dispatchEffect}`).join('\n') : '') +
      (trialOnly.length ? `\n复盘阶段共开展 ${trialOnly.length} 组实测边界调度试算，可用于验证参数优化效果。` : '')

    const sec4Issues = summaryBlocks.some((b) => b.issues)
      ? summaryBlocks.filter((b) => b.issues).map((b) => `【${b.name}】\n${b.issues}`).join('\n\n')
      : '可在「方案复盘」中点击各已推送方案的「复盘总结」补充存在问题与薄弱环节。'

    const sec5Suggestions = summaryBlocks.some((b) => b.suggestions)
      ? summaryBlocks.filter((b) => b.suggestions).map((b) => `【${b.name}】\n${b.suggestions}`).join('\n\n')
      : '可在「方案复盘」中点击各已推送方案的「复盘总结」补充模型率定与预案优化建议。'

    return {
      docNo: `洪复〔${String(s.statStartTime || '2026').slice(0, 4)}〕${replay.eventCode || '01'}号`,
      title: `${replay.eventName}洪后复盘报告`,
      eventName: `${replay.eventName}（${replay.eventCode || ''}）`,
      timeRange: `${s.statStartTime} 至 ${s.statEndTime}（${s.durationHours} 小时）`,
      schemeCountLabel: `关联已推送方案 ${linked.length} 套（已核定 ${confirmedLinks.length} 套）`,
      compileUnit: '余姚市水利局（水旱灾害防御中心）',
      compiledBy: currentUserName(),
      compiledAt: formatStamp(new Date()),
      sec1Situation,
      sec2Accuracy,
      sec3Dispatch,
      sec4Issues,
      sec5Suggestions,
      periodRainfall: [s.cityRain].concat(s.basinRainfall || []).concat(s.reservoirRainfall || []).filter(Boolean),
      warningRecords: s.warningRecords || [],
      benefitStats: bs,
      schemeGrades,
      dispatchList: s.dispatchList || [],
      trials: trialOnly.map((t) => ({ name: t.name, kindLabel: t.kindLabel, yuyaoPeak: t.yuyaoPeak, smhPeak: t.smhPeak, freeboard: t.minFreeboard })),
    }
  }

  function buildReplayReportHtml(rep, forWord) {
    const esc = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    const nl = (s) => esc(s).replace(/\n/g, '<br/>')

    const rainTbl = (rep.periodRainfall || []).length
      ? `<table><thead><tr><th>统计区域</th><th>累计实测面雨量 (mm)</th><th>最大 1h 雨强 (mm/h)</th><th>最大 24h 雨量 (mm)</th><th>雨峰时刻</th></tr></thead>
         <tbody>${rep.periodRainfall.map((r) => `<tr><td>${esc(r.name)}</td><td><strong>${esc(r.obsMm)}</strong></td><td>${esc(r.max1hMm)}</td><td>${esc(r.max24hMm)}</td><td>${esc(r.peakTime)}</td></tr>`).join('')}</tbody></table>`
      : ''

    const warnTbl = (rep.warningRecords || []).length
      ? `<table><thead><tr><th>预警类别</th><th>预警等级</th><th>发布单位</th><th>有效时段</th><th>预警内容</th></tr></thead>
         <tbody>${rep.warningRecords.map((w) => `<tr><td>${esc(w.category)}</td><td><strong>${esc(w.level)}</strong></td><td>${esc(w.publisher)}</td><td>${esc(w.timeRange)}</td><td>${esc(w.text)}</td></tr>`).join('')}</tbody></table>`
      : ''

    const gradeTbl = (rep.schemeGrades || []).length
      ? `<table><thead><tr><th>已推送方案名称</th><th>起报时段</th><th>评定等级</th><th>合格率</th><th>平均 NSE</th><th>主要误差原因</th></tr></thead>
         <tbody>${rep.schemeGrades.map((g) => `<tr><td>${esc(g.name)}</td><td>${esc(g.window)}</td><td><strong>${esc(g.grade)}</strong></td><td>${esc(g.qrPct)}</td><td>${esc(g.avgNse)}</td><td>${esc(g.causes)}</td></tr>`).join('')}</tbody></table>`
      : ''

    const dispTbl = (rep.dispatchList || []).length
      ? `<table><thead><tr><th>工程名称</th><th>操作次数</th><th>末次工况 / 时间</th><th>数据来源</th><th>累计下泄/排量 (万m³)</th><th>水量复核</th></tr></thead>
         <tbody>${rep.dispatchList.map((d) => {
           const cntTxt = d.lastAction !== '关闭' && d.totalCount ? ` · ${d.lastOpenCount || 0}/${d.totalCount}${d.unitWord || '孔'}` : ''
           return `<tr><td>${esc(d.projName)}</td><td>${esc(d.opCount)} 次</td><td>${esc(d.lastAction)}${esc(cntTxt)}（${esc(d.lastTime)}）</td><td>${esc(d.sourceLabel || '人工录入')}</td><td>${esc(d.totalVol)}</td><td>${d.reviewed ? '已复核' : '待复核'}</td></tr>`
         }).join('')}</tbody></table>`
      : ''

    const trialTbl = (rep.trials || []).length
      ? `<table><thead><tr><th>复盘试算方案</th><th>类型</th><th>余姚站最高 (m)</th><th>四明湖最高 (m)</th><th>堤防最小超高 (m)</th></tr></thead>
         <tbody>${rep.trials.map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.kindLabel)}</td><td>${t.yuyaoPeak != null ? Number(t.yuyaoPeak).toFixed(2) : '—'}</td><td>${t.smhPeak != null ? Number(t.smhPeak).toFixed(2) : '—'}</td><td>${t.freeboard != null ? Number(t.freeboard).toFixed(2) : '—'}</td></tr>`).join('')}</tbody></table>`
      : ''

    return `<!DOCTYPE html>
<html lang="zh-CN"${forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"' : ''}>
<head>
<meta charset="UTF-8" />
<title>${esc(rep.title)} - ${esc(rep.docNo)}</title>
<style>
  @page { size: A4 portrait; margin: 18mm 16mm; }
  body { font-family: "SimSun", "FangSong", "Microsoft YaHei", serif; color: #1d2129; font-size: 13px; line-height: 1.7; margin: 0; padding: ${forWord ? '0' : '22px'}; background: #fff; }
  .sheet { max-width: 780px; margin: 0 auto; }
  .doc-title { text-align: center; font-size: 22px; font-weight: 700; color: #1d2129; letter-spacing: 2px; margin: 0 0 6px; font-family: "SimHei", "Microsoft YaHei", sans-serif; }
  .doc-no { text-align: center; font-size: 12.5px; color: #4e5969; margin-bottom: 10px; }
  .blue-line { border-top: 2.5px solid #165dff; border-bottom: 1px solid #165dff; height: 2px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 12px; }
  th, td { border: 1px solid #86909c; padding: 6px 8px; text-align: left; vertical-align: middle; }
  th, td.k { background: #f2f3f5; font-weight: 700; }
  h3 { font-size: 14px; font-weight: 700; margin: 14px 0 6px; padding-left: 8px; border-left: 3px solid #165dff; font-family: "Microsoft YaHei", sans-serif; }
  .box-para { margin: 4px 0 10px; padding: 8px 10px; border: 1px solid #d9dee7; background: #fafbfc; }
  .print-bar { text-align: right; margin-bottom: 12px; }
  @media print { .print-bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
<div class="sheet">
  ${forWord ? '' : '<div class="print-bar"><button onclick="window.print()" style="padding:6px 14px;background:#165dff;color:#fff;border:0;border-radius:4px;cursor:pointer;">打印 / 另存 PDF</button></div>'}
  <h1 class="doc-title">${esc(rep.title)}</h1>
  <div class="doc-no">报告编号：${esc(rep.docNo)}　｜　编制单位：${esc(rep.compileUnit)}</div>
  <div class="blue-line"></div>
  <table>
    <tr><td class="k" style="width:16%;">洪水场次</td><td style="width:34%;">${esc(rep.eventName)}</td><td class="k" style="width:16%;">统计时段</td><td style="width:34%;">${esc(rep.timeRange)}</td></tr>
    <tr><td class="k">复盘方案核定</td><td>${esc(rep.schemeCountLabel)}</td><td class="k">编制人 / 时间</td><td>${esc(rep.compiledBy)} · ${esc(rep.compiledAt)}</td></tr>
  </table>
  <h3>一、场次水雨情实况与历史告警（统计时段）</h3>
  <div class="box-para">${nl(rep.sec1Situation)}</div>
  ${rainTbl}
  ${warnTbl}
  <h3>二、已推送方案预报精度评定汇总</h3>
  <div class="box-para">${nl(rep.sec2Accuracy)}</div>
  ${gradeTbl}
  <h3>三、工程调度与复盘试算分析</h3>
  <div class="box-para">${nl(rep.sec3Dispatch)}</div>
  ${dispTbl}
  ${trialTbl}
  <h3>四、存在问题与薄弱环节</h3>
  <div class="box-para">${nl(rep.sec4Issues)}</div>
  <h3>五、模型率定与预案优化建议</h3>
  <div class="box-para">${nl(rep.sec5Suggestions)}</div>
</div>
</body>
</html>`
  }

  // 一键无损归入「典型洪水场次」（统一空间口径 + 历史告警 + 实测过程 + 复盘总结 + 前期初态）
  function archiveToTypicalFloods(replay, snap) {
    let list = []
    try {
      const raw = JSON.parse(global.localStorage.getItem(TYPICAL_FLOOD_KEY) || 'null')
      if (Array.isArray(raw)) list = raw
    } catch (_) { list = [] }
    const s = snap || buildArchiveSnapshot(replay)
    const best = replayBestGrade(replay)
    const id = replay.typicalFloodId || ('TYP-' + (replay.eventCode || Date.now().toString().slice(-4)))
    const cityMm = s.cityRain ? s.cityRain.obsMm : (s.periodRainfall[0] ? s.periodRainfall[0].obsMm : 0)
    const basinRain = (s.basinRainfall || []).map((b) => ({
      key: b.key,
      name: b.name,
      totalMm: b.obsMm,
      max24hMm: b.max24hMm,
    }))
    const reservoirRain = (s.reservoirRainfall || []).map((r) => ({
      key: r.key,
      name: r.name,
      sub: r.sub,
      totalMm: r.obsMm,
      max24hMm: r.max24hMm,
    }))
    const topBasin = basinRain.length ? basinRain.reduce((a, b) => (b.totalMm > a.totalMm ? b : a), basinRain[0]) : null
    const linkedSummaries = (replay.linkedSchemes || [])
      .map((ls) => ls && ls.reviewSummary)
      .filter((rv) => rv && (rv.situation || rv.dispatchEffect || rv.issues || rv.suggestions))
    const joinField = (k, fallback) => {
      const parts = linkedSummaries.map((rv) => String(rv[k] || '').trim()).filter(Boolean)
      return parts.length ? parts.join('\n') : fallback
    }
    const bs = s.benefitStats || {}
    const ws = s.waterStats || {}
    const isMeiyu = replay.eventType === 'meiyu' || String(replay.eventName || '').includes('梅汛')
    const rpRain = cityMm >= 280 ? '约50年一遇' : (cityMm >= 170 ? '约20年一遇' : '约10年一遇')
    const rpFlood = (ws.yyObsMax || 0) >= 3.0 ? '约50年一遇' : ((ws.yyObsMax || 0) >= 2.6 ? '约20年一遇' : '约10年一遇')
    const rpTide = (ws.tidePeak || 0) >= 3.3 ? '约20年一遇' : ((ws.tidePeak || 0) >= 2.9 ? '约10年一遇' : '约5年一遇')

    const entry = {
      id,
      code: `TF-${String(s.statStartTime || '2026').slice(0, 4)}-${String(replay.eventCode || '01').slice(-2)}`,
      replayId: replay.id,
      name: `${String(s.statStartTime || '2026').slice(0, 7).replace('-', '·')} ${replay.eventName}（${replay.eventCode || ''}）`,
      eventType: isMeiyu ? 'meiyu' : (replay.eventType || 'typhoon'),
      startTime: s.statStartTime,
      endTime: s.statEndTime,
      durationHours: s.durationHours,
      source: '洪后复盘归档',
      dataQualityTag: '实测整编',
      accuracyGrade: best ? best.schemeGrade : '待核定',
      returnPeriod: rpFlood,
      returnPeriodRain: rpRain,
      returnPeriodFlood: rpFlood,
      returnPeriodTide: rpTide,
      cityObsRainMm: cityMm,
      max1hMm: s.cityRain ? s.cityRain.max1hMm : 0,
      max24hMm: s.cityRain ? s.cityRain.max24hMm : 0,
      rainCenter: topBasin ? `${topBasin.name}（${topBasin.totalMm} mm）` : '四明山区',
      hourlyRain: clone(s.hourlyRain || []),
      basinRain,
      reservoirRain,
      periodRainfall: clone(s.periodRainfall || []),
      yuyaoObsPeak: ws.yyObsMax != null ? ws.yyObsMax : null,
      smhObsPeak: ws.smhObsMax != null ? ws.smhObsMax : null,
      tidePeak: ws.tidePeak != null ? ws.tidePeak : 2.95,
      tideStation: ws.tideStation || '镇海站',
      backwaterHrs: ws.backwaterHrs != null ? ws.backwaterHrs : 24,
      resStorageWan: bs.resStorageWan || Math.round(cityMm * 12.5),
      peakReductionPct: bs.peakReductionPct || 35,
      eastDrainWan: bs.eastDrainWan || 0,
      northDrainWan: bs.northDrainWan || 0,
      initialState: {
        soilState: isMeiyu ? '饱和' : '湿润',
        soilPreset: isMeiyu ? 'wet' : 'humid',
        prior7dRainMm: isMeiyu ? 96.4 : 34.2,
        yuyaoInitLevel: ws.yyInitLevel != null ? ws.yyInitLevel : 1.42,
        lunarDate: isMeiyu ? '梅雨常态潮汛' : '天文大潮期',
        reservoirInitLevels: {
          smh: ws.smhInitLevel != null ? ws.smhInitLevel : 14.92,
          lh: 40.95,
          lb: 45.65,
          sxk: 59.55,
        },
      },
      responsePeak: s.responsePeak || '余姚市防指 Ⅱ 级应急响应',
      warningRecords: clone(s.warningRecords || []),
      dispatchList: (s.dispatchList || []).map((d, idx) => ({
        id: d.id || `dp-rpl-${idx + 1}`,
        projName: d.projName,
        projType: d.projType,
        opCount: Number(d.opCount || 1),
        maxFlow: Number(d.maxFlow || round(Math.max(30, Number(d.totalVol || 80) * 0.08), 1)),
        totalVol: round(Number(d.totalVol || 0), 1),
        note: d.note || (d.lastAction ? `末次动作：${d.lastAction}（${d.lastTime || '—'}）` : '按调度方案执行'),
      })),
      summary: (replay.reportDraft && replay.reportDraft.sec1Situation)
        || joinField('situation', `${replay.eventName}统计时段（${s.statStartTime} ~ ${s.statEndTime}）内，全市面雨量 ${cityMm} mm，余姚站实测最高水位 ${ws.yyObsMax} m，四明湖水库最高水位 ${ws.smhObsMax} m，外江镇海站最高潮位 ${ws.tidePeak} m。`),
      impactSummary: {
        affectedArea: '姚江干流沿线低洼区域及四明山区局部支流片区',
        maxFloodDepth: `余姚站最高 ${ws.yyObsMax} m（超警 ${ws.yyOverWarnHrs || 0}h / 超保 ${ws.yyOverEnsureHrs || 0}h），主城区整体受控`,
        benefitNote: `四大水库累计拦蓄约 ${bs.resStorageWan || 0} 万m³（预泄 ${bs.preReleaseWan || 0} 万m³、削峰约 ${bs.peakReductionPct || 0}%），平原北排 ${bs.northDrainWan || 0} 万m³、东排 ${bs.eastDrainWan || 0} 万m³。`,
      },
      lessons: {
        rainFeature: joinField('situation', `统计时段 ${s.durationHours}h 内全市实测面雨量 ${cityMm} mm，最大 1h 雨强 ${s.cityRain ? s.cityRain.max1hMm : 0} mm/h。`),
        dispatchHighlight: joinField('dispatchEffect', `库河联合调度与北排/东排通道协同运行有效缓解了主城区防洪压力。`),
        weakPoints: joinField('issues', '外江高潮顶托期间平原自排受限，需关注强降雨前期腾库与抢排窗口。'),
        modelAdvice: joinField('suggestions', '可作为同类型洪水演练复现与模型参数率定校核的典型场次。'),
      },
      archivedAt: formatStamp(new Date()),
      archivedBy: currentUserName(),
      status: 'available',
    }
    const idx = list.findIndex((x) => x && (x.id === id || x.replayId === replay.id))
    if (idx >= 0) list.splice(idx, 1, entry)
    else list.unshift(entry)
    try {
      global.localStorage.setItem(TYPICAL_FLOOD_KEY, JSON.stringify(list))
    } catch (_) { /* ignore */ }
    return entry
  }

  // 推送洪后复盘经验候选至水利知识平台（共享 localStorage：yy.kb.experienceIntake.v1）
  function pushExperienceToKb(replay, payload) {
    let list = []
    try {
      const raw = JSON.parse(global.localStorage.getItem(KB_INTAKE_KEY) || 'null')
      if (Array.isArray(raw)) list = raw
    } catch (_) { list = [] }
    if (!list.length) {
      list = [
        { id: 'E1', event: '2021·烟花', summary: '北排提前开机对丈亭峰值影响的经验摘要', target: '历史场景', status: 'pending', pushedBy: '王立群', pushedAt: '2026-08-15 10:00' },
        { id: 'E2', event: '演练-2026春', summary: '潮位缺测导致计算失败的排障要点', target: '工程运维', status: 'pending', pushedBy: '陈工', pushedAt: '2026-05-12 14:20' },
      ]
    }
    const p = payload || {}
    const id = 'KBEXP-' + Date.now().toString().slice(-5)
    const rec = {
      id,
      replayId: replay ? replay.id : '',
      event: `${replay ? replay.eventName : '洪后复盘'}（${(replay && replay.eventCode) || ''}）`,
      summary: String(p.summary || '').trim(),
      detail: String(p.detail || '').trim(),
      target: p.target || '历史场景',
      status: 'pending',
      pushedBy: currentUserName(),
      pushedAt: formatStamp(new Date()),
    }
    list.unshift(rec)
    try {
      global.localStorage.setItem(KB_INTAKE_KEY, JSON.stringify(list))
    } catch (_) { /* ignore */ }
    return rec
  }

  global.Forecast2ReplayStore = {
    REPLAY_KEY,
    TYPICAL_FLOOD_KEY,
    KB_INTAKE_KEY,
    BASIN_AREAS,
    RESERVOIR_AREAS,
    CAUSE_OPTIONS,
    STATUS_META,
    loadReplays,
    saveReplays,
    resetReplays,
    getReplayById,
    getConfirmedAccuracy,
    replayConfirmedStats,
    replayBestGrade,
    resolveEventTimeWindow,
    computePeriodStats,
    evaluateReplayAccuracy,
    buildArchiveSnapshot,
    loadDispatchV6Summary,
    DISPATCH_OP_COLOR,
    DISPATCH_SOURCE_META,
    ensureReplayTrialTask,
    createReplayTrialRun,
    syncMirrorRunForCompare,
    buildReplayReportData,
    buildReplayReportHtml,
    archiveToTypicalFloods,
    pushExperienceToKb,
    getAccuracyRules,
    formatStamp,
    addHoursStamp,
    diffHours,
  }
})(window)
