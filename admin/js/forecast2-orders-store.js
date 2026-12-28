/**
 * 预报调度 2.0 · 调令管理共享数据层
 * - 聚焦外部正式调令增删改查、以及《洪水调度建议单》全量台账（含已登记与未登记）二次编辑、删除与转登记。
 * - 不与「工程调度」执行记录强关联，不设复杂变更接替链。
 */
;(function (global) {
  const ORDERS_KEY = 'yy.forecast2.orders.v1'
  const ADVICE_KEY = 'yy.forecast2.decision.advice.v1'

  const ORDER_STATUS = {
    active: { key: 'active', label: '生效中', color: 'green' },
    ended: { key: 'ended', label: '已结束', color: 'arcoblue' },
  }

  const ISSUE_METHODS = ['红头文件', '传真指令', '电话口令补录']
  const DEFAULT_ISSUERS = ['市防汛防台抗旱指挥部', '余姚市水利局', '宁波市防汛防台抗旱指挥部']
  const TYPE_LABEL = { reservoir: '水库', sluice: '水闸', pump: '泵站' }

  const clone = (v) => JSON.parse(JSON.stringify(v))
  const pad2 = (n) => String(n).padStart(2, '0')

  function formatStamp(d) {
    const dt = d instanceof Date ? d : new Date(d)
    if (!Number.isFinite(dt.getTime())) return ''
    return (
      dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()) +
      ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes())
    )
  }

  function parseMs(text) {
    if (!text) return NaN
    const norm = String(text).trim().replace('T', ' ').replace(/-/g, '/')
    const ms = new Date(norm).getTime()
    return Number.isFinite(ms) ? ms : NaN
  }

  function shortStamp(text) {
    if (!text) return '—'
    const s = String(text).trim()
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(5, 16) : s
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

  function engineeringCatalog() {
    let raw = []
    try {
      if (global.EngineeringArchive && typeof global.EngineeringArchive.loadActive === 'function') {
        raw = global.EngineeringArchive.loadActive() || []
      } else if (global.EngineeringArchive && typeof global.EngineeringArchive.load === 'function') {
        raw = global.EngineeringArchive.load() || []
      }
    } catch (_) { raw = [] }
    if (!Array.isArray(raw) || !raw.length) {
      raw = [
        { id: '1', name: '四明湖水库', type: 'reservoir', floodLimitLevel: 15.28, downstreamSafeDischarge: 80, dischargeStructures: [{ openingCount: 3 }] },
        { id: '2', name: '梁辉水库', type: 'reservoir', floodLimitLevel: 41.5, downstreamSafeDischarge: 100, dischargeStructures: [{ openingCount: 2 }] },
        { id: '4', name: '陆埠水库', type: 'reservoir', floodLimitLevel: 46.19, downstreamSafeDischarge: 100, dischargeStructures: [{ openingCount: 2 }] },
        { id: '13', name: '双溪口水库', type: 'reservoir', floodLimitLevel: 60.1, downstreamSafeDischarge: 167, dischargeStructures: [{ openingCount: 3 }] },
        { id: '3', name: '车厩水库', type: 'reservoir', floodLimitLevel: 36.4, downstreamSafeDischarge: 90, dischargeStructures: [{ openingCount: 2 }] },
        { id: '15', name: '陶家路闸', type: 'sluice', gateCount: 7, designFlow: 320 },
        { id: '16', name: '临海浦闸', type: 'sluice', gateCount: 6, designFlow: 240 },
        { id: '5', name: '蜀山大闸', type: 'sluice', gateCount: 3, designFlow: 280 },
        { id: '22', name: '通明闸', type: 'sluice', gateCount: 4, designFlow: 95 },
        { id: '14', name: '姚江大闸', type: 'sluice', gateCount: 36, designFlow: 820 },
        { id: '17', name: '后海舍节制闸', type: 'sluice', gateCount: 7, designFlow: 260 },
        { id: '18', name: '侯青江节制闸', type: 'sluice', gateCount: 6, designFlow: 80 },
        { id: '19', name: '慈江大闸', type: 'sluice', gateCount: 4, designFlow: 134 },
        { id: '21', name: '上虞枢纽闸', type: 'sluice', gateCount: 6, designFlow: 220 },
        { id: '20', name: '斗门闸', type: 'sluice', gateCount: 3, designFlow: 150 },
        { id: '6', name: '丈亭闸', type: 'sluice', gateCount: 2, designFlow: 160 },
        { id: '7', name: '双溪口水闸', type: 'sluice', gateCount: 2, designFlow: 90 },
        { id: '8', name: '后横江闸', type: 'sluice', gateCount: 3, designFlow: 65 },
        { id: '25', name: '乐安湖泵站', type: 'pump', unitCount: 6, designFlow: 120 },
        { id: '24', name: '泗门泵站', type: 'pump', unitCount: 4, designFlow: 100 },
        { id: '26', name: '侯青江泵站', type: 'pump', unitCount: 4, designFlow: 80 },
        { id: '28', name: '慈江泵站', type: 'pump', unitCount: 4, designFlow: 100 },
        { id: '27', name: '上虞枢纽泵', type: 'pump', unitCount: 6, designFlow: 165 },
        { id: '23', name: '陶家路泵站', type: 'pump', unitCount: 5, designFlow: 200 },
        { id: '9', name: '梁辉泵站', type: 'pump', unitCount: 4, designFlow: 15 },
        { id: '10', name: '牟山湖泵站', type: 'pump', unitCount: 2, designFlow: 8.5 },
      ]
    }
    return raw
      .filter((r) => r && (r.type === 'reservoir' || r.type === 'sluice' || r.type === 'pump'))
      .map((r) => {
        let totalCount = 1
        if (r.type === 'reservoir') {
          const ds = Array.isArray(r.dischargeStructures) ? r.dischargeStructures : []
          totalCount = ds.length ? ds.reduce((s, d) => s + Math.max(1, Number((d && d.openingCount) || 1)), 0) : 2
        } else if (r.type === 'sluice') {
          totalCount = Math.max(1, Number(r.gateCount || (Array.isArray(r.gates) ? r.gates.length : 1) || 1))
        } else {
          totalCount = Math.max(1, Number(r.unitCount || 1))
        }
        return {
          id: String(r.id || r.code || r.name),
          name: r.name,
          type: r.type,
          typeLabel: TYPE_LABEL[r.type] || r.type,
          totalCount,
          unitWord: r.type === 'pump' ? '台' : '孔',
        }
      })
  }

  function getFloodEvents() {
    try {
      if (global.FieldTyphoonStore && typeof global.FieldTyphoonStore.read === 'function') {
        const list = global.FieldTyphoonStore.read()
        if (Array.isArray(list) && list.length) return list
      }
    } catch (_) { /* ignore */ }
    return [
      { id: 'ty-5', name: '烟花', code: '202631', type: 'typhoon', startTime: '2026-08-10 08:00', endTime: '2026-08-14 08:00' },
      { id: 'ty-6', name: '查帕卡', code: '202632', type: 'typhoon', startTime: '2026-12-04 00:00', endTime: '' },
      { id: 'ty-7', name: '梅汛期强暴雨', code: '202606', type: 'rainstorm', startTime: '2026-06-18 08:00', endTime: '2026-06-22 18:00' },
    ]
  }

  // 与「方案比选」《洪水调度建议单》共用 localStorage 键（含已登记与未登记示范单）
  const ADVICE_SEED = [
    {
      id: 'ADV-SEED-1',
      kind: 'advice',
      docNo: '防调建〔2026〕0810-01号',
      title: '防洪工程联合调度建议单',
      eventId: 'ty-5',
      eventName: '烟花',
      taskId: 'T-20260810-1800',
      taskName: '烟花/72h/128.4mm/08-10 18:00',
      runId: 'V1-PRE80',
      runName: '库河联合调度-20260810-003',
      refRunName: '库河联合调度-20260810-001',
      toUnit: '市防汛防台抗旱指挥部',
      fromUnit: '市水利局（水旱灾害防御中心）',
      ccUnit: '各骨干水库管理处、流域重点闸泵管理单位、沿江镇（街道）防指',
      effectiveRange: '2026-08-10 09:30 至 2026-08-13 09:30',
      createdAt: '2026-08-10 09:05',
      situationText: '截至起报时刻，四明湖水库水位接近汛限，未来 72 小时余姚市累计面雨量 128.4 mm，外江存在高潮顶托窗口。',
      decisionText: '经会商比选，建议采纳「库河联合调度-20260810-003」方案：四明湖提前预泄至 14.80 m 腾库迎洪，沿江口门候潮抢排，骨干泵站提前预降底水。',
      reservoirActions: [
        { name: '四明湖水库', curAndLimit: '15.42 / 15.28 m', action: '预泄控泄', control: '控泄 50 m³/s（目标 14.80 m）', result: '最高 16.05 m / 期末 15.10 m' },
      ],
      gateActions: [
        { name: '陶家路闸', type: '挡潮闸', strategy: '候潮抢排，外潮高时闭闸挡潮', params: '开闸 1.2 m · 启用 3/7 孔', effect: '自排 34 h / 挡潮 4 次' },
        { name: '姚江大闸', type: '挡潮闸', strategy: '候潮抢排，外潮高时闭闸挡潮', params: '开闸 1.0 m · 启用 12/36 孔', effect: '自排 32 h / 挡潮 4 次' },
      ],
      pumpActions: [
        { name: '乐安湖泵站', strategy: '提前 0.20 m 预降底水强排', startLevel: '2.40 m 开机（停机 2.00 m）', capacity: '60 m³/s（3/6 台）', effect: '运行 22 h / 排量 93.6 万m³' },
      ],
      targetText: '余姚站最高水位控制 2.56 m 以下，城西最薄弱堤段保持安全超高 1.27 m。',
      riskText: '1. 密切监视外江潮位变化与强降雨中心偏移。',
      drafter: '王立群',
      reviewer: '陈工',
      approver: '李国平',
      flowStatus: '外部已下发调度令',
      externalOrderNo: '余防指〔2026〕0810-01号',
      externalOrderUnit: '市防汛防台抗旱指挥部',
    },
    {
      id: 'ADV-SEED-2',
      kind: 'advice',
      docNo: '防调建〔2026〕0810-02号',
      title: '防洪工程联合调度建议单',
      eventId: 'ty-5',
      eventName: '烟花',
      taskId: 'T-20260810-1800',
      taskName: '烟花/72h/128.4mm/08-10 18:00',
      runId: 'V2-PUMP',
      runName: '库河联合调度-20260810-004',
      refRunName: '库河联合调度-20260810-001',
      toUnit: '市防汛防台抗旱指挥部',
      fromUnit: '市水利局（水旱灾害防御中心）',
      ccUnit: '各骨干水库管理处、流域重点闸泵管理单位',
      effectiveRange: '2026-08-10 20:00 至 2026-08-12 20:00',
      createdAt: '2026-08-10 19:15',
      situationText: '鉴于台风外围螺旋雨带滞留，南部山区及北排片雨强持续偏强，建议增调梁辉水库与双溪口水库协同控泄，临海浦闸、蜀山大闸与慈江泵站联动抢排。',
      decisionText: '经对「库河联合调度-20260810-004」开展复核诊断，建议增开北部及姚西骨干排涝工程，压低平原河网底水，预留后续暴雨槽蓄空间。',
      reservoirActions: [
        { name: '梁辉水库', curAndLimit: '41.17 / 41.50 m', action: '控泄调度', control: '控泄 45 m³/s；保坝防洪高 44.80 m', result: '最高 42.90 m / 期末 41.30 m' },
        { name: '双溪口水库', curAndLimit: '59.76 / 60.10 m', action: '控泄错峰', control: '控泄 ≤ 80 m³/s；下游安全泄量 167 m³/s', result: '最高 60.62 m / 期末 59.95 m' },
      ],
      gateActions: [
        { name: '临海浦闸', type: '挡潮闸', strategy: '候潮抢排，外潮顶托时闭闸', params: '开闸 1.0 m · 启用 2/6 孔', effect: '自排 28 h' },
        { name: '蜀山大闸', type: '节制闸', strategy: '按控制水位开闸控泄', params: '开闸 1.0 m · 启用 2/3 孔', effect: '泄流 36 h' },
      ],
      pumpActions: [
        { name: '慈江泵站', strategy: '提前 0.20 m 预降底水强排', startLevel: '2.35 m 开机（停机 1.95 m）', capacity: '50 m³/s（2/4 台）', effect: '运行 18 h / 排量 48.6 万m³' },
      ],
      targetText: '余姚站最高水位控制 2.65 m 以下，确保北排及城区内河不超保证。',
      riskText: '1. 请重点核实慈江泵站、双溪口水库实时工况。',
      drafter: '王立群',
      reviewer: '陈工',
      approver: '',
      flowStatus: '已呈报待下令',
      externalOrderNo: '',
      externalOrderUnit: '市防汛防台抗旱指挥部',
    },
  ]

  const ORDERS_SEED = [
    {
      id: 'ORD-SEED-02',
      orderNo: '余防指〔2026〕0810-03号',
      title: '台风「烟花」次轮强降雨库河控泄与北排强排调度令',
      eventId: 'ty-5',
      eventName: '烟花',
      issuer: '市防汛防台抗旱指挥部',
      issueMethod: '红头文件',
      effectiveTime: '2026-08-10 17:30',
      endedTime: '',
      status: 'active',
      linkedAdviceId: '',
      linkedAdviceNo: '',
      linkedTaskId: 'T-20260810-1800',
      linkedRunId: 'V1-PRE80',
      linkedRunName: '库河联合调度-20260810-003',
      orderText: '自 8 月 10 日 17:30 起：四明湖水库加大控泄至 65 m³/s，陆埠水库做好控泄准备（≤ 40 m³/s），姚江大闸落潮抢排，乐安湖、泗门泵站持续开机抢排。',
      remark: '当前场次重点执行调令。',
      attachments: [
        { id: 'ord-att-2', name: '余防指0810-03号调令.pdf', sizeText: '528 KB', uploadedAt: '2026-08-10 17:32' },
        { id: 'ord-att-3', name: '防指会商传真签批页.jpg', sizeText: '640 KB', uploadedAt: '2026-08-10 17:33' },
      ],
      items: [
        { id: 'oi-21', projId: '1', projName: '四明湖水库', projType: 'reservoir', controlTarget: '控泄 65 m³/s（开度 ≥ 0.60 m）', execWindow: '08-10 17:30 起连续执行', note: '注意下游行洪安全' },
        { id: 'oi-22', projId: '4', projName: '陆埠水库', projType: 'reservoir', controlTarget: '开闸控泄 ≤ 40 m³/s（防超汛限）', execWindow: '08-10 18:00 起', note: '' },
        { id: 'oi-23', projId: '14', projName: '姚江大闸', projType: 'sluice', controlTarget: '开闸 10 孔落潮抢排（开度 1.10 m）', execWindow: '低潮自排窗口', note: '' },
        { id: 'oi-24', projId: '25', projName: '乐安湖泵站', projType: 'pump', controlTarget: '保持 3 台机组连续强排', execWindow: '08-10 17:30 起', note: '' },
        { id: 'oi-25', projId: '24', projName: '泗门泵站', projType: 'pump', controlTarget: '开机 2 台北排二通道抢排', execWindow: '08-10 17:30 起', note: '' },
      ],
      createdBy: '王立群',
      createdAt: '2026-08-10 17:32',
      updatedAt: '2026-08-10 17:32',
    },
    {
      id: 'ORD-SEED-01',
      orderNo: '余防指〔2026〕0810-01号',
      title: '四明湖水库前期预泄及沿江口门候潮抢排调度令',
      eventId: 'ty-5',
      eventName: '烟花',
      issuer: '市防汛防台抗旱指挥部',
      issueMethod: '红头文件',
      effectiveTime: '2026-08-10 09:30',
      endedTime: '2026-08-10 17:30',
      status: 'ended',
      linkedAdviceId: 'ADV-SEED-1',
      linkedAdviceNo: '防调建〔2026〕0810-01号',
      linkedTaskId: 'T-20260810-1800',
      linkedRunId: 'V1-PRE80',
      linkedRunName: '库河联合调度-20260810-003',
      orderText: '接市防指会商决定：自 8 月 10 日 09:30 起，四明湖水库开启泄洪闸按 50 m³/s 预泄腾库；陶家路闸、姚江大闸抓住低潮窗口全力抢排；乐安湖泵站提前开机预降内河底水。',
      remark: '首轮预泄调度令，已完成阶段任务并结束。',
      attachments: [
        { id: 'ord-att-1', name: '余防指0810-01号红头调度令.pdf', sizeText: '412 KB', uploadedAt: '2026-08-10 09:32' },
      ],
      items: [
        { id: 'oi-1', projId: '1', projName: '四明湖水库', projType: 'reservoir', controlTarget: '控泄 50 m³/s（目标 14.80 m）', execWindow: '08-10 09:30 ~ 16:30', note: '预泄腾库' },
        { id: 'oi-2', projId: '15', projName: '陶家路闸', projType: 'sluice', controlTarget: '开闸 3 孔候潮自排（开度 1.2 m）', execWindow: '低潮自排窗口', note: '' },
        { id: 'oi-3', projId: '14', projName: '姚江大闸', projType: 'sluice', controlTarget: '开闸 12 孔候潮抢排', execWindow: '低潮自排窗口', note: '' },
        { id: 'oi-4', projId: '25', projName: '乐安湖泵站', projType: 'pump', controlTarget: '开机 2~3 台强排（2.40 m 起排）', execWindow: '08-10 09:30 起', note: '' },
      ],
      createdBy: '王立群',
      createdAt: '2026-08-10 09:32',
      updatedAt: '2026-08-10 17:30',
    },
    {
      id: 'ORD-SEED-03',
      orderNo: '余水调〔2026〕0810-02号',
      title: '侯青江城区河网应急抢排口头指令补录',
      eventId: 'ty-5',
      eventName: '烟花',
      issuer: '余姚市水利局',
      issueMethod: '电话口令补录',
      effectiveTime: '2026-08-10 09:50',
      endedTime: '2026-08-10 15:30',
      status: 'ended',
      linkedAdviceId: '',
      linkedAdviceNo: '',
      linkedTaskId: '',
      linkedRunId: '',
      linkedRunName: '',
      orderText: '接市水利局值班长电话口令：立即开启侯青江泵站 2 台机组抽排城区内河积水，蜀山大闸配合控泄稳流，内河水位回落至 2.00 m 以下后停机结束。',
      remark: '应急补录调令，已结束归档。',
      attachments: [
        { id: 'ord-att-4', name: '局值班电话指令记录单.pdf', sizeText: '215 KB', uploadedAt: '2026-08-10 10:02' },
      ],
      items: [
        { id: 'oi-31', projId: '26', projName: '侯青江泵站', projType: 'pump', controlTarget: '开机 2 台强排（至内河 < 2.00 m）', execWindow: '08-10 09:50 ~ 15:30', note: '' },
        { id: 'oi-32', projId: '5', projName: '蜀山大闸', projType: 'sluice', controlTarget: '开闸 1~2 孔配合干流稳流', execWindow: '08-10 09:50 ~ 15:30', note: '' },
      ],
      createdBy: '陈工',
      createdAt: '2026-08-10 10:00',
      updatedAt: '2026-08-10 15:35',
    },
    {
      id: 'ORD-SEED-04',
      orderNo: '余防指〔2026〕0618-01号',
      title: '梅汛期强暴雨骨干水库错峰调度令（已归档）',
      eventId: 'ty-7',
      eventName: '梅汛期强暴雨',
      issuer: '市防汛防台抗旱指挥部',
      issueMethod: '红头文件',
      effectiveTime: '2026-06-18 10:00',
      endedTime: '2026-06-22 16:00',
      status: 'ended',
      linkedAdviceId: '',
      linkedAdviceNo: '',
      linkedTaskId: '',
      linkedRunId: '',
      linkedRunName: '',
      orderText: '梅汛期强降雨期间，四明湖水库、梁辉水库错峰拦蓄，姚江大闸候潮全力外排。',
      remark: '历史场次归档调令。',
      attachments: [],
      items: [
        { id: 'oi-41', projId: '1', projName: '四明湖水库', projType: 'reservoir', controlTarget: '控泄 ≤ 60 m³/s', execWindow: '06-18 10:00 ~ 06-22 16:00', note: '' },
        { id: 'oi-42', projId: '14', projName: '姚江大闸', projType: 'sluice', controlTarget: '候潮开闸自排', execWindow: '06-18 10:00 ~ 06-22 16:00', note: '' },
      ],
      createdBy: '王立群',
      createdAt: '2026-06-18 10:05',
      updatedAt: '2026-06-22 16:10',
    },
  ]

  function normalizeOrders(list) {
    return (list || []).map((o) => {
      if (!o) return o
      const st = o.status === 'active' ? 'active' : 'ended'
      return { ...o, status: st }
    })
  }

  function shiftYanhuaText(val) {
    if (typeof val === 'string') {
      return val
        .replace(/2026-12-01/g, '2026-08-10')
        .replace(/2026-12-02/g, '2026-08-11')
        .replace(/2026-12-03/g, '2026-08-12')
        .replace(/2026-12-04/g, '2026-08-13')
        .replace(/2026-12-05/g, '2026-08-14')
        .replace(/1201-/g, '0810-')
        .replace(/12-01/g, '08-10')
        .replace(/12 月 1 日/g, '8 月 10 日')
    }
    if (Array.isArray(val)) return val.map(shiftYanhuaText)
    if (val && typeof val === 'object') {
      const out = {}
      Object.keys(val).forEach((k) => { out[k] = shiftYanhuaText(val[k]) })
      return out
    }
    return val
  }

  function loadOrders() {
    try {
      const raw = JSON.parse(global.localStorage.getItem(ORDERS_KEY) || 'null')
      if (Array.isArray(raw) && raw.length) {
        const list = normalizeOrders(raw)
        const migKey = ORDERS_KEY + '.yanhuaAugAligned'
        let migrated = false
        try { migrated = global.localStorage.getItem(migKey) === '1' } catch (_) { /* ignore */ }
        if (!migrated) {
          const next = list.map((o) => (o && o.eventId === 'ty-5' ? shiftYanhuaText(o) : o))
          saveOrders(next)
          try { global.localStorage.setItem(migKey, '1') } catch (_) { /* ignore */ }
          return next
        }
        return list
      }
    } catch (_) { /* ignore */ }
    const seeded = clone(ORDERS_SEED)
    saveOrders(seeded)
    try { global.localStorage.setItem(ORDERS_KEY + '.yanhuaAugAligned', '1') } catch (_) { /* ignore */ }
    return seeded
  }

  function saveOrders(list) {
    try {
      global.localStorage.setItem(ORDERS_KEY, JSON.stringify(list || []))
    } catch (_) { /* ignore */ }
  }

  function loadAdvices() {
    try {
      const raw = JSON.parse(global.localStorage.getItem(ADVICE_KEY) || 'null')
      if (Array.isArray(raw) && raw.length) {
        const events = getFloodEvents()
        let list = raw.map((x) => {
          if (x && !x.eventId && x.eventName) {
            const ev = events.find((e) => e.name === x.eventName)
            if (ev) return { ...x, eventId: ev.id }
          }
          return x
        })
        const migKey = ADVICE_KEY + '.yanhuaAugAligned'
        let migrated = false
        try { migrated = global.localStorage.getItem(migKey) === '1' } catch (_) { /* ignore */ }
        if (!migrated) {
          list = list.map((a) => (a && (a.eventId === 'ty-5' || a.eventName === '烟花') ? shiftYanhuaText(a) : a))
          saveAdvices(list)
          try { global.localStorage.setItem(migKey, '1') } catch (_) { /* ignore */ }
        }
        return list
      }
    } catch (_) { /* ignore */ }
    const seeded = clone(ADVICE_SEED)
    saveAdvices(seeded)
    try { global.localStorage.setItem(ADVICE_KEY + '.yanhuaAugAligned', '1') } catch (_) { /* ignore */ }
    return seeded
  }

  function saveAdvices(list) {
    try {
      global.localStorage.setItem(ADVICE_KEY, JSON.stringify(list || []))
    } catch (_) { /* ignore */ }
  }

  function resetAll() {
    const seededOrders = clone(ORDERS_SEED)
    saveOrders(seededOrders)
    const seededAdvices = clone(ADVICE_SEED)
    saveAdvices(seededAdvices)

    if (global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function') {
      try {
        const st = global.Forecast2Store.loadState()
        const validOrderNos = new Set(seededOrders.map((o) => o.orderNo))
        let changed = false
        ;(st.tasks || []).forEach((t) => {
          ;(t.runs || []).forEach((r) => {
            if (r && r.linkedOrderId && r.linkedOrderId !== 'CMD-2026-01' && !validOrderNos.has(r.linkedOrderId)) {
              r.linkedOrderId = ''
              changed = true
            }
          })
        })
        if (changed) global.Forecast2Store.saveState(st)
      } catch (_) { /* ignore */ }
    }
    return { orders: seededOrders, advices: seededAdvices }
  }

  function syncAdviceOrderLink(order, clear) {
    if (!order || !order.linkedAdviceId) return
    const advices = loadAdvices()
    const hit = advices.find((a) => a && a.id === order.linkedAdviceId)
    if (hit) {
      if (clear) {
        if (hit.externalOrderNo === order.orderNo) {
          hit.externalOrderNo = ''
          hit.flowStatus = '已呈报待下令'
        }
      } else {
        hit.externalOrderNo = order.orderNo
        hit.externalOrderUnit = order.issuer || hit.externalOrderUnit || '市防汛防台抗旱指挥部'
        hit.flowStatus = '外部已下发调度令'
      }
      saveAdvices(advices)
    }
    if (order.linkedTaskId && order.linkedRunId && global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function') {
      try {
        const st = global.Forecast2Store.loadState()
        const t = (st.tasks || []).find((x) => x.id === order.linkedTaskId)
        const r = t && (t.runs || []).find((x) => x.id === order.linkedRunId)
        if (r) {
          r.linkedOrderId = clear ? '' : order.orderNo
          global.Forecast2Store.saveState(st)
        }
      } catch (_) { /* ignore */ }
    }
  }

  function registerOrder(payload) {
    const list = loadOrders()
    const nowStr = formatStamp(new Date())
    const entry = {
      id: 'ORD-' + Date.now(),
      orderNo: String(payload.orderNo || '').trim(),
      title: String(payload.title || '').trim(),
      eventId: payload.eventId || 'ty-5',
      eventName: payload.eventName || '',
      issuer: String(payload.issuer || '市防汛防台抗旱指挥部').trim(),
      issueMethod: payload.issueMethod || '红头文件',
      effectiveTime: payload.effectiveTime || nowStr,
      endedTime: payload.status === 'ended' ? (payload.endedTime || nowStr) : '',
      status: payload.status === 'ended' ? 'ended' : 'active',
      linkedAdviceId: payload.linkedAdviceId || '',
      linkedAdviceNo: payload.linkedAdviceNo || '',
      linkedTaskId: payload.linkedTaskId || '',
      linkedRunId: payload.linkedRunId || '',
      linkedRunName: payload.linkedRunName || '',
      orderText: String(payload.orderText || '').trim(),
      remark: String(payload.remark || '').trim(),
      attachments: Array.isArray(payload.attachments) ? clone(payload.attachments) : [],
      items: Array.isArray(payload.items) ? clone(payload.items) : [],
      createdBy: payload.createdBy || currentUserName(),
      createdAt: nowStr,
      updatedAt: nowStr,
    }
    list.unshift(entry)
    saveOrders(list)
    syncAdviceOrderLink(entry, false)
    return entry
  }

  function updateOrder(orderId, patch) {
    const list = loadOrders()
    const idx = list.findIndex((o) => o.id === orderId)
    if (idx < 0) return null
    const updated = {
      ...list[idx],
      ...clone(patch),
      updatedAt: formatStamp(new Date()),
    }
    list.splice(idx, 1, updated)
    saveOrders(list)
    syncAdviceOrderLink(updated, false)
    return updated
  }

  function endOrder(orderId, endTime) {
    const nowStr = formatStamp(new Date())
    return updateOrder(orderId, {
      status: 'ended',
      endedTime: endTime || nowStr,
    })
  }

  function deleteOrder(orderId) {
    const list = loadOrders()
    const target = list.find((o) => o.id === orderId)
    const next = list.filter((o) => o.id !== orderId)
    saveOrders(next)
    if (target) syncAdviceOrderLink(target, true)
    return next
  }

  function updateAdvice(adviceId, patch) {
    const list = loadAdvices()
    const idx = list.findIndex((a) => a && a.id === adviceId)
    if (idx < 0) return null
    const prev = list[idx]
    const updated = {
      ...prev,
      ...clone(patch),
      savedAt: formatStamp(new Date()),
    }
    if (String(updated.externalOrderNo || '').trim()) {
      updated.flowStatus = '外部已下发调度令'
    } else if (updated.flowStatus === '外部已下发调度令') {
      updated.flowStatus = '已呈报待下令'
    }
    list.splice(idx, 1, updated)
    saveAdvices(list)
    if (updated.taskId && updated.runId && global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function') {
      try {
        const st = global.Forecast2Store.loadState()
        const t = (st.tasks || []).find((x) => x.id === updated.taskId)
        const r = t && (t.runs || []).find((x) => x.id === updated.runId)
        if (r) {
          r.linkedOrderId = String(updated.externalOrderNo || '').trim()
          global.Forecast2Store.saveState(st)
        }
      } catch (_) { /* ignore */ }
    }
    return updated
  }

  function deleteAdvice(adviceId) {
    const list = loadAdvices()
    const target = list.find((a) => a && a.id === adviceId)
    const next = list.filter((a) => a && a.id !== adviceId)
    saveAdvices(next)
    if (target && target.taskId && target.runId && global.Forecast2Store && typeof global.Forecast2Store.loadState === 'function') {
      try {
        const st = global.Forecast2Store.loadState()
        const t = (st.tasks || []).find((x) => x.id === target.taskId)
        const r = t && (t.runs || []).find((x) => x.id === target.runId)
        if (r && r.linkedOrderId === target.externalOrderNo) {
          r.linkedOrderId = ''
          global.Forecast2Store.saveState(st)
        }
      } catch (_) { /* ignore */ }
    }
    return next
  }

  function itemsFromAdvice(advice, catalog) {
    if (!advice) return []
    const cat = catalog || engineeringCatalog()
    const findProj = (name, type) => cat.find((p) => p.name === name) || cat.find((p) => p.name.indexOf(name) >= 0 && p.type === type)
    const out = []
    ;(advice.reservoirActions || []).forEach((r, i) => {
      const p = findProj(r.name, 'reservoir')
      out.push({
        id: 'adv-res-' + i,
        projId: p ? p.id : '',
        projName: p ? p.name : r.name,
        projType: 'reservoir',
        controlTarget: r.control || r.action || '按防洪调度规则控泄',
        execWindow: advice.effectiveRange || '按令执行',
        note: r.result || '',
      })
    })
    ;(advice.gateActions || []).forEach((g, i) => {
      const p = findProj(g.name, 'sluice')
      out.push({
        id: 'adv-gate-' + i,
        projId: p ? p.id : '',
        projName: p ? p.name : g.name,
        projType: 'sluice',
        controlTarget: [g.params, g.strategy].filter(Boolean).join(' · ') || '候潮开闸抢排',
        execWindow: g.effect || '低潮自排窗口',
        note: '',
      })
    })
    ;(advice.pumpActions || []).forEach((pm, i) => {
      const p = findProj(pm.name, 'pump')
      out.push({
        id: 'adv-pump-' + i,
        projId: p ? p.id : '',
        projName: p ? p.name : pm.name,
        projType: 'pump',
        controlTarget: [pm.capacity, pm.startLevel].filter(Boolean).join(' · ') || '按控制水位启停强排',
        execWindow: pm.effect || '按令启排',
        note: pm.strategy || '',
      })
    })
    return out
  }

  global.Forecast2OrdersStore = {
    ORDERS_KEY,
    ADVICE_KEY,
    ORDER_STATUS,
    ISSUE_METHODS,
    DEFAULT_ISSUERS,
    TYPE_LABEL,
    formatStamp,
    shortStamp,
    parseMs,
    currentUserName,
    engineeringCatalog,
    getFloodEvents,
    loadOrders,
    saveOrders,
    loadAdvices,
    saveAdvices,
    resetOrders: () => resetAll().orders,
    resetAll,
    registerOrder,
    updateOrder,
    endOrder,
    deleteOrder,
    updateAdvice,
    deleteAdvice,
    itemsFromAdvice,
  }
})(window)
