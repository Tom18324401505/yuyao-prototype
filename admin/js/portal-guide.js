;(function () {
  // 未登录直接回登录页；已登录继续
  if (!AdminAuth.requireAuth()) return

  const ICONS = {
    twin:
      '<path d="M12 3l7 3.6v6.2L12 16.4 5 12.8V6.6z"/><path d="M5 12.8v3.4l7 3.6 7-3.6v-3.4"/><path d="M12 9.8l7-3.6M12 9.8L5 6.2"/>',
    storage:
      '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    device:
      '<circle cx="12" cy="12" r="2.6"/><path d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4"/>',
    waterway:
      '<path d="M3 9c2.4 0 2.4-2 4.8-2s2.4 2 4.8 2 2.4-2 4.8-2 2.4 2 4.8 2"/><path d="M3 14c2.4 0 2.4-2 4.8-2s2.4 2 4.8 2 2.4-2 4.8-2 2.4 2 4.8 2"/><path d="M3 19c2.4 0 2.4-2 4.8-2s2.4 2 4.8 2 2.4-2 4.8-2 2.4 2 4.8 2"/>',
    model:
      '<path d="M12 3l7.5 4.3v9.4L12 21l-7.5-4.3V7.3z"/><path d="M12 12l7.5-4.3M12 12v9M12 12L4.5 7.7"/>',
    book:
      '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/>',
  }

  const APPS = {
    left: [
      {
        key: 'twin-screen',
        name: '防洪调度大屏',
        desc: '余姚市联合防洪调度决策大屏 · 态势总览',
        href: '../大屏/态势总览/index.html',
        icon: 'twin',
        status: 'available',
      },
      {
        key: 'data-platform',
        name: '数据整编平台',
        desc: '长周期采集数据清洗、整编与资源目录',
        href: '',
        icon: 'storage',
        status: 'unconfigured',
      },
      {
        key: 'iot-platform',
        name: '物联感知平台',
        desc: '监测站点、感知设备与实时数据接入',
        href: '',
        icon: 'device',
        status: 'unconfigured',
      },
    ],
    right: [
      {
        key: 'north-channel',
        name: '北排高速水路',
        desc: '北排通道沿程工程与调度专题',
        href: '',
        icon: 'waterway',
        status: 'unconfigured',
      },
      {
        key: 'model-platform',
        name: '模型平台',
        desc: '水文、调度模型服务与版本管理',
        href: '',
        icon: 'model',
        status: 'unconfigured',
      },
      {
        key: 'knowledge-platform',
        name: '水利知识平台',
        desc: '知识检索问答、知识库管理、图谱与加工沉淀',
        href: './kb-dashboard.html',
        icon: 'book',
        status: 'available',
      },
    ],
  }

  // 顶部系统入口：已接入的直接跳转，预留入口给出说明
  const TAB_TARGETS = {
    engineering: './engineering-list.html?type=reservoir',
    workcenter: './dashboard.html',
    system: './portal-users.html',
    gate: './realtime-monitoring.html',
    other: '',
  }

  const toastEl = document.getElementById('guideToast')
  let toastTimer = null

  function showToast(message) {
    if (!toastEl) return
    toastEl.textContent = message
    toastEl.classList.add('is-visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2400)
  }

  function iconSvg(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.twin) + '</svg>'
  }

  function renderCard(app) {
    const muted = app.status !== 'available'
    return (
      '<button type="button" class="app-card' + (muted ? ' is-muted' : '') + '"'
      + ' data-app="' + app.key + '">'
      + '<span class="app-icon" aria-hidden="true">' + iconSvg(app.icon) + '</span>'
      + '<span class="app-body">'
      + '<span class="app-name">' + app.name + '</span>'
      + '<span class="app-desc">' + app.desc + '</span>'
      + '</span>'
      + '<span class="app-status">' + (muted ? '暂未配置' : '已授权') + '</span>'
      + '</button>'
    )
  }

  function renderColumn(id, apps) {
    const el = document.getElementById(id)
    if (!el) return
    el.innerHTML = apps.map(renderCard).join('')
  }

  renderColumn('guideColLeft', APPS.left)
  renderColumn('guideColRight', APPS.right)

  const allApps = APPS.left.concat(APPS.right)

  // 顶部用户与时钟
  const user = AdminAuth.getUserInfo()
  document.getElementById('guideUser').textContent =
    (user.name || '当前用户') + ' · ' + (user.department || '调度运行科')

  function updateClock() {
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()]
    document.getElementById('guideClock').textContent =
      pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds())
    document.getElementById('guideDate').textContent =
      now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate()) + ' ' + week
  }

  updateClock()
  setInterval(updateClock, 1000)

  function enterFirstApp() {
    window.location.href = AdminAuth.getFirstAuthorizedApp()
  }

  function skipGuide() {
    // 跳过引导：不再展示，直达首个有权限应用
    AdminAuth.setGuideDismissed(true)
    enterFirstApp()
  }

  function closeGuide() {
    // 关闭引导：退出当前登录并返回登录页
    AdminAuth.logout()
  }

  document.querySelector('.guide-stage').addEventListener('click', function (event) {
    const card = event.target.closest('.app-card')
    if (!card) return
    const app = allApps.find((item) => item.key === card.dataset.app)
    if (!app) return
    if (app.status === 'available' && app.href) {
      window.location.href = app.href
      return
    }
    showToast('该应用暂未配置，仅作入口示意')
  })

  document.querySelector('.guide-tabs').addEventListener('click', function (event) {
    const tab = event.target.closest('.guide-tab')
    if (!tab) return
    const key = tab.dataset.nav
    const target = TAB_TARGETS[key]
    if (!target) {
      showToast('其他系统为预留入口，暂未接入')
      return
    }
    window.location.href = target
  })

  document.getElementById('guideClose').addEventListener('click', closeGuide)
  document.getElementById('guideSkip').addEventListener('click', skipGuide)

  document.getElementById('guideEnter').addEventListener('click', function () {
    if (document.getElementById('guideDismiss').checked) {
      AdminAuth.setGuideDismissed(true)
    }
    enterFirstApp()
  })
})()


