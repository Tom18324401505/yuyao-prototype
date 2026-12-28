﻿﻿﻿;(function () {
  // 未登录回登录页；带 galleryPreview=1 时放行以便静态预览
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
    work:
      '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 10h18M8 4v4M16 4v4"/>',
    roam:
      '<path d="M12 21s-7-5.4-7-10a7 7 0 1 1 14 0c0 4.6-7 10-7 10z"/><circle cx="12" cy="11" r="2.4"/>',
    gate:
      '<path d="M4 20V6.5L12 3l8 3.5V20"/><path d="M9 20v-7h6v7"/><path d="M9 10h6"/>',
  }

  const ARROW_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'

  const LOCK_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'

  // 与门户登记一致的类型分组（仅展示当前授权结果，空组不渲染）
  const GROUP_ORDER = [
    { key: 'business', name: '业务应用' },
    { key: 'support', name: '公共支撑' },
    { key: 'other', name: '其他入口' },
  ]

  // 展示元数据：图标、分组、短职责描述；是否可见严格由授权 + 已配置决定
  const APP_META = {
    'twin-screen': {
      name: '防洪调度大屏',
      desc: '态势总览与四预会商',
      icon: 'twin',
      group: 'business',
      order: 1,
    },
    business: {
      name: '防洪调度业务平台',
      desc: '洪水预报、调度方案与执行评估',
      icon: 'work',
      group: 'business',
      order: 2,
    },
    'north-drainage': {
      name: '北排水路专题大屏',
      desc: '北排通道与沿程工程专题',
      icon: 'waterway',
      group: 'business',
      order: 3,
    },
    knowledge: {
      name: '水利知识平台',
      desc: '知识检索、图谱与规则沉淀',
      icon: 'book',
      group: 'support',
      order: 4,
    },
    iot: {
      name: '物联感知平台',
      desc: '监测站点与实时水雨情接入',
      icon: 'device',
      group: 'support',
      order: 5,
    },
    data: {
      name: '数据整编平台',
      desc: '采集数据清洗、整编与目录',
      icon: 'storage',
      group: 'support',
      order: 6,
    },
    model: {
      name: '模型平台',
      desc: '水文水动力与调度模型服务',
      icon: 'model',
      group: 'support',
      order: 7,
    },
    roaming: {
      name: '工程漫游',
      desc: '重点工程三维场景漫游',
      icon: 'roam',
      group: 'other',
      order: 8,
    },
    gate: {
      name: '闸站管控系统',
      desc: '闸站泵站监视与远程管控',
      icon: 'gate',
      group: 'other',
      order: 9,
    },
  }

  // 全量布局验收用清单（仅通过 URL ?preview=... 触发，不写入真实授权）
  const PREVIEW_CATALOG = [
    { key: 'twin-screen', href: '../大屏/态势总览/index.html' },
    { key: 'business', href: './dashboard.html' },
    { key: 'north-drainage', href: './portal-home.html' },
    { key: 'knowledge', href: './kb-dashboard.html' },
    { key: 'iot', href: './portal-home.html' },
    { key: 'data', href: './portal-home.html' },
    { key: 'model', href: './portal-home.html' },
    { key: 'roaming', href: './portal-home.html' },
    { key: 'gate', href: './portal-home.html' },
  ]

  const TIMELINE_SLIDES = [
    {
      year: '2023',
      title: '预报预警联动',
      desc: '断面超警研判与调度方案推演贯通',
      src: './assets/images/guide-timeline-02.svg',
    },
    {
      year: '2024',
      title: '四预会商与统一门户',
      desc: '预报·预警·预演·预案一体，按权进入各子应用',
      src: './assets/images/guide-timeline-03.svg',
    },
    {
      year: '2025',
      title: '工程调度闭环',
      desc: '水库、闸泵与北排通道协同调度',
      src: './assets/images/guide-timeline-04.svg',
    },
  ]

  const COUNT_OPTIONS = ['2', '3', '5', 'all']

  const params = new URLSearchParams(window.location.search)
  const preview = params.get('preview')
  const stay = params.get('stay') === '1'

  const shellEl = document.getElementById('guideShell')
  const appsEl = document.getElementById('guideApps')
  const appsTitleEl = document.getElementById('guideAppsTitle')
  const appsCountEl = document.getElementById('guideAppsCount')
  const countSwitchEl = document.getElementById('guideCountSwitch')
  const timelineTrackEl = document.getElementById('guideTimelineTrack')
  const timelineDotsEl = document.getElementById('guideTimelineDots')
  const timelinePrevBtn = document.getElementById('guideTimelinePrev')
  const timelineNextBtn = document.getElementById('guideTimelineNext')
  const dismissWrapEl = document.getElementById('guideDismissWrap')
  const dismissEl = document.getElementById('guideDismiss')
  const skipBtn = document.getElementById('guideSkip')
  const toastEl = document.getElementById('guideToast')
  let toastTimer = null
  let authorizedApps = []
  let visibleApps = []
  let countLimit = 'all'
  let timelineIndex = 0
  let timelineTimer = null

  function showToast(message) {
    if (!toastEl) return
    toastEl.textContent = message
    toastEl.classList.add('is-visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible')
    }, 2400)
  }

  function iconSvg(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.twin) + '</svg>'
  }

  function enrichApp(raw) {
    const meta = APP_META[raw.key] || {}
    return {
      key: raw.key,
      name: meta.name || raw.name || raw.key,
      desc: meta.desc || '',
      href: raw.href || '',
      icon: meta.icon || 'twin',
      group: meta.group || 'other',
      order: meta.order || 99,
    }
  }

  function resolveAuthorizedApps() {
    if (AdminAuth.getAuthorizedApps) {
      return AdminAuth.getAuthorizedApps()
        .map(enrichApp)
        .sort(function (a, b) {
          return a.order - b.order
        })
    }
    return []
  }

  function applyPreview(apps) {
    if (!preview) return apps
    const fullSet = PREVIEW_CATALOG.map(enrichApp)
    if (preview === 'empty') return []
    if (preview === 'single') return fullSet.slice(0, 1)
    // 布局预览保留全量清单，由入口个数切换控制展示数量
    if (
      preview === 'sparse' ||
      preview === 'sparse3' ||
      preview === 'medium' ||
      preview === 'medium5' ||
      preview === 'full6' ||
      preview === 'full7' ||
      preview === 'full'
    ) {
      return fullSet
    }
    return apps
  }

  function densityMode(count) {
    if (count <= 3) return 'sparse'
    if (count <= 5) return 'medium'
    return 'dense'
  }

  function groupApps(apps) {
    return GROUP_ORDER
      .map(function (group) {
        return {
          key: group.key,
          name: group.name,
          apps: apps.filter(function (app) {
            return app.group === group.key
          }),
        }
      })
      .filter(function (group) {
        return group.apps.length > 0
      })
  }

  function cardMarkup(app, options) {
    const opts = options || {}
    const cls =
      'app-card' +
      (opts.hero ? ' app-card--hero' : '') +
      (opts.compact ? ' app-card--compact' : '') +
      (opts.core ? ' app-card--core' : '')
    const action = opts.hero
      ? '<span class="app-cta" aria-hidden="true">进入</span>'
      : '<span class="app-arrow" aria-hidden="true">' + ARROW_SVG + '</span>'

    return (
      '<div role="listitem">' +
        '<button type="button" class="' + cls + '" data-app="' + app.key + '">' +
          '<span class="app-icon" aria-hidden="true">' + iconSvg(app.icon) + '</span>' +
          '<span class="app-body">' +
            '<span class="app-name">' + app.name + '</span>' +
            '<span class="app-desc">' + app.desc + '</span>' +
          '</span>' +
          action +
        '</button>' +
      '</div>'
    )
  }

  function groupMarkup(group, mode, globalIndexStart) {
    let index = globalIndexStart
    return (
      '<section class="guide-app-group" aria-label="' + group.name + '">' +
        '<div class="guide-app-group-head">' +
          '<span class="guide-app-group-name">' + group.name + '</span>' +
          '<span class="guide-app-group-count">' + group.apps.length + '</span>' +
          '<span class="guide-app-group-line" aria-hidden="true"></span>' +
        '</div>' +
        '<div class="guide-app-group-list" role="list">' +
          group.apps.map(function (app) {
            const markup = cardMarkup(app, {
              hero: mode === 'sparse',
              compact: mode === 'dense',
              core: index === 0,
            })
            index += 1
            return markup
          }).join('') +
        '</div>' +
      '</section>'
    )
  }


  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function inferCountLimit(apps) {
    const n = apps.length
    if (preview === 'sparse') return '2'
    if (preview === 'sparse3') return '3'
    if (preview === 'medium' || preview === 'medium5') return '5'
    if (preview === 'full' || preview === 'full6' || preview === 'full7') return 'all'
    if (n <= 2) return '2'
    if (n === 3) return '3'
    if (n <= 5) return '5'
    return 'all'
  }

  function sliceByCount(apps, limit) {
    if (limit === 'all') return apps.slice()
    const n = parseInt(limit, 10)
    if (!n || n < 1) return apps.slice()
    return apps.slice(0, n)
  }

  function syncCountSwitch(sourceApps) {
    if (!countSwitchEl) return
    const show = Boolean(preview) || sourceApps.length >= 2
    countSwitchEl.hidden = !show
    if (!show) return

    Array.prototype.forEach.call(countSwitchEl.querySelectorAll('.guide-count-btn'), function (btn) {
      const key = btn.getAttribute('data-count')
      btn.classList.toggle('is-active', key === countLimit)
      if (key === 'all') {
        btn.disabled = false
        return
      }
      const n = parseInt(key, 10)
      btn.disabled = sourceApps.length < n
      if (btn.disabled && key === countLimit) {
        countLimit = inferCountLimit(sourceApps)
      }
    })

    Array.prototype.forEach.call(countSwitchEl.querySelectorAll('.guide-count-btn'), function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-count') === countLimit)
    })
  }

  function applyCountLimit() {
    syncCountSwitch(authorizedApps)
    visibleApps = sliceByCount(authorizedApps, countLimit)
    renderApps(visibleApps)
  }

  function goTimeline(index) {
    if (!TIMELINE_SLIDES.length || !timelineTrackEl) return
    const total = TIMELINE_SLIDES.length
    timelineIndex = ((index % total) + total) % total
    timelineTrackEl.style.transform = 'translateX(-' + timelineIndex * 100 + '%)'
    Array.prototype.forEach.call(timelineTrackEl.children, function (slide, i) {
      slide.setAttribute('aria-hidden', i === timelineIndex ? 'false' : 'true')
    })
    if (timelineDotsEl) {
      Array.prototype.forEach.call(timelineDotsEl.children, function (dot, i) {
        const on = i === timelineIndex
        dot.classList.toggle('is-active', on)
        if (on) dot.setAttribute('aria-current', 'true')
        else dot.removeAttribute('aria-current')
      })
    }
  }

  function restartTimelineAutoplay() {
    clearInterval(timelineTimer)
    timelineTimer = setInterval(function () {
      goTimeline(timelineIndex + 1)
    }, 5200)
  }

  function initTimeline() {
    if (!timelineTrackEl || !timelineDotsEl) return
    timelineTrackEl.innerHTML = TIMELINE_SLIDES.map(function (slide, index) {
      return (
        '<article class="guide-timeline-slide" data-index="' + index + '" aria-hidden="' + (index === 0 ? 'false' : 'true') + '">' +
          '<img src="' + slide.src + '" alt="" />' +
          '<div class="guide-timeline-caption">' +
            '<span class="guide-timeline-year">' + escapeHtml(slide.year) + '</span>' +
            '<h3 class="guide-timeline-title">' + escapeHtml(slide.title) + '</h3>' +
            '<p class="guide-timeline-desc">' + escapeHtml(slide.desc) + '</p>' +
          '</div>' +
        '</article>'
      )
    }).join('')

    timelineDotsEl.innerHTML = TIMELINE_SLIDES.map(function (slide, index) {
      return (
        '<button type="button" class="guide-timeline-dot' + (index === 0 ? ' is-active' : '') + '"' +
          ' data-index="' + index + '"' +
          ' aria-label="' + escapeHtml(slide.year + ' ' + slide.title) + '"' +
          ' aria-current="' + (index === 0 ? 'true' : 'false') + '"></button>'
      )
    }).join('')

    goTimeline(0)
    restartTimelineAutoplay()

    if (timelinePrevBtn) {
      timelinePrevBtn.addEventListener('click', function () {
        goTimeline(timelineIndex - 1)
        restartTimelineAutoplay()
      })
    }
    if (timelineNextBtn) {
      timelineNextBtn.addEventListener('click', function () {
        goTimeline(timelineIndex + 1)
        restartTimelineAutoplay()
      })
    }
    timelineDotsEl.addEventListener('click', function (event) {
      const dot = event.target.closest('.guide-timeline-dot')
      if (!dot) return
      goTimeline(parseInt(dot.getAttribute('data-index'), 10) || 0)
      restartTimelineAutoplay()
    })

    const timelineRoot = document.getElementById('guideTimeline')
    if (timelineRoot) {
      timelineRoot.addEventListener('mouseenter', function () {
        clearInterval(timelineTimer)
      })
      timelineRoot.addEventListener('mouseleave', restartTimelineAutoplay)
    }
  }

  function renderEmpty() {
    shellEl.classList.remove('is-sparse', 'is-dense')
    dismissWrapEl.hidden = true
    skipBtn.textContent = '返回登录'
    skipBtn.className = 'guide-btn guide-btn--primary'
    appsTitleEl.textContent = '已授权应用入口'
    appsCountEl.hidden = true
    if (countSwitchEl) countSwitchEl.hidden = true
    appsEl.className = 'guide-apps-body'
    appsEl.innerHTML =
      '<div class="guide-empty">' +
        '<div class="guide-empty-icon" aria-hidden="true">' + LOCK_SVG + '</div>' +
        '<h2 class="guide-empty-title">暂无可用应用</h2>' +
        '<p class="guide-empty-desc">当前账号未授权可访问的子应用，请联系管理员分配权限</p>' +
      '</div>'
  }

  function renderApps(apps) {
    if (!apps.length) {
      renderEmpty()
      return
    }

    const mode = densityMode(apps.length)
    const groups = groupApps(apps)

    shellEl.classList.remove('is-sparse', 'is-dense')
    if (mode === 'sparse') shellEl.classList.add('is-sparse')
    if (mode === 'dense') shellEl.classList.add('is-dense')

    dismissWrapEl.hidden = false
    skipBtn.textContent = '跳过引导'
    skipBtn.className = 'guide-btn guide-btn--ghost'
    appsTitleEl.textContent = '已授权应用入口'
    appsCountEl.hidden = false
    appsCountEl.textContent = apps.length + ' 个'

    appsEl.className = 'guide-apps-body' + (groups.length === 1 ? ' is-single-group' : '')
    let cursor = 0
    appsEl.innerHTML = groups.map(function (group) {
      const html = groupMarkup(group, mode, cursor)
      cursor += group.apps.length
      return html
    }).join('')
  }

  function syncDismissChoice() {
    if (dismissEl) {
      AdminAuth.setGuideDismissed(Boolean(dismissEl.checked))
    }
  }

  function openApp(app) {
    if (!app || !app.href) {
      showToast('该应用暂不可访问')
      return
    }
    syncDismissChoice()
    window.location.href = app.href
  }

  function skipGuide() {
    if (!visibleApps.length) {
      AdminAuth.logout()
      return
    }
    AdminAuth.setGuideDismissed(true)
    const target = (AdminAuth && typeof AdminAuth.getBusinessAppUrl === 'function')
      ? AdminAuth.getBusinessAppUrl()
      : (visibleApps[0].href || AdminAuth.getFirstAuthorizedApp())
    window.location.href = target
  }

  function closeGuide() {
    AdminAuth.logout()
  }

  // —— 启动 ——
  authorizedApps = applyPreview(resolveAuthorizedApps())
  countLimit = inferCountLimit(authorizedApps)
  visibleApps = sliceByCount(authorizedApps, countLimit)

  // 仅 1 个已授权应用时默认自动直达；带 ?preview=single&stay=1 时停留便于查看
  if (authorizedApps.length === 1 && !(preview === 'single' && stay)) {
    window.location.replace(authorizedApps[0].href || AdminAuth.getFirstAuthorizedApp())
    return
  }

  shellEl.hidden = false
  if (dismissEl) dismissEl.checked = !AdminAuth.isGuideEnabled()
  initTimeline()
  applyCountLimit()

  const user = AdminAuth.getUserInfo()
  document.getElementById('guideUser').textContent =
    (user.name || '当前用户') + ' · ' + (user.department || '调度运行科')

  function updateClock() {
    const now = new Date()
    const pad = function (n) { return String(n).padStart(2, '0') }
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()]
    document.getElementById('guideClock').textContent =
      pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds())
    document.getElementById('guideDate').textContent =
      now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate()) + ' ' + week
  }

  updateClock()
  setInterval(updateClock, 1000)

  appsEl.addEventListener('click', function (event) {
    const card = event.target.closest('[data-app]')
    if (!card) return
    const app = visibleApps.find(function (item) {
      return item.key === card.dataset.app
    })
    openApp(app)
  })


  if (countSwitchEl) {
    countSwitchEl.addEventListener('click', function (event) {
      const btn = event.target.closest('.guide-count-btn')
      if (!btn || btn.disabled) return
      const next = btn.getAttribute('data-count')
      if (!next || COUNT_OPTIONS.indexOf(next) < 0) return
      countLimit = next
      applyCountLimit()
    })
  }

  document.getElementById('guideClose').addEventListener('click', closeGuide)
  skipBtn.addEventListener('click', skipGuide)
})()
