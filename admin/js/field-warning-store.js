/**
 * 现场工作 · 预警发布共享台账
 * 预警发布列表与应急响应（当前等级、发布单位历程、简报）读写同一份记录。
 * 类别为「应急响应」的记录按发布单位串成响应节点。
 */
;(function (global) {
  const STORAGE_KEY = 'yy.field.warningRelease.v5'
  const LOCAL_PUBLISHER = '余姚市水利局'
  const PUBLISHER_OPTIONS = [
    '余姚市水利局',
    '余姚市防指',
    '余姚市气象台',
    '宁波市水利局',
    '省水利厅',
  ]

  function row(partial) {
    return Object.assign({
      attachment: '',
      command: '',
      commander: '',
      dutyUnit: '',
      basis: '',
      text: '',
      action: '',
      publisher: '',
      typhoonId: '',
      typhoonName: '',
      typhoonTrackId: '',
      typhoonTrackName: '',
      responseGroupId: '',
      linkedResponseLevel: '',
      linkedResponseId: '',
      sourceWarningId: '',
      sourceWarningCategory: '',
      sourceWarningLevel: '',
    }, partial)
  }

  const SEED = [
    row({
      id: 'wr-p1', category: '应急响应', publisher: '省水利厅', level: 'IV级应急响应', action: 'start',
      active: false, startTime: '2026-07-07 18:00:00', endTime: '2026-07-08 09:00:00',
      text: '启动水旱灾害防御Ⅳ级应急响应', basis: '根据气象部门发布的应急消息',
      responseGroupId: 'grp-pub-prov',
    }),
    row({
      id: 'wr-p2', category: '应急响应', publisher: '省水利厅', level: 'III级应急响应', action: 'upgrade',
      active: false, startTime: '2026-07-08 09:00:00', endTime: '2026-07-09 14:00:00',
      text: '应急响应升至Ⅲ级', basis: '省水利厅于7月8日14时升至Ⅲ级响应',
      responseGroupId: 'grp-pub-prov',
    }),
    row({
      id: 'wr-p3', category: '应急响应', publisher: '省水利厅', level: 'II级应急响应', action: 'upgrade',
      active: true, startTime: '2026-07-09 14:00:00', endTime: '',
      text: '应急响应升至Ⅱ级', basis: '目前Ⅱ级响应',
      responseGroupId: 'grp-pub-prov',
    }),
    row({
      id: 'wr-n1', category: '应急响应', publisher: '宁波市水利局', level: 'IV级应急响应', action: 'start',
      active: false, startTime: '2026-07-08 18:00:00', endTime: '2026-07-09 08:00:00',
      text: '启动水旱灾害防御Ⅳ级应急响应', basis: '宁波市水利局于7月8日18时启动Ⅳ级应急响应',
      responseGroupId: 'grp-pub-nb',
    }),
    row({
      id: 'wr-n2', category: '应急响应', publisher: '宁波市水利局', level: 'III级应急响应', action: 'upgrade',
      active: false, startTime: '2026-07-09 08:00:00', endTime: '2026-07-09 20:00:00',
      text: '应急响应升至Ⅲ级', basis: '7月9日8时升至Ⅲ级',
      responseGroupId: 'grp-pub-nb',
    }),
    row({
      id: 'wr-n3', category: '应急响应', publisher: '宁波市水利局', level: 'I级应急响应', action: 'upgrade',
      active: true, startTime: '2026-07-09 20:00:00', endTime: '',
      text: '应急响应升至Ⅰ级', basis: '7月9日20时升至Ⅰ级',
      responseGroupId: 'grp-pub-nb',
    }),
    row({
      id: 'wr-y1', category: '应急响应', publisher: '余姚市水利局', level: 'IV级应急响应', action: 'start',
      active: false, startTime: '2026-11-25 16:00:00', endTime: '2026-11-26 06:00:00',
      command: '余防指〔2026〕17号', commander: '市防指常务副指挥长', dutyUnit: '市防指办（应急管理局）',
      text: '启动防汛防台Ⅳ级应急响应', basis: '预计未来 24 小时面雨量 50 mm 以上',
      typhoonId: 'ty-1', typhoonName: '30号蔷薇（202630）', typhoonTrackId: '202630', typhoonTrackName: '202630 蔷薇',
      responseGroupId: 'grp-ty-1',
    }),
    row({
      id: 'wr-y2', category: '应急响应', publisher: '余姚市水利局', level: 'III级应急响应', action: 'upgrade',
      active: true, startTime: '2026-11-26 06:00:00', endTime: '',
      command: '余防指〔2026〕18号', commander: '市防指常务副指挥长', dutyUnit: '市防指办（应急管理局）',
      text: '应急响应升至Ⅲ级', basis: '姚江上游控制断面超警，气象预报未来 24 小时仍有 20～40 mm 降雨',
      typhoonId: 'ty-1', typhoonName: '30号蔷薇（202630）', typhoonTrackId: '202630', typhoonTrackName: '202630 蔷薇',
      responseGroupId: 'grp-ty-1',
    }),
    row({
      id: 'wr-cpk-y1', category: '应急响应', publisher: '余姚市水利局', level: 'IV级应急响应', action: 'start',
      active: true, startTime: '2026-12-04 07:30:00', endTime: '',
      command: '余防指〔2026〕24号', text: '启动水旱灾害防御Ⅳ级应急响应',
      basis: '中央气象台台风路径预报，查帕卡外围环流影响余姚',
      typhoonId: 'ty-6', typhoonName: '查帕卡（202632）', typhoonTrackId: '202632', typhoonTrackName: '202632 查帕卡',
      responseGroupId: 'grp-warn-wr-cpk-w1', sourceWarningId: 'wr-cpk-w1', sourceWarningCategory: '台风预警', sourceWarningLevel: '',
    }),
    row({
      id: 'wr-yh-p1', category: '应急响应', publisher: '省水利厅', level: 'IV级应急响应', action: 'start',
      active: false, startTime: '2026-08-10 08:00:00', endTime: '2026-08-11 09:00:00',
      text: '启动水旱灾害防御Ⅳ级应急响应', basis: '受台风「烟花」外围环流影响，浙东流域出现集中强降雨',
      typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花',
      responseGroupId: 'grp-ty-5',
    }),
    row({
      id: 'wr-yh-p2', category: '应急响应', publisher: '省水利厅', level: 'III级应急响应', action: 'upgrade',
      active: false, startTime: '2026-08-11 09:00:00', endTime: '2026-08-14 08:00:00',
      text: '应急响应升至Ⅲ级', basis: '姚江流域多站超警，省厅提升水旱灾害防御响应等级',
      typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花',
      responseGroupId: 'grp-ty-5',
    }),
    row({
      id: 'wr-yh-n1', category: '应急响应', publisher: '宁波市水利局', level: 'III级应急响应', action: 'start',
      active: false, startTime: '2026-08-10 10:00:00', endTime: '2026-08-11 10:00:00',
      text: '启动水旱灾害防御Ⅲ级应急响应', basis: '四明山区及姚江干流强降雨持续，叠加外江高潮顶托',
      typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花',
      responseGroupId: 'grp-ty-5',
    }),
    row({
      id: 'wr-yh-n2', category: '应急响应', publisher: '宁波市水利局', level: 'II级应急响应', action: 'upgrade',
      active: false, startTime: '2026-08-11 10:00:00', endTime: '2026-08-14 08:00:00',
      text: '应急响应升至Ⅱ级', basis: '余姚站接近保证水位，全市统筹姚江流域防洪排涝调度',
      typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花',
      responseGroupId: 'grp-ty-5',
    }),
    row({
      id: 'wr-yh-y1', category: '应急响应', publisher: '余姚市水利局', level: 'IV级应急响应', action: 'start',
      active: false, startTime: '2026-08-10 08:00:00', endTime: '2026-08-10 18:00:00',
      command: '余防指〔2026〕21号', text: '启动防汛防台Ⅳ级应急响应', basis: '台风「烟花」靠近，预计未来 72h 面雨量超 120 mm',
      typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花',
      responseGroupId: 'grp-ty-5',
    }),
    row({
      id: 'wr-yh-y2', category: '应急响应', publisher: '余姚市水利局', level: 'II级应急响应', action: 'upgrade',
      active: false, startTime: '2026-08-10 18:00:00', endTime: '2026-08-14 08:00:00',
      command: '余防指〔2026〕22号', text: '应急响应升至Ⅱ级', basis: '四明湖超汛限、余姚站超警戒，全面执行库河联合调度令',
      typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花',
      responseGroupId: 'grp-ty-5',
    }),
    row({
      id: 'wr-my-y1', category: '应急响应', publisher: '余姚市水利局', level: 'IV级应急响应', action: 'start',
      active: false, startTime: '2026-06-18 09:00:00', endTime: '2026-06-19 14:00:00',
      command: '余防指〔2026〕09号', text: '启动防汛Ⅳ级应急响应', basis: '梅汛期持续强降水，山区土壤饱和',
      typhoonId: 'ty-7', typhoonName: '梅汛期强暴雨（202606）',
      responseGroupId: 'grp-ty-7',
    }),
    row({
      id: 'wr-my-y2', category: '应急响应', publisher: '余姚市水利局', level: 'III级应急响应', action: 'upgrade',
      active: false, startTime: '2026-06-19 14:00:00', endTime: '2026-06-22 18:00:00',
      command: '余防指〔2026〕10号', text: '应急响应升至Ⅲ级', basis: '四明湖入库洪峰超 200 m³/s，启动水库错峰拦蓄调度',
      typhoonId: 'ty-7', typhoonName: '梅汛期强暴雨（202606）',
      responseGroupId: 'grp-ty-7',
    }),
    row({ id: 'wr-cpk-w1', category: '台风预警', publisher: '余姚市气象台', level: '', active: true, startTime: '2026-12-04 07:30:00', endTime: '', text: '台风「查帕卡」外围环流影响余姚，预计阵风 8～10 级', basis: '中央气象台台风路径预报，查帕卡外围环流影响余姚', typhoonId: 'ty-6', typhoonName: '查帕卡（202632）', typhoonTrackId: '202632', typhoonTrackName: '202632 查帕卡', responseGroupId: 'grp-warn-wr-cpk-w1', linkedResponseLevel: 'IV级应急响应', linkedResponseId: 'wr-cpk-y1' }),
    row({ id: 'wr-yh-w1', category: '台风预警', publisher: '余姚市气象台', level: '', active: false, startTime: '2026-08-10 07:30:00', endTime: '2026-08-12 18:00:00', text: '台风「烟花」靠近，预计过程阵风 10～12 级并伴强降水', basis: '中央气象台台风路径与大风预报', typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花' }),
    row({ id: 'wr-yh-w2', category: '暴雨预警', publisher: '余姚市气象台', level: '红色预警', active: false, startTime: '2026-08-10 16:20:00', endTime: '2026-08-11 20:00:00', text: '四明山区及主城区3小时降雨量超 80 mm，局部超 100 mm', basis: '雷达回波强降水中心停滞四明山区', typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花' }),
    row({ id: 'wr-yh-w3', category: '洪水预警', publisher: '余姚市水利局', level: '橙色预警', active: false, startTime: '2026-08-11 06:00:00', endTime: '2026-08-13 16:00:00', text: '姚江余姚站水位超警戒并逼近保证水位 2.60 m，请沿江低洼片区做好防范', basis: '余姚站实测水位达 2.52 m 且外江高潮顶托', typhoonId: 'ty-5', typhoonName: '烟花（202631）', typhoonTrackId: '202631', typhoonTrackName: '202631 烟花' }),
    row({ id: 'wr-my-w1', category: '暴雨预警', publisher: '余姚市气象台', level: '橙色预警', active: false, startTime: '2026-06-18 11:00:00', endTime: '2026-06-20 10:00:00', text: '梅雨锋面稳定维持，南部山区及上姚江片区持续强降雨', basis: '连续 24 小时面雨量超 80 mm', typhoonId: 'ty-7', typhoonName: '梅汛期强暴雨（202606）' }),
    row({ id: 'wr-my-w2', category: '洪水预警', publisher: '余姚市水利局', level: '黄色预警', active: false, startTime: '2026-06-19 16:00:00', endTime: '2026-06-22 08:00:00', text: '姚江余姚站及梁辉溪下游水位超警戒，注意沿河堤防巡查', basis: '余姚站实测水位超警戒水位 2.10 m', typhoonId: 'ty-7', typhoonName: '梅汛期强暴雨（202606）' }),
    row({ id: 'wr-5', category: '暴雨预警', publisher: '余姚市水利局', level: '红色预警', active: false, startTime: '2025-07-25 16:00:00', endTime: '2025-07-26 08:00:00' }),
    row({ id: 'wr-6', category: '台风预警', publisher: '余姚市水利局', level: '', active: true, startTime: '2026-10-23 08:00:00', endTime: '', attachment: '台风预警.pdf', typhoonId: 'ty-1', typhoonName: '30号蔷薇（202630）', typhoonTrackId: '202630', typhoonTrackName: '202630 蔷薇' }),
    row({ id: 'wr-7', category: '洪水预警', publisher: '余姚市水利局', level: '黄色预警', active: false, startTime: '2026-09-12 14:00:00', endTime: '2026-09-13 20:00:00' }),
  ]

  function clone(value) {
    return JSON.parse(JSON.stringify(value))
  }

  function isValid(item) {
    return !!item && typeof item.id === 'string' && typeof item.category === 'string'
  }

  function shiftYanhuaDate(text) {
    if (!text) return text
    return String(text)
      .replace(/2026-12-01/g, '2026-08-10')
      .replace(/2026-12-02/g, '2026-08-11')
      .replace(/2026-12-03/g, '2026-08-12')
      .replace(/2026-12-04/g, '2026-08-13')
      .replace(/2026-12-05/g, '2026-08-14')
  }

  function read() {
    try {
      const saved = JSON.parse(global.localStorage.getItem(STORAGE_KEY))
      if (Array.isArray(saved) && saved.length && saved.every(isValid)) {
        const augMigKey = STORAGE_KEY + '.yanhuaAugAligned'
        let augMigrated = false
        try { augMigrated = global.localStorage.getItem(augMigKey) === '1' } catch (_) { /* ignore */ }
        if (!augMigrated) {
          const next = saved.map((item) => {
            if (!item || item.typhoonId !== 'ty-5') return item
            return {
              ...item,
              startTime: shiftYanhuaDate(item.startTime),
              endTime: shiftYanhuaDate(item.endTime),
            }
          })
          try {
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
            global.localStorage.setItem(augMigKey, '1')
          } catch (_) { /* ignore */ }
          return next
        }
        return saved
      }
    } catch (_) { /* 首次或存储不可用时回退样例 */ }
    return clone(SEED)
  }

  function write(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []))
    } catch (_) { /* 仅保留内存态 */ }
  }

  function shortLevel(levelText) {
    const text = String(levelText || '')
    if (/紧急/.test(text)) return '紧急'
    if (/IV|Ⅳ/.test(text)) return 'Ⅳ'
    if (/III|Ⅲ/.test(text)) return 'Ⅲ'
    if (/II|Ⅱ/.test(text)) return 'Ⅱ'
    if (/I级|Ⅰ|^I(?!I)/.test(text)) return 'Ⅰ'
    return '—'
  }

  function fullResponseLevel(short) {
    const map = { Ⅰ: 'I级应急响应', Ⅱ: 'II级应急响应', Ⅲ: 'III级应急响应', Ⅳ: 'IV级应急响应', 紧急: '紧急应急响应' }
    return map[short] || (String(short || '') + '级应急响应')
  }

  function levelRank(level) {
    return { 紧急: 5, Ⅰ: 4, Ⅱ: 3, Ⅲ: 2, Ⅳ: 1 }[level] || 0
  }

  function emergencyRows(list) {
    return (list || []).filter((item) => item.category === '应急响应')
  }

  function warningRows(list) {
    return (list || []).filter((item) => item && item.category && item.category !== '应急响应')
  }

  /** 将「预警发布」的应急响应记录归属到同一响应主题/分组，确保应急响应页切换当前响应时响应历程联动更新 */
  function responseGroupOf(item) {
    if (!item) return ''
    if (item.responseGroupId) return String(item.responseGroupId)
    if (item.typhoonId) return 'grp-' + String(item.typhoonId)
    const pub = item.publisher || '未填写单位'
    return 'grp-pub-' + pub
  }

  /** 本级当前响应：优先余姚市水利局生效记录，否则取最新一条生效应急响应 */
  function activeEmergency(list) {
    const rows = emergencyRows(list || read()).filter((item) => item.active)
    if (!rows.length) return null
    const local = rows.filter((item) => item.publisher === LOCAL_PUBLISHER)
    const pool = local.length ? local : rows
    pool.sort((a, b) => String(b.startTime).localeCompare(String(a.startTime)))
    return pool[0]
  }

  function closePublisherActive(list, publisher, exceptId, endTime, groupId) {
    ;(list || []).forEach((item) => {
      if (item.category !== '应急响应' || item.publisher !== publisher || !item.active) return
      if (groupId && responseGroupOf(item) !== groupId) return
      if (exceptId && item.id === exceptId) return
      item.active = false
      if (!item.endTime) item.endTime = endTime || ''
    })
  }

  global.FieldWarningStore = {
    STORAGE_KEY,
    LOCAL_PUBLISHER,
    PUBLISHER_OPTIONS,
    seed() { return clone(SEED) },
    read,
    write,
    shortLevel,
    fullResponseLevel,
    levelRank,
    emergencyRows,
    warningRows,
    responseGroupOf,
    activeEmergency,
    closePublisherActive,
  }
})(window)
