;(function () {
  function arcoProStorageKey(key) {
    const ctx = window.ArcoProPreviewContext
    return ctx && typeof ctx.storageKey === 'function' ? ctx.storageKey(key) : key
  }

  const LAYOUT_STORAGE_KEY = arcoProStorageKey('arco-pro-layout-mode')
  const MENU_COLLAPSE_STORAGE_KEY = arcoProStorageKey('arco-pro-menu-collapsed')
  const MSG_STORAGE_KEY = arcoProStorageKey('yuyao-msg-center-v1')
  const MSG_PREF_STORAGE_KEY = arcoProStorageKey('yuyao-msg-prefs-v1')
  const MSG_TOAST_SESSION_KEY = arcoProStorageKey('yuyao-msg-toast-init-v1')

  const MSG_CATEGORIES = [
    {
      code: 'forecast_warning',
      label: '预报任务预警',
      shortLabel: '预报预警',
      icon: 'icon-field-forecast',
      tagColor: 'orangered',
      mandatoryUrgent: true,
      desc: '预报任务计算完成后触及超汛限、超警戒、超保证等风险预警',
    },
    {
      code: 'warning_release',
      label: '预警发布消息',
      shortLabel: '预警发布',
      icon: 'icon-field-warning',
      tagColor: 'red',
      mandatoryUrgent: true,
      desc: '预警单拟制审批、正式发布、升级/降级与预警解除通知',
    },
    {
      code: 'realtime_alarm',
      label: '实时监测告警',
      shortLabel: '监测告警',
      icon: 'icon-field-response',
      tagColor: 'orange',
      mandatoryUrgent: true,
      desc: '水雨工情实时超阈值、设备/视频离线与监测异常告警（支持连续折叠）',
    },
    {
      code: 'business',
      label: '业务消息',
      shortLabel: '业务',
      icon: 'icon-clipboard',
      tagColor: 'arcoblue',
      mandatoryUrgent: false,
      desc: '应急响应启动、工程调度指令、会商通知、工程巡查隐患上报等',
    },
    {
      code: 'system',
      label: '系统消息',
      shortLabel: '系统',
      icon: 'icon-settings',
      tagColor: 'gray',
      mandatoryUrgent: false,
      desc: '计算引擎/数据接口异常、账号权限变更、密码提醒与平台维护公告',
    },
    {
      code: 'agent_task',
      label: '智能体任务提醒',
      shortLabel: '智能体',
      icon: 'icon-robot',
      tagColor: 'purple',
      mandatoryUrgent: false,
      desc: 'AI 智能体长耗时分析、推演报告生成、文档解析完成或异常介入提醒',
    },
  ]

  const MSG_LEVELS = {
    urgent: { label: '紧急', color: 'red', tone: 'danger', priority: 4 },
    important: { label: '重要', color: 'orangered', tone: 'warning', priority: 3 },
    normal: { label: '一般', color: 'arcoblue', tone: 'primary', priority: 2 },
    info: { label: '通知', color: 'gray', tone: 'success', priority: 1 },
  }

  function defaultPreferences() {
    return {
      forecast_warning: { receiveEnabled: true, popupEnabled: true, soundEnabled: true, lockReceive: true, lockTip: '含核心防汛预报预警，系统强制接收' },
      warning_release: { receiveEnabled: true, popupEnabled: true, soundEnabled: true, lockReceive: true, lockTip: '含防汛预警发布与审批，系统强制接收' },
      realtime_alarm: { receiveEnabled: true, popupEnabled: true, soundEnabled: true, lockReceive: true, lockTip: '含超保/超设计监测红线告警，系统强制接收' },
      business: { receiveEnabled: true, popupEnabled: true, soundEnabled: false, lockReceive: false },
      system: { receiveEnabled: true, popupEnabled: false, soundEnabled: false, lockReceive: false },
      agent_task: { receiveEnabled: true, popupEnabled: true, soundEnabled: true, lockReceive: false },
    }
  }

  function pad2(n) {
    return String(n).padStart(2, '0')
  }

  function formatMsgDateTime(ts) {
    const d = ts instanceof Date ? ts : new Date(ts)
    return (
      d.getFullYear() +
      '-' +
      pad2(d.getMonth() + 1) +
      '-' +
      pad2(d.getDate()) +
      ' ' +
      pad2(d.getHours()) +
      ':' +
      pad2(d.getMinutes()) +
      ':' +
      pad2(d.getSeconds())
    )
  }

  function createSeedFloodMessages() {
    const now = Date.now()
    const min = 60 * 1000
    const hour = 60 * min
    const day = 24 * hour
    const seeds = [
      {
        id: 'MSG2026122301',
        category: 'realtime_alarm',
        subType: 'exceed_guarantee_water',
        level: 'urgent',
        title: '姚江大闸上游站水位超保证阈值（4.18m）',
        summary: '当前水位 4.18m，超保证水位（4.00m）0.18m，近 10 分钟持续上涨，请立即核查监测断面与闸门启闭工况。',
        sender: '实时水雨工情监测',
        bizType: 'realtime_station',
        bizId: 'ST-YJDZ-01',
        jumpRoute: 'realtime-monitoring.html?station=ST-YJDZ-01',
        jumpLabel: '查看实时监测',
        collapseKey: 'realtime_alarm:ST-YJDZ-01:urgent',
        triggerCount: 4,
        firstTriggerAt: now - 18 * min,
        lastTriggerAt: now - 3 * min,
        unread: true,
        collapseLogs: [
          { time: now - 18 * min, detail: '水位 4.02m（超保证 0.02m），触发紧急告警' },
          { time: now - 13 * min, detail: '水位 4.09m（超保证 0.09m），较前次 +0.07m' },
          { time: now - 8 * min, detail: '水位 4.14m（超保证 0.14m），较前次 +0.05m' },
          { time: now - 3 * min, detail: '水位 4.18m（超保证 0.18m），较前次 +0.04m' },
        ],
      },
      {
        id: 'MSG2026122302',
        category: 'forecast_warning',
        subType: 'plain_forecast_warning',
        level: 'urgent',
        title: '平原河网滚动预报任务 #YB-20261223-06 触发超警戒预警',
        summary: '未来 6 小时余姚站最高预报水位 3.62m（超警戒 0.32m），覆盖 3 个沿江排涝片区，建议尽快开展会商与预泄。',
        sender: '预报调度计算引擎',
        bizType: 'forecast_task',
        bizId: 'YB-20261223-06',
        jumpRoute: 'forecast2-tasks.html?taskId=YB-20261223-06',
        jumpLabel: '查看预报任务',
        collapseKey: 'forecast_warning:YB-20261223-06:urgent',
        triggerCount: 1,
        firstTriggerAt: now - 12 * min,
        lastTriggerAt: now - 12 * min,
        unread: true,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122303',
        category: 'warning_release',
        subType: 'warning_pending_approve',
        level: 'important',
        title: '余姚市暴雨洪水橙色预警待审批签发',
        summary: '防办值班员已拟制《余姚市姚江干流洪水橙色预警（2026第14期）》，请于 30 分钟内完成签批发布。',
        sender: '预警发布管理模块',
        bizType: 'warning_order',
        bizId: 'YJ-20261223-14',
        jumpRoute: 'field-warning-release.html?warningId=YJ-20261223-14',
        jumpLabel: '前往预警发布',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 25 * min,
        lastTriggerAt: now - 25 * min,
        unread: true,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122304',
        category: 'agent_task',
        subType: 'agent_diagnosis_done',
        level: 'important',
        title: '智能体已完成《姚江流域洪涝态势综合研判报告》生成',
        summary: '已自动融合近 24 小时实测雨情与 3 组预报方案结果，生成 6 项调度建议与风险点位清单，请查阅确认。',
        sender: '防洪调度智能体',
        bizType: 'agent_task',
        bizId: 'AGT-20261223-09',
        jumpRoute: 'forecast2-diagnosis.html?agentTaskId=AGT-20261223-09',
        jumpLabel: '查看研判报告',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 32 * min,
        lastTriggerAt: now - 32 * min,
        unread: true,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122305',
        category: 'realtime_alarm',
        subType: 'rainfall_exceed_50',
        level: 'important',
        title: '四明山雨量站 1 小时降雨量达 56.4mm（超 50mm 阈值）',
        summary: '强降雨中心位于南部山区，累计 3 小时雨量 108.2mm，请注意山洪灾害防范与水库入库流量突变。',
        sender: '实时水雨工情监测',
        bizType: 'realtime_station',
        bizId: 'RN-SMS-08',
        jumpRoute: 'realtime-monitoring.html?station=RN-SMS-08',
        jumpLabel: '查看雨情监测',
        collapseKey: 'realtime_alarm:RN-SMS-08:important',
        triggerCount: 2,
        firstTriggerAt: now - 48 * min,
        lastTriggerAt: now - 40 * min,
        unread: true,
        collapseLogs: [
          { time: now - 48 * min, detail: '1小时雨量 51.2mm（超 50mm 阈值）' },
          { time: now - 40 * min, detail: '1小时雨量 56.4mm（持续强降雨）' },
        ],
      },
      {
        id: 'MSG2026122306',
        category: 'business',
        subType: 'emergency_response_start',
        level: 'important',
        title: '防汛Ⅲ级应急响应启动通知',
        summary: '市防指决定自今日 16:30 起启动防汛Ⅲ级应急响应，请各水利工程管理单位严格落实 24 小时领导带班与值守。',
        sender: '应急响应协同',
        bizType: 'emergency_response',
        bizId: 'ER-20261223-03',
        jumpRoute: 'field-emergency-response.html?responseId=ER-20261223-03',
        jumpLabel: '查看应急响应',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 55 * min,
        lastTriggerAt: now - 55 * min,
        unread: true,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122307',
        category: 'forecast_warning',
        subType: 'reservoir_forecast_warning',
        level: 'important',
        title: '四明湖水库入库洪水预报超汛限预警',
        summary: '水库群耦合预报显示今日 22:00 库水位将达 16.45m（超汛限 0.25m），建议提前核定泄洪预案。',
        sender: '水库预报模型',
        bizType: 'reservoir_forecast',
        bizId: 'SK-20261223-02',
        jumpRoute: 'reservoir-forecast-task-detail.html?taskId=SK-20261223-02',
        jumpLabel: '查看水库预报',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 1.4 * hour,
        lastTriggerAt: now - 1.4 * hour,
        unread: true,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122308',
        category: 'business',
        subType: 'dispatch_order_issued',
        level: 'normal',
        title: '梁辉水库预泄调度指令（#DD-20261223-11）已下发',
        summary: '指令要求 17:00 起开闸预泄，控制下泄流量 35m³/s，请闸站值守人员按时回传执行照片与开度记录。',
        sender: '工程调度指令',
        bizType: 'dispatch_order',
        bizId: 'DD-20261223-11',
        jumpRoute: 'forecast2-orders.html?orderId=DD-20261223-11',
        jumpLabel: '查看调令详情',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 2.1 * hour,
        lastTriggerAt: now - 2.1 * hour,
        unread: true,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122309',
        category: 'system',
        subType: 'interface_timeout_warn',
        level: 'important',
        title: '气象雷达降雨数据同步接口短暂超时（已自动重连）',
        summary: '15:10–15:14 省气象局雷达外推接口响应超时，系统已自动切换备用链路补采缺失时段格点数据。',
        sender: '数据接入监控',
        bizType: 'operation_log',
        bizId: 'LOG-20261223-88',
        jumpRoute: 'portal-operation-logs.html',
        jumpLabel: '查看运行日志',
        collapseKey: 'system:radar_sync:important',
        triggerCount: 2,
        firstTriggerAt: now - 2.6 * hour,
        lastTriggerAt: now - 2.3 * hour,
        unread: true,
        collapseLogs: [
          { time: now - 2.6 * hour, detail: '主链路请求超时（HTTP 504），触发第 1 次重试' },
          { time: now - 2.3 * hour, detail: '备用链路补采完成，已恢复正常同步' },
        ],
      },
      {
        id: 'MSG2026122310',
        category: 'agent_task',
        subType: 'agent_kb_ingest_fail',
        level: 'important',
        title: '知识库文档《余姚市防洪调度规程（2026修订）》解析需人工核验',
        summary: '智能体切片解析完成，识别到 4 条水闸控制水位表条款存在跨页合并歧义，请人工确认后正式入库。',
        sender: '知识加工智能体',
        bizType: 'kb_ingest',
        bizId: 'KB-20261223-04',
        jumpRoute: 'kb-clause-review.html',
        jumpLabel: '进入条款核验',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 3.5 * hour,
        lastTriggerAt: now - 3.5 * hour,
        unread: false,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122311',
        category: 'warning_release',
        subType: 'warning_published',
        level: 'info',
        title: '姚江流域洪水蓝色预警（2026第13期）已正式发布',
        summary: '预警信息已同步推送至门户、大屏与相关防汛责任人，发布渠道状态全部正常。',
        sender: '预警发布管理模块',
        bizType: 'warning_order',
        bizId: 'YJ-20261223-13',
        jumpRoute: 'field-warning-release.html?warningId=YJ-20261223-13',
        jumpLabel: '查看发布记录',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 5 * hour,
        lastTriggerAt: now - 5 * hour,
        unread: false,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122312',
        category: 'realtime_alarm',
        subType: 'video_offline',
        level: 'normal',
        title: '西横河闸下游视频监控站点信号中断',
        summary: '监测设备离线已超过 15 分钟，已同步通知运维人员核查供电与光纤链路。',
        sender: '视频监控服务',
        bizType: 'video_device',
        bizId: 'CAM-XHH-04',
        jumpRoute: 'video-management.html',
        jumpLabel: '查看视频设备',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 6 * hour,
        lastTriggerAt: now - 6 * hour,
        unread: false,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122313',
        category: 'business',
        subType: 'patrol_hazard',
        level: 'normal',
        title: '在建堤防加固工程巡查隐患上报待复核',
        summary: '巡查员上报「候青门段围堰渗水点」隐患记录，请工程科责任人在线复核处置建议。',
        sender: '工程巡查协同',
        bizType: 'construction_hazard',
        bizId: 'HZ-20261222-05',
        jumpRoute: 'field-construction.html',
        jumpLabel: '查看工程隐患',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - day,
        lastTriggerAt: now - day,
        unread: false,
        collapseLogs: [],
      },
      {
        id: 'MSG2026122314',
        category: 'system',
        subType: 'role_permission_change',
        level: 'info',
        title: '账号角色组权限已更新',
        summary: '统一门户管理员已为您授权「调度运行组」及「预报调度业务平台」访问权限。',
        sender: '统一门户权限中心',
        bizType: 'user_setting',
        bizId: 'PERM-20261221',
        jumpRoute: 'user-setting.html',
        jumpLabel: '查看个人设置',
        collapseKey: '',
        triggerCount: 1,
        firstTriggerAt: now - 2 * day,
        lastTriggerAt: now - 2 * day,
        unread: false,
        collapseLogs: [],
      },
    ]
    return seeds
  }

  window.ArcoProMessageStore = (function () {
    let messages = null
    let preferences = null
    let toastQueue = []

    function loadMessages() {
      if (messages) return messages
      try {
        const raw = localStorage.getItem(MSG_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed) && parsed.length) {
            messages = parsed
            return messages
          }
        }
      } catch (e) {
        /* ignore */
      }
      messages = createSeedFloodMessages()
      saveMessages()
      return messages
    }

    function saveMessages() {
      try {
        localStorage.setItem(MSG_STORAGE_KEY, JSON.stringify(messages || []))
      } catch (e) {
        /* ignore */
      }
    }

    function loadPreferences() {
      if (preferences) return preferences
      const base = defaultPreferences()
      try {
        const raw = localStorage.getItem(MSG_PREF_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (parsed && typeof parsed === 'object') {
            Object.keys(base).forEach((k) => {
              if (parsed[k]) {
                base[k] = {
                  ...base[k],
                  receiveEnabled: base[k].lockReceive ? true : parsed[k].receiveEnabled !== false,
                  popupEnabled: !!parsed[k].popupEnabled,
                  soundEnabled: !!parsed[k].soundEnabled,
                }
              }
            })
          }
        }
      } catch (e) {
        /* ignore */
      }
      preferences = base
      return preferences
    }

    function savePreferences() {
      try {
        localStorage.setItem(MSG_PREF_STORAGE_KEY, JSON.stringify(preferences || defaultPreferences()))
      } catch (e) {
        /* ignore */
      }
    }

    function emitChange() {
      try {
        window.dispatchEvent(new CustomEvent('arco-pro-messages-change'))
      } catch (e) {
        /* ignore */
      }
    }

    function enqueueToast(msg) {
      const prefs = loadPreferences()
      const pref = prefs[msg.category] || {}
      const isUrgent = msg.level === 'urgent'
      const isImportant = msg.level === 'important'
      if (!isUrgent && !(isImportant && pref.popupEnabled)) return
      const next = toastQueue.filter((item) => item.id !== msg.id)
      next.unshift({
        id: msg.id,
        category: msg.category,
        level: msg.level,
        title: msg.title,
        summary: msg.summary,
        triggerCount: msg.triggerCount || 1,
        jumpRoute: msg.jumpRoute,
        jumpLabel: msg.jumpLabel || '立即处理',
        lastTriggerAt: msg.lastTriggerAt,
      })
      toastQueue = next.slice(0, 3)
      emitChange()
    }

    // 首次会话加载时，如有未读紧急告警且尚未展示过开屏强提醒，则触发 1 条最新紧急告警浮窗
    function initSessionToastOnce() {
      try {
        if (sessionStorage.getItem(MSG_TOAST_SESSION_KEY) === '1') return
        sessionStorage.setItem(MSG_TOAST_SESSION_KEY, '1')
      } catch (e) {
        /* ignore */
      }
      const list = loadMessages()
      const urgent = list.find((m) => m.unread && m.level === 'urgent')
      if (urgent) enqueueToast(urgent)
    }

    initSessionToastOnce()

    return {
      categories: MSG_CATEGORIES,
      levels: MSG_LEVELS,
      formatDateTime: formatMsgDateTime,
      getCategoryMeta(code) {
        return MSG_CATEGORIES.find((c) => c.code === code) || MSG_CATEGORIES[0]
      },
      getLevelMeta(level) {
        return MSG_LEVELS[level] || MSG_LEVELS.info
      },
      getMessages() {
        return loadMessages()
          .slice()
          .sort((a, b) => (b.lastTriggerAt || 0) - (a.lastTriggerAt || 0))
      },
      getPreferences() {
        return JSON.parse(JSON.stringify(loadPreferences()))
      },
      setPreference(category, patch) {
        const prefs = loadPreferences()
        if (!prefs[category]) return
        const next = { ...prefs[category], ...patch }
        if (prefs[category].lockReceive) next.receiveEnabled = true
        prefs[category] = next
        savePreferences()
        emitChange()
      },
      resetPreferences() {
        preferences = defaultPreferences()
        savePreferences()
        emitChange()
      },
      getUnreadCount(category) {
        const list = loadMessages()
        const prefs = loadPreferences()
        return list.filter((m) => {
          if (!m.unread) return false
          const pref = prefs[m.category]
          if (pref && !pref.receiveEnabled && m.level !== 'urgent') return false
          if (!category || category === 'all') return true
          return m.category === category
        }).length
      },
      hasUrgentUnread() {
        return loadMessages().some((m) => m.unread && m.level === 'urgent')
      },
      markRead(ids) {
        const set = new Set(Array.isArray(ids) ? ids : [ids])
        const list = loadMessages()
        let changed = 0
        list.forEach((m) => {
          if (set.has(m.id) && m.unread) {
            m.unread = false
            changed += 1
          }
        })
        toastQueue = toastQueue.filter((t) => !set.has(t.id))
        if (changed) {
          saveMessages()
        }
        emitChange()
        return changed
      },
      markUnread(ids) {
        const set = new Set(Array.isArray(ids) ? ids : [ids])
        const list = loadMessages()
        let changed = 0
        list.forEach((m) => {
          if (set.has(m.id) && !m.unread) {
            m.unread = true
            changed += 1
          }
        })
        if (changed) {
          saveMessages()
          emitChange()
        }
        return changed
      },
      markAllRead(category) {
        const list = loadMessages()
        let changed = 0
        list.forEach((m) => {
          if ((!category || category === 'all' || m.category === category) && m.unread) {
            m.unread = false
            changed += 1
          }
        })
        if (!category || category === 'all') toastQueue = []
        else toastQueue = toastQueue.filter((t) => t.category !== category)
        if (changed) {
          saveMessages()
        }
        emitChange()
        return changed
      },
      remove(ids) {
        const set = new Set(Array.isArray(ids) ? ids : [ids])
        const list = loadMessages()
        const next = list.filter((m) => !set.has(m.id))
        const removed = list.length - next.length
        messages = next
        toastQueue = toastQueue.filter((t) => !set.has(t.id))
        if (removed) {
          saveMessages()
          emitChange()
        }
        return removed
      },
      getActiveToasts() {
        return toastQueue.slice()
      },
      dismissToast(id) {
        toastQueue = toastQueue.filter((t) => t.id !== id)
        emitChange()
      },
      pushMessage(event) {
        const list = loadMessages()
        const prefs = loadPreferences()
        const pref = prefs[event.category] || { receiveEnabled: true }
        // 若用户关闭了该类非紧急消息的接收，则拦截投递
        if (!pref.receiveEnabled && event.level !== 'urgent') {
          return { delivered: false, reason: 'muted' }
        }
        const now = Date.now()
        const windowMs = (event.collapseWindowSec != null ? event.collapseWindowSec : 600) * 1000
        if (event.collapseKey && windowMs > 0) {
          const existing = list.find(
            (m) =>
              m.collapseKey === event.collapseKey &&
              m.level === event.level &&
              now - (m.lastTriggerAt || 0) <= windowMs
          )
          if (existing) {
            existing.triggerCount = (existing.triggerCount || 1) + 1
            existing.lastTriggerAt = now
            existing.summary = event.summary || existing.summary
            existing.title = event.title || existing.title
            existing.unread = true
            existing.collapseLogs = Array.isArray(existing.collapseLogs) ? existing.collapseLogs : []
            existing.collapseLogs.push({
              time: now,
              detail: event.collapseDetail || event.summary,
            })
            saveMessages()
            enqueueToast(existing)
            emitChange()
            return { delivered: true, collapsed: true, message: existing }
          }
        }
        const created = {
          id: 'MSG' + now + Math.floor(Math.random() * 90 + 10),
          category: event.category || 'business',
          subType: event.subType || 'custom',
          level: event.level || 'normal',
          title: event.title,
          summary: event.summary,
          sender: event.sender || '系统服务',
          bizType: event.bizType || '',
          bizId: event.bizId || '',
          jumpRoute: event.jumpRoute || '',
          jumpLabel: event.jumpLabel || '查看详情',
          collapseKey: event.collapseKey || '',
          triggerCount: 1,
          firstTriggerAt: now,
          lastTriggerAt: now,
          unread: true,
          collapseLogs: event.collapseKey
            ? [{ time: now, detail: event.collapseDetail || event.summary }]
            : [],
        }
        list.unshift(created)
        saveMessages()
        enqueueToast(created)
        emitChange()
        return { delivered: true, collapsed: false, message: created }
      },
      resetDemoData() {
        messages = createSeedFloodMessages()
        toastQueue = []
        saveMessages()
        const urgent = messages.find((m) => m.unread && m.level === 'urgent')
        if (urgent) enqueueToast(urgent)
        emitChange()
      },
    }
  })()

  window.ArcoProMenuCollapse = {
    storageKey: MENU_COLLAPSE_STORAGE_KEY,
    getInitial() {
      if (ArcoProSettings.layoutPersist === false) return false
      try {
        return localStorage.getItem(MENU_COLLAPSE_STORAGE_KEY) === '1'
      } catch (e) {
        /* ignore */
      }
      return false
    },
    persist(collapsed) {
      if (ArcoProSettings.layoutPersist === false) return
      try {
        localStorage.setItem(MENU_COLLAPSE_STORAGE_KEY, collapsed ? '1' : '0')
      } catch (e) {
        /* ignore */
      }
    },
  }

  window.ArcoProLayout = {
    storageKey: LAYOUT_STORAGE_KEY,
    getInitialMode() {
      const fallback = ArcoProSettings.layoutMode === 'side' ? 'side' : 'top'
      if (ArcoProSettings.layoutPersist === false) return fallback
      try {
        const stored = localStorage.getItem(LAYOUT_STORAGE_KEY)
        if (stored === 'top' || stored === 'side') return stored
      } catch (e) {
        /* ignore */
      }
      return fallback
    },
    persist(mode) {
      if (ArcoProSettings.layoutPersist === false) return
      try {
        localStorage.setItem(LAYOUT_STORAGE_KEY, mode)
      } catch (e) {
        /* ignore */
      }
    },
    toggle(mode) {
      const next = mode === 'top' ? 'side' : 'top'
      this.persist(next)
      return next
    },
  }

  document.documentElement.style.setProperty(
    '--shell-logo-width',
    ArcoProSettings.menuWidth + 'px'
  )
  document.documentElement.style.setProperty(
    '--shell-menu-width',
    (ArcoProMenuCollapse.getInitial()
      ? ArcoProSettings.menuCollapsedWidth
      : ArcoProSettings.menuWidth) + 'px'
  )

  window.ProMenuTree = {
    name: 'ProMenuTree',
    props: {
      routes: { type: Array, required: true },
      level: { type: Number, default: 0 },
      collapsed: { type: Boolean, default: false },
    },
    methods: {
      iconFor(key) {
        return ArcoProRoutes.getIconComponent(key)
      },
      labelFor(name) {
        return ArcoProLocale.menu[name] || name
      },
    },
    template: `
      <template v-for="item in routes" :key="item.key">
        <a-menu-item
          v-if="Array.isArray(item.children) && item.children.length === 1 && !item.alwaysShowGroup"
          :key="item.children[0].key"
        >
          <template v-if="level === 0" #icon><component :is="iconFor(item.key)" class="pro-menu-item-icon" :size="collapsed ? 16 : 14" /></template>
          {{ labelFor(item.name) }}
        </a-menu-item>
        <a-sub-menu v-else-if="Array.isArray(item.children)" :key="item.key">
          <template v-if="level === 0" #icon><component :is="iconFor(item.key)" class="pro-menu-item-icon" :size="collapsed ? 16 : 14" /></template>
          <template #title>{{ labelFor(item.name) }}</template>
          <pro-menu-tree v-if="item.children.length" :routes="item.children" :level="level + 1" :collapsed="collapsed" />
        </a-sub-menu>
        <a-menu-item v-else :key="item.key">
          <template v-if="level === 0" #icon><component :is="iconFor(item.key)" class="pro-menu-item-icon" :size="collapsed ? 16 : 14" /></template>
          {{ labelFor(item.name) }}
        </a-menu-item>
      </template>
    `,
  }

  window.ProShellLogo = {
    name: 'ProShellLogo',
    props: {
      collapsed: { type: Boolean, default: false },
      clickable: { type: Boolean, default: false },
    },
    emits: ['logoClick'],
    template: `
      <div
        class="pro-logo"
        :class="{ 'is-collapsed': collapsed, 'is-clickable': clickable }"
        :role="clickable ? 'button' : null"
        :tabindex="clickable ? 0 : null"
        :title="clickable ? '打开系统与站点配置菜单' : ''"
        @click="clickable && $emit('logoClick')"
        @keydown.enter.prevent="clickable && $emit('logoClick')"
      >
        <span class="pro-logo-mark" aria-hidden="true">
          <svg class="pro-logo-mark-icon pro-logo-flood-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 4.5h16M6 4.5V16M18 4.5V16M9 8h6v8H9z" />
            <path d="M12 9.5v4m-2-2 2 2 2-2" />
            <path d="M3 19c1.8 0 1.8 1.2 3.6 1.2S8.4 19 10.2 19s1.8 1.2 3.6 1.2 1.8-1.2 3.6-1.2S19.2 19 21 19" />
          </svg>
        </span>
        <span v-if="!collapsed" class="pro-logo-text">xx市防洪调度决策支持系统</span>
      </div>
    `,
  }

  window.ProShellNavbarActions = {
    name: 'ProShellNavbarActions',
    props: {
      navbarLocale: { type: Object, required: true },
      themeColor: { type: String, required: true },
      themeColorId: { type: String, default: 'indigo' },
      themePresets: { type: Array, default: () => [] },
      userInfo: { type: Object, required: true },
      dark: { type: Boolean, default: false },
      layoutMode: { type: String, default: 'top' },
      isNarrow: { type: Boolean, default: false },
      showMenuToggle: { type: Boolean, default: false },
      mobileMenuOpen: { type: Boolean, default: false },
    },
    emits: ['toggleTheme', 'toggleLayout', 'changeThemeColor', 'userMenuClick', 'toggleMobileMenu'],
    data() {
      return {
        menuToggleTipVisible: false,
        pageSearchVisible: false,
        pageSearchQuery: '',
        pageSearchActiveIndex: 0,
        chartPaletteId: 'theme',
        chartPalettes: [],
        agentVisible: false,
        agentInput: '',
        agentMessages: [
          { role: 'agent', text: '我是防洪调度助手（原型）。可询问预报任务、调度方案与工程档案。' },
        ],
        messageTab: 'all',
        onlyUnreadInPopover: false,
        msgVersion: 0,
        activeToasts: [],
      }
    },
    computed: {
      layoutToggleLabel() {
        return this.layoutMode === 'top'
          ? this.navbarLocale.layoutSide
          : this.navbarLocale.layoutTop
      },
      themeToggleLabel() {
        return this.dark
          ? this.navbarLocale.themeToggleLight
          : this.navbarLocale.themeToggleDark
      },
      layoutToggleIcon() {
        return this.layoutMode === 'top' ? 'icon-layout-side' : 'icon-layout-top'
      },
      menuToggleLabel() {
        return this.mobileMenuOpen
          ? this.navbarLocale.closeMenu
          : this.navbarLocale.openMenu
      },
      messageCategories() {
        const store = window.ArcoProMessageStore
        void this.msgVersion
        return [
          { code: 'all', shortLabel: '全部', unread: store.getUnreadCount('all') },
          ...store.categories.map((c) => ({
            ...c,
            unread: store.getUnreadCount(c.code),
          })),
        ]
      },
      unreadTotal() {
        void this.msgVersion
        return window.ArcoProMessageStore ? window.ArcoProMessageStore.getUnreadCount('all') : 0
      },
      hasUrgentUnread() {
        void this.msgVersion
        return window.ArcoProMessageStore ? window.ArcoProMessageStore.hasUrgentUnread() : false
      },
      activeMessageList() {
        void this.msgVersion
        const store = window.ArcoProMessageStore
        if (!store) return []
        const list = store.getMessages().filter((m) => {
          if (this.messageTab !== 'all' && m.category !== this.messageTab) return false
          if (this.onlyUnreadInPopover && !m.unread) return false
          return true
        })
        return list.slice(0, 12)
      },
      systems() {
        return window.ArcoProSystems || []
      },
      currentSystemKey() {
        const file = (window.location.pathname.split('/').pop() || '').split('?')[0]
        if (file.indexOf('portal-') === 0) return 'portal'
        if (file.indexOf('kb-') === 0) return 'knowledge'
        if (typeof ArcoProRoutes.getSystemOfPageKey === 'function') {
          const hrefMap = window.ArcoProPageHref || {}
          const pageKey = Object.keys(hrefMap).find((key) => hrefMap[key] === file)
          if (pageKey) return ArcoProRoutes.getSystemOfPageKey(pageKey)
        }
        return 'business'
      },
      currentSystem() {
        return (
          this.systems.find((s) => s.key === this.currentSystemKey) ||
          this.systems[0] || { name: '', short: '', icon: 'icon-apps' }
        )
      },
      pageSearchShortcutLabel() {
        const ua = navigator.userAgent || ''
        const platform = navigator.platform || ''
        const isMac = /Mac|iPhone|iPad|iPod/.test(platform) || /Mac OS X/.test(ua)
        return isMac ? '⌘+K' : 'Ctrl+K'
      },
      pageSearchItems() {
        const menuLocale = (window.ArcoProLocale && window.ArcoProLocale.menu) || {}
        const hrefMap = window.ArcoProPageHref || {}
        const getIcon =
          window.ArcoProRoutes && typeof window.ArcoProRoutes.getIconComponent === 'function'
            ? window.ArcoProRoutes.getIconComponent
            : () => 'icon-file'
        const flatten = (routes, parents) => {
          const list = []
          ;(routes || []).forEach((route) => {
            const label = menuLocale[route.name] || route.name
            if (Array.isArray(route.children) && route.children.length) {
              list.push(...flatten(route.children, parents.concat(label)))
              return
            }
            const href = route.href || hrefMap[route.key]
            if (!href) return
            list.push({
              key: route.key,
              href,
              title: label,
              group: parents.join(' / '),
              icon: getIcon(route.key),
            })
          })
          return list
        }
        return flatten(
          (window.ArcoProRoutes || []).filter(
            (route) => (route.system || 'business') === this.currentSystemKey
          ),
          []
        )
      },
      filteredPageSearchItems() {
        const q = String(this.pageSearchQuery || '')
          .trim()
          .toLowerCase()
        if (!q) return this.pageSearchItems
        return this.pageSearchItems.filter((item) => {
          const hay = [item.title, item.group, item.key].join(' ').toLowerCase()
          return hay.includes(q)
        })
      },
    },
    watch: {
      mobileMenuOpen(open) {
        if (open) this.menuToggleTipVisible = false
      },
      pageSearchQuery() {
        this.pageSearchActiveIndex = 0
      },
      pageSearchVisible(visible) {
        if (!visible) {
          this.pageSearchQuery = ''
          this.pageSearchActiveIndex = 0
          this.unlockPageScroll()
          return
        }
        this.lockPageScroll()
        this.$nextTick(() => {
          window.setTimeout(() => {
            const input = this.$refs.pageSearchInput
            if (input && typeof input.focus === 'function') {
              input.focus()
              return
            }
            const el = document.querySelector('.pro-page-search-dialog .arco-input')
            if (el) el.focus()
          }, 40)
        })
      },
      filteredPageSearchItems(list) {
        if (this.pageSearchActiveIndex >= list.length) {
          this.pageSearchActiveIndex = Math.max(0, list.length - 1)
        }
      },
    },
    mounted() {
      this.syncChartPalettes()
      this._onChartPalette = () => this.syncChartPalettes()
      window.addEventListener('arco-pro-chart-palette-change', this._onChartPalette)
      window.addEventListener('arco-pro-theme-change', this._onChartPalette)
      this.syncMessagesFromStore()
      this._onMessagesChange = () => this.syncMessagesFromStore()
      window.addEventListener('arco-pro-messages-change', this._onMessagesChange)
      this._onGlobalPageSearchKeydown = (event) => {
        if (!(event.metaKey || event.ctrlKey)) return
        if (String(event.key || '').toLowerCase() !== 'k') return
        event.preventDefault()
        if (this.pageSearchVisible) this.closePageSearch()
        else this.openPageSearch()
      }
      window.addEventListener('keydown', this._onGlobalPageSearchKeydown)
    },
    beforeUnmount() {
      if (this._onChartPalette) {
        window.removeEventListener('arco-pro-chart-palette-change', this._onChartPalette)
        window.removeEventListener('arco-pro-theme-change', this._onChartPalette)
        this._onChartPalette = null
      }
      if (this._onMessagesChange) {
        window.removeEventListener('arco-pro-messages-change', this._onMessagesChange)
        this._onMessagesChange = null
      }
      if (this._onGlobalPageSearchKeydown) {
        window.removeEventListener('keydown', this._onGlobalPageSearchKeydown)
        this._onGlobalPageSearchKeydown = null
      }
      this.unlockPageScroll()
    },
    methods: {
      onMenuToggleTipChange(visible) {
        this.menuToggleTipVisible = this.mobileMenuOpen ? false : visible
      },
      onToggleMobileMenu(event) {
        this.menuToggleTipVisible = false
        const el = event && (event.currentTarget || event.target)
        if (el && typeof el.blur === 'function') el.blur()
        this.$emit('toggleMobileMenu')
      },
      syncChartPalettes() {
        const api = window.ArcoProChartPalette
        if (!api) {
          this.chartPalettes = []
          return
        }
        this.chartPaletteId = api.getCurrentId()
        this.chartPalettes = api.schemes.map((scheme) => {
          const display = api.schemeForDisplay(scheme)
          return {
            id: scheme.id,
            title: String(scheme.title || '').replace(/^方案 [A-Z] · /, ''),
            colors: (display.colors || []).slice(0, 5).map((c) => c.hex),
          }
        })
      },
      changeChartPalette(id) {
        const api = window.ArcoProChartPalette
        if (!api) return
        const result = api.set(id)
        this.syncChartPalettes()
        const title = (result && result.scheme && result.scheme.title) || id
        if (window.ArcoVue && ArcoVue.Message) {
          ArcoVue.Message.info(this.navbarLocale.chartPaletteSwitched + '：' + title)
        }
      },
      switchLayoutMode() {
        this.$emit('toggleLayout')
      },
      syncMessagesFromStore() {
        this.msgVersion += 1
        if (window.ArcoProMessageStore) {
          this.activeToasts = window.ArcoProMessageStore.getActiveToasts()
        }
      },
      msgCategoryMeta(code) {
        return window.ArcoProMessageStore.getCategoryMeta(code)
      },
      msgLevelMeta(level) {
        return window.ArcoProMessageStore.getLevelMeta(level)
      },
      formatMsgTime(ts) {
        return window.ArcoProMessageStore.formatDateTime(ts)
      },
      toggleItemRead(item) {
        if (!item) return
        if (item.unread) window.ArcoProMessageStore.markRead([item.id])
        else window.ArcoProMessageStore.markUnread([item.id])
      },
      handleJumpMessage(item) {
        if (!item) return
        window.ArcoProMessageStore.markRead([item.id])
        if (item.jumpRoute) {
          if (window.ArcoProPageProgress) ArcoProPageProgress.navigate(item.jumpRoute)
          else window.location.href = item.jumpRoute
        }
      },
      dismissToast(id) {
        window.ArcoProMessageStore.dismissToast(id)
      },
      clearUnread() {
        const count = window.ArcoProMessageStore.markAllRead(this.messageTab)
        if (window.ArcoVue && ArcoVue.Message) {
          ArcoVue.Message.success(count ? `已将 ${count} 条消息标为已读` : '当前暂无未读消息')
        }
      },
      openMessageSettings() {
        const target = 'message-list.html?tab=settings'
        if (window.ArcoProPageProgress) ArcoProPageProgress.navigate(target)
        else window.location.href = target
      },
      viewMoreMessages() {
        const target = this.messageTab && this.messageTab !== 'all'
          ? 'message-list.html?category=' + encodeURIComponent(this.messageTab)
          : 'message-list.html'
        if (window.ArcoProPageProgress) ArcoProPageProgress.navigate(target)
        else window.location.href = target
      },
      switchSystem(key) {
        if (!key || key === this.currentSystemKey) return
        const target = this.systems.find((s) => s.key === key)
        if (target && target.href) window.location.href = target.href
      },
      openGuidePage() {
        window.location.href = 'portal-guide.html'
      },
      openWorkplace() {
        window.location.href = 'dashboard.html'
      },
      openAgentPanel() {
        this.agentVisible = true
      },
      sendAgentMessage() {
        const text = String(this.agentInput || '').trim()
        if (!text) return
        this.agentMessages.push({ role: 'user', text })
        this.agentInput = ''
        setTimeout(() => {
          this.agentMessages.push({
            role: 'agent',
            text: '原型演示：智能体尚未接入调度数据与模型，暂不能回答该问题。',
          })
        }, 300)
      },
      lockPageScroll() {
        if (this._pageScrollLocked) return
        const api = window.ArcoProScrollbar
        const sbw = api && typeof api.measure === 'function'
          ? api.measure()
          : Math.max(0, window.innerWidth - document.documentElement.clientWidth)
        this._pageScrollPrev = {
          overflow: document.body.style.overflow,
          paddingRight: document.body.style.paddingRight,
        }
        document.body.style.overflow = 'hidden'
        if (sbw > 0) {
          document.body.style.paddingRight = `${sbw}px`
          document.documentElement.style.setProperty('--pro-scrollbar-compensation', `${sbw}px`)
        }
        document.documentElement.classList.add('is-page-search-open')
        document.documentElement.classList.add('is-scroll-locked')
        this._pageScrollLocked = true
      },
      unlockPageScroll() {
        if (!this._pageScrollLocked) return
        const prev = this._pageScrollPrev || {}
        document.body.style.overflow = prev.overflow || ''
        document.body.style.paddingRight = prev.paddingRight || ''
        document.documentElement.classList.remove('is-page-search-open')
        document.documentElement.classList.remove('is-scroll-locked')
        document.documentElement.style.removeProperty('--pro-scrollbar-compensation')
        this._pageScrollLocked = false
        this._pageScrollPrev = null
      },
      openPageSearch() {
        this.pageSearchVisible = true
        this.pageSearchQuery = ''
        this.pageSearchActiveIndex = 0
        this.lockPageScroll()
      },
      closePageSearch() {
        this.pageSearchVisible = false
        this.unlockPageScroll()
      },
      goToPage(item) {
        if (!item || !item.href) return
        this.closePageSearch()
        const current = window.location.pathname.split('/').pop() || 'dashboard.html'
        if (item.href !== current) {
          if (window.ArcoProPageProgress) ArcoProPageProgress.navigate(item.href)
          else window.location.href = item.href
        }
      },
      movePageSearchActive(delta) {
        const total = this.filteredPageSearchItems.length
        if (!total) return
        this.pageSearchActiveIndex = (this.pageSearchActiveIndex + delta + total) % total
        this.$nextTick(() => {
          const el = this.$refs.pageSearchActiveItem
          const node = Array.isArray(el) ? el[0] : el
          if (node && typeof node.scrollIntoView === 'function') {
            node.scrollIntoView({ block: 'nearest' })
          }
        })
      },
      onPageSearchKeydown(event) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          this.movePageSearchActive(1)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          this.movePageSearchActive(-1)
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          const item = this.filteredPageSearchItems[this.pageSearchActiveIndex]
          if (item) this.goToPage(item)
          return
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          this.closePageSearch()
        }
      },
    },
    template: `
      <ul class="pro-navbar-right">
        <li v-if="showMenuToggle" class="pro-navbar-item">
          <a-tooltip
            :content="menuToggleLabel"
            position="bottom"
            :popup-visible="menuToggleTipVisible"
            :disabled="mobileMenuOpen"
            @popup-visible-change="onMenuToggleTipChange"
          >
            <a-button
              type="text"
              class="pro-nav-icon-btn"
              :aria-label="menuToggleLabel"
              @click="onToggleMobileMenu"
            >
              <template #icon><icon-menu class="pro-nav-icon" /></template>
            </a-button>
          </a-tooltip>
        </li>
        <li class="pro-navbar-item">
          <a-button
            type="text"
            class="pro-nav-icon-btn"
            :aria-label="navbarLocale.searchPh"
            :title="navbarLocale.searchPh + ' ' + pageSearchShortcutLabel"
            @click="openPageSearch"
          >
            <template #icon><icon-search class="pro-nav-icon" /></template>
          </a-button>
          <Teleport to="body">
            <div
              v-if="pageSearchVisible"
              class="pro-page-search-overlay"
              @mousedown.self="closePageSearch"
            >
              <div
                class="pro-page-search-dialog"
                role="dialog"
                aria-modal="true"
                @keydown="onPageSearchKeydown"
              >
                <div class="pro-page-search-panel">
                  <a-input
                    ref="pageSearchInput"
                    v-model="pageSearchQuery"
                    class="pro-page-search-input"
                    :placeholder="navbarLocale.pageSearchPh || navbarLocale.searchPh"
                    allow-clear
                    @keydown="onPageSearchKeydown"
                  >
                    <template #prefix><icon-search class="pro-nav-icon" /></template>
                  </a-input>
                  <div class="pro-page-search-list" role="listbox">
                    <button
                      v-for="(item, index) in filteredPageSearchItems"
                      :key="item.key"
                      :ref="index === pageSearchActiveIndex ? 'pageSearchActiveItem' : undefined"
                      type="button"
                      class="pro-page-search-item"
                      :class="{ 'is-active': index === pageSearchActiveIndex }"
                      role="option"
                      :aria-selected="index === pageSearchActiveIndex"
                      @mouseenter="pageSearchActiveIndex = index"
                      @click="goToPage(item)"
                    >
                      <component :is="item.icon" class="pro-page-search-item-icon" />
                      <span class="pro-page-search-item-meta">
                        <span class="pro-page-search-item-title">{{ item.title }}</span>
                        <span v-if="item.group" class="pro-page-search-item-group">{{ item.group }}</span>
                      </span>
                      <span class="pro-page-search-item-enter" aria-hidden="true">
                        <icon-enter />
                      </span>
                    </button>
                    <div v-if="!filteredPageSearchItems.length" class="pro-page-search-empty">
                      {{ navbarLocale.pageSearchEmpty }}
                    </div>
                  </div>
                  <div class="pro-page-search-footer">
                    <span class="pro-page-search-hint">
                      <span class="pro-page-search-hint-keys">
                        <kbd class="pro-page-search-hint-key"><icon-enter /></kbd>
                      </span>
                      <span class="pro-page-search-hint-label">{{ navbarLocale.pageSearchHintSelect }}</span>
                    </span>
                    <span class="pro-page-search-hint">
                      <span class="pro-page-search-hint-keys">
                        <kbd class="pro-page-search-hint-key"><icon-caret-up /></kbd>
                        <kbd class="pro-page-search-hint-key"><icon-caret-down /></kbd>
                      </span>
                      <span class="pro-page-search-hint-label">{{ navbarLocale.pageSearchHintNavigate }}</span>
                    </span>
                    <span class="pro-page-search-hint">
                      <span class="pro-page-search-hint-keys">
                        <kbd class="pro-page-search-hint-key pro-page-search-hint-key--text">ESC</kbd>
                      </span>
                      <span class="pro-page-search-hint-label">{{ navbarLocale.pageSearchHintClose }}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </Teleport>
        </li>
        <li class="pro-navbar-item">
          <a-tooltip content="工作台" position="bottom">
            <a-button type="text" class="pro-nav-icon-btn" aria-label="工作台" @click="openWorkplace">
              <template #icon><i class="pro-fa-icon fa-light fa-table-columns" aria-hidden="true"></i></template>
            </a-button>
          </a-tooltip>
        </li>
        <li class="pro-navbar-item">
          <a-tooltip content="应用引导页" position="bottom">
            <a-button type="text" class="pro-nav-icon-btn" aria-label="应用引导页" @click="openGuidePage">
              <template #icon><i class="pro-fa-icon fa-light fa-compass" aria-hidden="true"></i></template>
            </a-button>
          </a-tooltip>
        </li>
        <li class="pro-navbar-item">
          <a-tooltip content="智能体对话" position="bottom">
            <a-button type="text" class="pro-nav-icon-btn" aria-label="智能体对话" @click="openAgentPanel">
              <template #icon><i class="pro-fa-icon fa-light fa-robot" aria-hidden="true"></i></template>
            </a-button>
          </a-tooltip>
        </li>
        <li class="pro-navbar-item">
          <a-popover
            trigger="click"
            position="br"
            content-class="pro-message-popover"
            :content-style="{ padding: 0 }"
            :arrow-style="{ display: 'none' }"
          >
            <a-badge :count="unreadTotal" :offset="[2, 2]" :max-count="99" :class="{ 'is-urgent-pulse': hasUrgentUnread }">
              <a-button type="text" class="pro-nav-icon-btn" :aria-label="navbarLocale.message">
                <template #icon><icon-notification class="pro-nav-icon" /></template>
              </a-button>
            </a-badge>
            <template #content>
              <div class="pro-message-panel">
                <div class="pro-message-header">
                  <div class="pro-message-header-title">
                    <span>消息中心</span>
                    <a-tag v-if="unreadTotal" size="small" color="red">{{ unreadTotal }} 未读</a-tag>
                  </div>
                  <div class="pro-message-header-ops">
                    <label class="pro-message-unread-switch">
                      <a-switch v-model="onlyUnreadInPopover" size="small" />
                      <span>{{ navbarLocale.messageOnlyUnread || '仅看未读' }}</span>
                    </label>
                    <a-tooltip :content="navbarLocale.messageSettings || '接收设置'">
                      <a-button type="text" size="mini" class="pro-message-setting-btn" @click="openMessageSettings">
                        <template #icon><icon-settings /></template>
                      </a-button>
                    </a-tooltip>
                  </div>
                </div>
                <div class="pro-message-cat-tabs" role="tablist">
                  <button
                    v-for="cat in messageCategories"
                    :key="cat.code"
                    type="button"
                    class="pro-message-cat-tab"
                    :class="{ 'is-active': messageTab === cat.code }"
                    @click="messageTab = cat.code"
                  >
                    <span>{{ cat.shortLabel }}</span>
                    <span v-if="cat.unread" class="pro-message-cat-count">{{ cat.unread > 99 ? '99+' : cat.unread }}</span>
                  </button>
                </div>
                <div class="pro-message-list">
                  <div
                    v-for="item in activeMessageList"
                    :key="item.id"
                    class="pro-message-item"
                    :class="{ 'is-unread': item.unread }"
                  >
                    <a-avatar :size="34" class="pro-message-avatar" :class="'is-' + msgLevelMeta(item.level).tone">
                      <component :is="msgCategoryMeta(item.category).icon" />
                    </a-avatar>
                    <div class="pro-message-body">
                      <div class="pro-message-meta-row">
                        <a-tag size="small" :color="msgLevelMeta(item.level).color">{{ msgLevelMeta(item.level).label }}</a-tag>
                        <a-tag size="small" :color="msgCategoryMeta(item.category).tagColor">{{ msgCategoryMeta(item.category).shortLabel }}</a-tag>
                        <a-tag v-if="item.triggerCount > 1" size="small" color="gold">累计 {{ item.triggerCount }} 次</a-tag>
                      </div>
                      <div class="pro-message-title" :title="item.title">{{ item.title }}</div>
                      <div class="pro-message-content" :title="item.summary">{{ item.summary }}</div>
                      <div class="pro-message-bottom">
                        <span class="pro-message-time">{{ formatMsgTime(item.lastTriggerAt) }}</span>
                        <div class="pro-message-item-actions">
                          <a-button type="text" size="mini" @click.stop="toggleItemRead(item)">
                            {{ item.unread ? '标已读' : '标未读' }}
                          </a-button>
                          <a-button v-if="item.jumpRoute" type="text" size="mini" @click.stop="handleJumpMessage(item)">
                            {{ item.jumpLabel || '去处理' }}
                          </a-button>
                        </div>
                      </div>
                    </div>
                    <span v-if="item.unread" class="pro-message-dot" aria-hidden="true"></span>
                  </div>
                  <div v-if="!activeMessageList.length" class="pro-message-empty">
                    {{ navbarLocale.messageEmpty }}
                  </div>
                </div>
                <div class="pro-message-footer">
                  <a-link @click="clearUnread">{{ navbarLocale.messageClear }}</a-link>
                  <a-link @click="openMessageSettings">{{ navbarLocale.messageSettings || '接收设置' }}</a-link>
                  <a-link @click="viewMoreMessages">{{ navbarLocale.messageViewMore }} →</a-link>
                </div>
              </div>
            </template>
          </a-popover>
          <Teleport to="body">
            <div v-if="activeToasts.length" class="pro-alert-toast-stack" role="region" aria-label="强提醒告警">
              <div
                v-for="toast in activeToasts"
                :key="toast.id"
                class="pro-alert-toast"
                :class="'is-' + toast.level"
              >
                <div class="pro-alert-toast-head">
                  <div class="pro-alert-toast-tags">
                    <a-tag size="small" :color="msgLevelMeta(toast.level).color">{{ msgLevelMeta(toast.level).label }}</a-tag>
                    <a-tag size="small" :color="msgCategoryMeta(toast.category).tagColor">{{ msgCategoryMeta(toast.category).shortLabel }}</a-tag>
                    <a-tag v-if="toast.triggerCount > 1" size="small" color="gold">累计 {{ toast.triggerCount }} 次</a-tag>
                  </div>
                  <button type="button" class="pro-alert-toast-close" aria-label="关闭提醒" @click="dismissToast(toast.id)">
                    <icon-close />
                  </button>
                </div>
                <div class="pro-alert-toast-title">{{ toast.title }}</div>
                <div class="pro-alert-toast-summary">{{ toast.summary }}</div>
                <div class="pro-alert-toast-foot">
                  <span class="pro-alert-toast-time">{{ formatMsgTime(toast.lastTriggerAt) }}</span>
                  <div class="pro-alert-toast-ops">
                    <a-button size="mini" @click="dismissToast(toast.id)">稍后查看</a-button>
                    <a-button v-if="toast.jumpRoute" type="primary" size="mini" @click="handleJumpMessage(toast)">
                      {{ toast.jumpLabel || '立即处理' }}
                    </a-button>
                  </div>
                </div>
              </div>
            </div>
          </Teleport>
        </li>
        <li class="pro-navbar-item pro-navbar-item--user">
          <a-dropdown :trigger="['hover', 'click']" position="br" content-class="pro-user-dropdown">
            <span class="pro-navbar-user" :aria-label="userInfo.name">
              <a-avatar :size="32" class="pro-avatar-brand pro-avatar-default" :auto-fix-font-size="false">
                <icon-avatar />
              </a-avatar>
            </span>
            <template #content>
              <div class="pro-user-panel">
                <div class="pro-user-panel-header">
                  <a-avatar :size="36" class="pro-avatar-brand pro-avatar-default pro-user-panel-avatar" :auto-fix-font-size="false">
                    <icon-avatar />
                  </a-avatar>
                  <div class="pro-user-panel-meta">
                    <div class="pro-user-panel-name">{{ userInfo.name }}</div>
                    <div class="pro-user-panel-account">{{ userInfo.role || '系统管理员' }}</div>
                  </div>
                </div>
                <div class="pro-user-panel-menu">
                  <a-doption @click="$emit('userMenuClick', 'home')">
                    <icon-home class="pro-dropdown-icon" /> {{ navbarLocale.userHome }}
                  </a-doption>
                  <a-doption @click="$emit('userMenuClick', 'setting')">
                    <icon-settings class="pro-dropdown-icon" /> {{ navbarLocale.userSetting }}
                  </a-doption>
                  <a-doption @click="$emit('userMenuClick', 'password')">
                    <icon-lock class="pro-dropdown-icon" /> {{ navbarLocale.changePassword }}
                  </a-doption>
                  <a-doption @click="$emit('userMenuClick', 'deprecated')">
                    <icon-file class="pro-dropdown-icon" /> {{ navbarLocale.deprecatedPages || '废弃页面' }}
                  </a-doption>
                </div>
                <div class="pro-user-panel-footer">
                  <a-doption class="pro-user-panel-logout" @click="$emit('userMenuClick', 'logout')">
                    <icon-poweroff class="pro-dropdown-icon" /> {{ navbarLocale.logout }}
                  </a-doption>
                </div>
              </div>
            </template>
          </a-dropdown>
          <a-drawer
            v-model:visible="agentVisible"
            title="智能体对话"
            :width="400"
            unmount-on-close
            class="pro-agent-drawer"
          >
            <div class="pro-agent-panel">
              <div class="pro-agent-messages">
                <div
                  v-for="(msg, index) in agentMessages"
                  :key="index"
                  class="pro-agent-message"
                  :class="msg.role === 'user' ? 'is-user' : 'is-agent'"
                >
                  <span class="pro-agent-bubble">{{ msg.text }}</span>
                </div>
              </div>
              <div class="pro-agent-input">
                <a-input
                  v-model="agentInput"
                  placeholder="输入问题，例如：本周有哪些待确认的调度参数"
                  allow-clear
                  @press-enter="sendAgentMessage"
                />
                <a-button type="primary" :disabled="!agentInput.trim()" @click="sendAgentMessage">发送</a-button>
              </div>
              <div class="pro-agent-tip">原型演示：智能体能力尚未接入，回复为固定说明。</div>
            </div>
          </a-drawer>
        </li>
      </ul>
    `,
  }

  window.ProShellTopMenus = {
    name: 'ProShellTopMenus',
    props: {
      menus: { type: Array, default: () => [] },
      activeKey: { type: String, default: '' },
    },
    emits: ['select'],
    data() {
      return {
        visibleCount: null,
        itemWidths: [],
      }
    },
    computed: {
      visibleMenus() {
        if (!this.menus.length) return []
        const count = this.visibleCount === null
          ? this.menus.length
          : Math.max(0, Math.min(this.visibleCount, this.menus.length))
        return this.menus.slice(0, count)
      },
      overflowMenus() {
        if (!this.menus.length) return []
        const count = this.visibleCount === null
          ? this.menus.length
          : Math.max(0, Math.min(this.visibleCount, this.menus.length))
        return this.menus.slice(count)
      },
      overflowActive() {
        return this.overflowMenus.some((item) => item.key === this.activeKey)
      },
    },
    watch: {
      menus: {
        immediate: true,
        handler() {
          this.$nextTick(() => this.measure())
        },
      },
    },
    mounted() {
      this._onResize = () => this.measure()
      window.addEventListener('resize', this._onResize)
      this.$nextTick(() => {
        this.measure()
        if (typeof ResizeObserver !== 'undefined' && this.$refs.host) {
          this._ro = new ResizeObserver(() => this.measure())
          this._ro.observe(this.$refs.host)
        }
      })
    },
    beforeUnmount() {
      if (this._onResize) window.removeEventListener('resize', this._onResize)
      if (this._ro) this._ro.disconnect()
    },
    methods: {
      measure() {
        const host = this.$refs.host
        const measure = this.$refs.measure
        if (!host || !measure) return
        const nodes = measure.querySelectorAll('.pro-top-menu-item')
        const widths = Array.from(nodes).map((node) => Math.ceil(node.getBoundingClientRect().width))
        this.itemWidths = widths
        const moreWidth = 88
        const gap = 4
        const available = Math.floor(host.getBoundingClientRect().width)
        if (!widths.length || available <= 0) {
          this.visibleCount = available <= 0 ? 0 : this.menus.length
          return
        }
        let used = 0
        let count = widths.length
        for (let i = 0; i < widths.length; i += 1) {
          const next = used + widths[i] + (i > 0 ? gap : 0)
          const remain = widths.length - i - 1
          const needMore = remain > 0 ? moreWidth + gap : 0
          if (next + needMore > available) {
            count = i
            break
          }
          used = next
          count = i + 1
        }
        this.visibleCount = count
      },
      onSelect(key) {
        // 允许再次点击当前一级菜单，以便回到该模块 home
        if (!key) return
        this.$emit('select', key)
      },
    },
    template: `
      <nav v-if="menus.length" ref="host" class="pro-top-menus" aria-label="一级菜单">
        <div ref="measure" class="pro-top-menus-measure" aria-hidden="true">
          <button
            v-for="item in menus"
            :key="'m-' + item.key"
            type="button"
            class="pro-top-menu-item"
          >
            <component :is="item.icon" class="pro-top-menu-icon" />
            <span class="pro-top-menu-label">{{ item.name }}</span>
          </button>
        </div>
        <div class="pro-top-menus-row">
          <button
            v-for="item in visibleMenus"
            :key="item.key"
            type="button"
            class="pro-top-menu-item"
            :class="{ 'is-active': item.key === activeKey }"
            @click="onSelect(item.key)"
          >
            <component :is="item.icon" class="pro-top-menu-icon" />
            <span class="pro-top-menu-label">{{ item.name }}</span>
          </button>
          <a-dropdown v-if="overflowMenus.length" trigger="click" position="bl">
            <button
              type="button"
              class="pro-top-menu-item pro-top-menu-more"
              :class="{ 'is-active': overflowActive }"
            >
              <icon-ellipsis class="pro-top-menu-icon" />
              <span class="pro-top-menu-label">更多</span>
            </button>
            <template #content>
              <a-doption
                v-for="item in overflowMenus"
                :key="'o-' + item.key"
                :class="{ 'pro-top-menu-option-active': item.key === activeKey }"
                @click="onSelect(item.key)"
              >
                <component :is="item.icon" class="pro-dropdown-icon" />
                <span style="margin-left:6px">{{ item.name }}</span>
              </a-doption>
            </template>
          </a-dropdown>
        </div>
      </nav>
    `,
  }

  window.ProShellSider = {
    name: 'ProShellSider',
    components: {
      ProShellLogo: window.ProShellLogo,
      ProMenuTree: window.ProMenuTree,
    },
    props: {
      showMenu: { type: Boolean, default: true },
      showBrand: { type: Boolean, default: false },
      collapsed: { type: Boolean, default: false },
      menuWidth: { type: Number, required: true },
      selectedKeys: { type: Array, required: true },
      openKeys: { type: Array, required: true },
      menuRoutes: { type: Array, required: true },
      drawerMode: { type: Boolean, default: false },
      logoClickable: { type: Boolean, default: false },
    },
    emits: ['menuClick', 'collapse', 'closeDrawer', 'logoClick', 'update:selectedKeys', 'update:openKeys', 'update:collapsed'],
    computed: {
      menuCollapsedWidth() {
        return ArcoProSettings.menuCollapsedWidth
      },
    },
    methods: {
      onCollapsedChange(collapsed) {
        if (this.drawerMode) {
          this.$emit('closeDrawer')
          return
        }
        this.$emit('update:collapsed', collapsed)
      },
      onCollapse(collapsed) {
        if (this.drawerMode) return
        this.$emit('collapse', collapsed)
      },
    },
    template: `
      <aside
        v-if="showMenu"
        class="pro-sider"
        :class="{ 'is-collapsed': collapsed }"
        :style="{ '--sider-width': menuWidth + 'px' }"
      >
        <div v-if="showBrand" class="pro-sider-brand">
          <pro-shell-logo :collapsed="collapsed" :clickable="logoClickable" @logo-click="$emit('logoClick')" />
        </div>
        <div class="pro-sider-inner">
          <div class="pro-sider-layer pro-sider-layer--primary">
            <div class="pro-menu-wrapper">
              <a-menu
                class="pro-sider-menu"
                :selected-keys="selectedKeys"
                :open-keys="openKeys"
                :collapsed="collapsed"
                :collapsed-width="menuCollapsedWidth"
                :level-indent="34"
                :show-collapse-button="!drawerMode"
                :popup-max-height="400"
                :trigger-props="{ position: 'rt', getPopupContainer: () => document.body }"
                @update:selected-keys="$emit('update:selectedKeys', $event)"
                @update:open-keys="$emit('update:openKeys', $event)"
                @update:collapsed="onCollapsedChange"
                @menu-item-click="$emit('menuClick', $event)"
                @collapse="onCollapse"
              >
                <template #expand-icon-down>
                  <icon-down class="pro-menu-arrow-icon" :size="10" />
                </template>
                <template #collapse-icon="{ collapsed: menuCollapsed }">
                  <icon-menu-unfold v-if="menuCollapsed" class="pro-menu-collapse-icon" :size="14" />
                  <icon-menu-fold v-else class="pro-menu-collapse-icon" :size="14" />
                </template>
                <pro-menu-tree :routes="menuRoutes" :collapsed="collapsed" />
              </a-menu>
            </div>
          </div>
        </div>
      </aside>
    `,
  }

  window.ProShellBreadcrumb = {
    name: 'ProShellBreadcrumb',
    props: {
      items: { type: Array, default: () => [] },
      icon: { type: String, default: '' },
      maxCount: { type: Number, default: 0 },
    },
    template: `
      <div v-if="items && items.length" class="pro-breadcrumb">
        <component
          v-if="icon"
          :is="icon"
          class="pro-breadcrumb-icon"
          :size="12"
        />
        <a-breadcrumb :max-count="maxCount">
          <a-breadcrumb-item v-for="(item, i) in items" :key="i">{{ item }}</a-breadcrumb-item>
        </a-breadcrumb>
      </div>
    `,
  }

  window.ProShellMainContent = {
    name: 'ProShellMainContent',
    components: {
      ProShellBreadcrumb: window.ProShellBreadcrumb,
    },
    props: {
      breadcrumbItems: { type: Array, default: () => [] },
      breadcrumbIcon: { type: String, default: '' },
      pageComponent: { default: null },
      showFooter: { type: Boolean, default: true },
      showBreadcrumb: { type: Boolean, default: true },
    },
    template: `
      <div class="pro-content-wrapper">
        <pro-shell-breadcrumb
          v-if="showBreadcrumb"
          :items="breadcrumbItems"
          :icon="breadcrumbIcon"
        />
        <component :is="pageComponent" v-if="pageComponent" />
        <footer v-if="showFooter" class="pro-footer">© 浙江中泓智水科技有限公司</footer>
      </div>
    `,
  }

  window.ProShellSystemSwitch = {
    name: 'ProShellSystemSwitch',
    props: {
      navbarLocale: { type: Object, required: true },
    },
    computed: {
      systems() {
        return window.ArcoProSystems || []
      },
      currentSystemKey() {
        const file = (window.location.pathname.split('/').pop() || '').split('?')[0]
        if (file.indexOf('portal-') === 0) return 'portal'
        if (file.indexOf('kb-') === 0) return 'knowledge'
        if (typeof ArcoProRoutes.getSystemOfPageKey === 'function') {
          const hrefMap = window.ArcoProPageHref || {}
          const pageKey = Object.keys(hrefMap).find((key) => hrefMap[key] === file)
          if (pageKey) return ArcoProRoutes.getSystemOfPageKey(pageKey)
        }
        return 'business'
      },
      currentSystem() {
        return (
          this.systems.find((s) => s.key === this.currentSystemKey) ||
          this.systems[0] || { name: '', short: '', icon: 'icon-apps' }
        )
      },
    },
    methods: {
      switchSystem(key) {
        if (!key || key === this.currentSystemKey) return
        const target = this.systems.find((s) => s.key === key)
        if (target && target.href) window.location.href = target.href
      },
    },
    template: `
      <span class="pro-shell-system-inline">
        <a-dropdown trigger="click" position="bl">
          <a-button type="text" class="pro-system-switch" :aria-label="navbarLocale.switchSystem">
            <template #icon><component :is="currentSystem.icon" class="pro-nav-icon" /></template>
            <span class="pro-system-switch-label">{{ currentSystem.short || currentSystem.name }}</span>
            <icon-caret-down class="pro-system-switch-caret" />
          </a-button>
          <template #content>
            <a-doption
              v-for="s in systems"
              :key="s.key"
              :disabled="s.key === currentSystemKey"
              @click="switchSystem(s.key)"
            >
              <component :is="s.icon" class="pro-dropdown-icon" />
              <span style="margin:0 8px 0 4px">{{ s.name }}</span>
              <a-tag v-if="s.key === currentSystemKey" size="small" color="arcoblue">{{ navbarLocale.systemCurrent }}</a-tag>
            </a-doption>
          </template>
        </a-dropdown>
      </span>
    `,
  }

  window.ProShellTemplate = `
    <div
      class="pro-layout-root"
      :class="{ 'is-narrow': isNarrow, 'is-mobile-menu-open': mobileMenuOpen }"
    >
      <div
        v-if="isNarrow && mobileMenuOpen"
        class="pro-mobile-mask"
        @click="mobileMenuOpen = false"
      ></div>
      <div
        class="pro-layout"
        :class="isNarrow || layoutMode === 'top' ? 'pro-layout--top' : 'pro-layout--side'"
      >
        <header v-if="showNavbar && (layoutMode === 'top' || isNarrow)" class="pro-navbar pro-navbar--global">
          <div class="pro-navbar-left">
            <pro-shell-logo :collapsed="false" :clickable="!!topMenus.length" @logo-click="goTopMenuHome" />
            <pro-shell-system-switch :navbar-locale="navbarLocale" />
          </div>
          <pro-shell-top-menus
            v-if="topMenus.length"
            :menus="topMenus"
            :active-key="activeTopMenuKey"
            @select="handleTopMenuSelect"
          />
          <pro-shell-navbar-actions
            :navbar-locale="navbarLocale"
            :theme-color="themeColor"
            :theme-color-id="themeColorId"
            :theme-presets="themePresets"
            :user-info="userInfo"
            :dark="dark"
            :layout-mode="layoutMode"
            :is-narrow="isNarrow"
            :show-menu-toggle="isNarrow && showMenu"
            :mobile-menu-open="mobileMenuOpen"
            @toggleTheme="toggleTheme"
            @toggleLayout="toggleLayoutMode"
            @changeThemeColor="changeThemeColor"
            @userMenuClick="handleUserMenuClick"
            @toggleMobileMenu="toggleMobileMenu"
          />
        </header>
        <div class="pro-body">
          <pro-shell-sider
            :show-menu="showMenu"
            :show-brand="isNarrow || layoutMode === 'side'"
            :drawer-mode="isNarrow"
            :logo-clickable="!!topMenus.length"
            v-model:collapsed="collapsed"
            v-model:selected-keys="selectedKeys"
            v-model:open-keys="openKeys"
            :menu-width="menuWidth"
            :menu-routes="menuRoutes"
            @menu-click="handleMenuClick"
            @collapse="handleCollapse"
            @closeDrawer="mobileMenuOpen = false"
            @logo-click="goTopMenuHome"
          />
          <div
            :class="[
              isNarrow || layoutMode === 'top' ? 'pro-stage' : 'pro-main',
              {
                'pro-stage--full': (layoutMode === 'top' || isNarrow) && !showMenu,
                'pro-main--full': layoutMode === 'side' && !isNarrow && !showMenu,
              },
            ]"
          >
            <header
              v-if="showNavbar && layoutMode === 'side' && !isNarrow"
              class="pro-navbar pro-navbar--embedded"
              :class="{ 'is-scrolled': navbarScrolled }"
            >
              <pro-shell-logo v-if="isNarrow" :collapsed="false" />
              <pro-shell-system-switch :navbar-locale="navbarLocale" />
              <pro-shell-top-menus
                v-if="topMenus.length"
                :menus="topMenus"
                :active-key="activeTopMenuKey"
                @select="handleTopMenuSelect"
              />
              <pro-shell-breadcrumb
                v-if="breadcrumbInNavbar"
                class="pro-breadcrumb--navbar"
                :items="breadcrumbItems"
                :icon="breadcrumbIcon"
                :max-count="4"
              />
              <pro-shell-navbar-actions
                :navbar-locale="navbarLocale"
                :theme-color="themeColor"
                :theme-color-id="themeColorId"
                :theme-presets="themePresets"
                :user-info="userInfo"
                :dark="dark"
                :layout-mode="layoutMode"
                :is-narrow="isNarrow"
                :show-menu-toggle="isNarrow && showMenu"
                :mobile-menu-open="mobileMenuOpen"
                @toggleTheme="toggleTheme"
                @toggleLayout="toggleLayoutMode"
                @changeThemeColor="changeThemeColor"
                @userMenuClick="handleUserMenuClick"
                @toggleMobileMenu="toggleMobileMenu"
              />
            </header>
            <main class="pro-content">
              <pro-tab-bar
                v-if="showTabBar"
                :page-key="pageKey"
                :show-navbar="showNavbar"
              />
              <pro-shell-main-content
                :breadcrumb-items="breadcrumbItems"
                :breadcrumb-icon="breadcrumbIcon"
                :page-component="pageComponent"
                :show-footer="showFooter"
                :show-breadcrumb="!breadcrumbInNavbar"
              />
            </main>
          </div>
        </div>
      </div>
      <a-modal
        :visible="passwordModalVisible"
        :title="navbarLocale.changePassword"
        :width="480"
        :mask-closable="false"
        unmount-on-close
        modal-class="pro-password-modal"
        @ok="submitPasswordModal"
        @cancel="closePasswordModal"
      >
        <a-form :model="passwordForm" layout="vertical">
          <a-form-item :label="userSettingLocale.securityOldPassword" required>
            <a-input-password
              v-model="passwordForm.oldPassword"
              :placeholder="userSettingLocale.securityOldPasswordPlaceholder"
              allow-clear
            />
          </a-form-item>
          <a-form-item :label="userSettingLocale.securityNewPassword" required>
            <a-input-password
              v-model="passwordForm.newPassword"
              :placeholder="userSettingLocale.securityNewPasswordPlaceholder"
              allow-clear
            />
          </a-form-item>
          <a-form-item :label="userSettingLocale.securityConfirmPassword" required>
            <a-input-password
              v-model="passwordForm.confirmPassword"
              :placeholder="userSettingLocale.securityConfirmPasswordPlaceholder"
              allow-clear
            />
          </a-form-item>
        </a-form>
      </a-modal>
    </div>
  `
})()
