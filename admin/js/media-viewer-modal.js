/* 统一视频与无人机查看弹窗（一图总览 & 视频监控配置共用）
 * - 三页签：视频监控（1/4/9/16分屏 + 分组树 + 视角方案 + 云台/回放/抓拍）/ 无人机 / 机场管理
 * - 画面内不叠加监测数据；无人机与机场参数统一在画面外展示
 */
;(function (global) {
  const VS = global.VideoStore

  function fmtSec(sec) {
    const s = Math.max(0, sec | 0)
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
  }

  function feedSvg(cam, isHighRes) {
    if (!cam || cam.onlineStatus !== 'online') {
      const msg = (cam && cam.selfCheckMsg) || '请检查前端链路或点击右上角重试'
      return `
        <svg class="mvm-feed-svg" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice">
          <rect width="400" height="225" fill="#141a24" />
          <g stroke="#242e3f" stroke-width="1">
            <line x1="0" y1="75" x2="400" y2="75" />
            <line x1="0" y1="150" x2="400" y2="150" />
            <line x1="133" y1="0" x2="133" y2="225" />
            <line x1="266" y1="0" x2="266" y2="225" />
          </g>
          <text x="200" y="106" text-anchor="middle" fill="#cbd5e1" font-size="14" font-weight="600">设备离线 · 暂无实时信号</text>
          <text x="200" y="128" text-anchor="middle" fill="#64748b" font-size="11.5">${msg}</text>
        </svg>
      `
    }
    const themes = {
      dam: ['#0b2239', '#163d66', '#38bdf8'],
      spillway: ['#0d243b', '#1d4ed8', '#60a5fa'],
      sluice: ['#0c2735', '#0f766e', '#2dd4bf'],
      river: ['#092230', '#115e59', '#34d399'],
      room: ['#1e293b', '#334155', '#94a3b8'],
      construction: ['#1c1917', '#57534e', '#fbbf24'],
    }
    const c = themes[cam.sceneType || 'dam'] || themes.dam
    const uid = 'mvm-' + cam.id + (isHighRes ? '-hi' : '')
    return `
      <svg class="mvm-feed-svg" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${c[0]}" />
            <stop offset="56%" stop-color="${c[1]}" />
            <stop offset="100%" stop-color="#09111f" />
          </linearGradient>
        </defs>
        <rect width="400" height="225" fill="url(#${uid})" />
        <path d="M0 135 Q100 112 200 130 T400 122 L400 225 L0 225 Z" fill="rgba(9,17,31,0.58)" />
        <path d="M0 154 Q80 144 160 154 T320 152 T400 148" fill="none" stroke="${c[2]}" stroke-width="2.2" opacity="0.6" />
        <path d="M0 174 Q90 164 180 174 T360 170 T400 168" fill="none" stroke="${c[2]}" stroke-width="1.4" opacity="0.38" />
        <rect x="24" y="106" width="118" height="28" rx="2" fill="rgba(226,232,240,0.16)" />
        <rect x="256" y="98" width="112" height="36" rx="2" fill="rgba(226,232,240,0.12)" />
        <g stroke="rgba(255,255,255,0.2)" stroke-width="1" fill="none">
          <path d="M14 28 L14 14 L28 14" />
          <path d="M372 14 L386 14 L386 28" />
          <path d="M14 197 L14 211 L28 211" />
          <path d="M372 211 L386 211 L386 197" />
        </g>
      </svg>
    `
  }

  function mediaStageSvg(kind, subject, offlineLabel) {
    if (!subject || subject.online === false) {
      return `
        <svg class="mvm-feed-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice">
          <rect width="800" height="450" fill="#141a24" />
          <g stroke="#242e3f" stroke-width="1">
            <line x1="0" y1="150" x2="800" y2="150" />
            <line x1="0" y1="300" x2="800" y2="300" />
            <line x1="266" y1="0" x2="266" y2="450" />
            <line x1="532" y1="0" x2="532" y2="450" />
          </g>
          <text x="400" y="218" text-anchor="middle" fill="#cbd5e1" font-size="22" font-weight="600">${offlineLabel || '暂无实时画面'}</text>
          <text x="400" y="250" text-anchor="middle" fill="#64748b" font-size="14">${subject ? (subject.name || '') + ' 当前离线或待命' : '请从左侧选择设备'}</text>
        </svg>
      `
    }
    const uid = 'mvm-st-' + kind + '-' + (subject.id || 'x')
    if (kind === 'cockpit') {
      return `
        <svg class="mvm-feed-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#102a43" />
              <stop offset="50%" stop-color="#1e4e6e" />
              <stop offset="50%" stop-color="#0f3c33" />
              <stop offset="100%" stop-color="#08241d" />
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#${uid})" />
          <line x1="0" y1="225" x2="800" y2="225" stroke="rgba(255,255,255,0.5)" stroke-width="1.2" />
          <g fill="none" stroke="rgba(125,211,252,0.75)" stroke-width="1.5">
            <circle cx="400" cy="225" r="64" />
            <path d="M400 165 V185 M400 265 V285 M340 225 H360 M440 225 H460" />
            <path d="M385 225 H415 M400 210 V240" />
          </g>
        </svg>
      `
    }
    if (kind === 'dock') {
      return `
        <svg class="mvm-feed-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice">
          <rect width="800" height="450" fill="#0f2537" />
          <rect x="64" y="250" width="672" height="150" fill="#16364d" rx="4" />
          <rect x="200" y="130" width="240" height="140" fill="#15506d" stroke="rgba(56,189,248,0.55)" stroke-width="1.5" />
          <rect x="470" y="176" width="140" height="94" fill="#113e38" stroke="rgba(52,211,153,0.55)" stroke-width="1.5" />
          <circle cx="540" cy="223" r="24" fill="none" stroke="#7dd3fc" stroke-width="2" />
          <path d="M540 207 V239 M524 223 H556" stroke="#7dd3fc" stroke-width="1.5" />
        </svg>
      `
    }
    const route = kind === 'route'
      ? `<polyline points="150,330 275,250 400,208 535,172 660,130" fill="none" stroke="#fbbf24" stroke-width="3" stroke-dasharray="10 7"/>
         <g fill="#fbbf24"><circle cx="150" cy="330" r="6"/><circle cx="275" cy="250" r="5"/><circle cx="400" cy="208" r="5"/><circle cx="535" cy="172" r="5"/><circle cx="660" cy="130" r="7"/></g>`
      : ''
    return `
      <svg class="mvm-feed-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0b2239" />
            <stop offset="55%" stop-color="#154463" />
            <stop offset="100%" stop-color="#081a28" />
          </linearGradient>
        </defs>
        <rect width="800" height="450" fill="url(#${uid})" />
        <path d="M0 220 L120 155 L235 205 L350 140 L485 210 L620 150 L800 185 V450 H0 Z" fill="rgba(12,52,68,0.7)" />
        <rect y="280" width="800" height="170" fill="rgba(14,116,144,0.35)" />
        <path d="M0 325 Q100 312 200 325 T400 325 T600 325 T800 325" fill="none" stroke="rgba(125,211,252,0.4)" stroke-width="1.6" />
        <path d="M0 365 Q100 352 200 365 T400 365 T600 365 T800 365" fill="none" stroke="rgba(125,211,252,0.28)" stroke-width="1.3" />
        <g transform="translate(400 208)" stroke="#7dd3fc" fill="none" stroke-width="2">
          <circle r="18" />
          <path d="M0 -28 V28 M-28 0 H28" />
        </g>
        ${route}
      </svg>
    `
  }

  global.MediaViewerModal = {
    name: 'MediaViewerModal',
    emits: ['locate', 'updated'],
    data() {
      const store = VS ? VS.load() : { groups: [], cameras: [], presets: [], drones: [], docks: [] }
      return {
        visible: false,
        maximized: false,
        activeTab: 'cam', // 'cam' | 'drone' | 'dock'
        store,
        // 监控墙状态
        activePresetKey: 'focus',
        layout: 4,
        selectedIds: [],
        pageIndex: 0,
        maximizedId: '',
        ptzOpenId: '',
        panelCollapsed: false,
        panelDim: 'group',
        panelKeyword: '',
        onlyOnline: false,
        onlyFocus: false,
        collapsedGroups: [],
        clockText: VS ? VS.nowText() : '',
        // 无人机 / 机场状态
        droneKeyword: '',
        droneFavOnly: false,
        activeDroneId: '',
        activeDockId: '',
        dockView: 'live', // 'live' | 'route' | 'cockpit'
        mediaPlaying: true,
        mediaMuted: false,
        mediaSeconds: 0,
        // 保存视角方案弹窗
        savePresetVisible: false,
        presetForm: { name: '', scope: 'personal' },
        // 历史回放弹窗
        replayVisible: false,
        replayCamera: null,
        replayDate: '2026-12-12',
        replayHour: 14,
        replaySpeed: '1x',
        replayPlaying: true,
      }
    },
    computed: {
      cameras() {
        const list = (this.store && this.store.cameras) || []
        return list.filter((c) => c && c.status !== 'disabled' && c.isFrontendVisible !== false)
      },
      presets() {
        return (this.store && this.store.presets) || []
      },
      drones() {
        return (this.store && this.store.drones) || []
      },
      docks() {
        return (this.store && this.store.docks) || []
      },
      onlineCamCount() {
        return this.cameras.filter((c) => c.onlineStatus === 'online').length
      },
      onlineDroneCount() {
        return this.drones.filter((d) => d.online).length
      },
      selectedCameras() {
        return this.selectedIds
          .map((id) => this.cameras.find((c) => c.id === id))
          .filter(Boolean)
      },
      effectiveLayout() {
        return this.maximizedId ? 1 : this.layout
      },
      totalPages() {
        if (this.maximizedId) return 1
        return Math.max(1, Math.ceil(this.selectedCameras.length / this.layout))
      },
      visibleSlots() {
        if (this.maximizedId) {
          const hit = this.cameras.find((c) => c.id === this.maximizedId)
          return hit ? [hit] : [null]
        }
        const safePage = Math.min(this.pageIndex, this.totalPages - 1)
        const start = safePage * this.layout
        const slice = this.selectedCameras.slice(start, start + this.layout)
        const slots = slice.slice()
        while (slots.length < this.layout) slots.push(null)
        return slots
      },
      activeViewTitle() {
        if (this.activePresetKey === 'focus') return '重点关注视角'
        if (this.activePresetKey === 'custom') return '自定义选中视角'
        const hit = this.presets.find((p) => p.id === this.activePresetKey)
        return hit ? hit.name : '自定义选中视角'
      },
      groupedPanelList() {
        const kw = String(this.panelKeyword || '').trim().toLowerCase()
        const eligible = this.cameras.filter((cam) => {
          if (this.onlyOnline && cam.onlineStatus !== 'online') return false
          if (this.onlyFocus && !cam.isFocus) return false
          if (kw) {
            const hay = [cam.videoName, cam.objectName, cam.townshipName, cam.riverZoneName].join(' ').toLowerCase()
            if (!hay.includes(kw)) return false
          }
          return true
        })
        if (this.panelDim === 'group') {
          const list = ((this.store && this.store.groups) || []).map((g) => {
            const items = eligible.filter((c) => Array.isArray(c.groupIds) && c.groupIds.includes(g.id))
            return { key: g.id, name: g.name, items }
          }).filter((g) => g.items.length > 0)
          const ungrouped = eligible.filter((c) => !Array.isArray(c.groupIds) || !c.groupIds.length)
          if (ungrouped.length) list.push({ key: 'ungrouped', name: '未分组点位', items: ungrouped })
          return list
        }
        const map = new Map()
        eligible.forEach((c) => {
          const town = c.townshipName || '未分配乡镇'
          if (!map.has(town)) map.set(town, { key: 'town-' + town, name: town, items: [] })
          map.get(town).items.push(c)
        })
        return Array.from(map.values())
      },
      filteredDrones() {
        const kw = String(this.droneKeyword || '').trim().toLowerCase()
        return this.drones.filter((d) => {
          if (this.droneFavOnly && !d.star) return false
          if (kw) {
            const hay = [d.name, d.group, d.route, d.task].join(' ').toLowerCase()
            if (!hay.includes(kw)) return false
          }
          return true
        })
      },
      activeDrone() {
        return this.drones.find((d) => d.id === this.activeDroneId) || this.filteredDrones[0] || this.drones[0] || null
      },
      activeDock() {
        return this.docks.find((d) => d.id === this.activeDockId) || this.docks[0] || null
      },
      droneTelemetryCells() {
        const d = this.activeDrone
        if (!d) return []
        const live = Boolean(d.online && d.flying)
        return [
          { label: '经度', value: d.longitude != null ? Number(d.longitude).toFixed(4) + '°' : '—' },
          { label: '纬度', value: d.latitude != null ? Number(d.latitude).toFixed(4) + '°' : '—' },
          { label: '飞行高度', value: live ? d.alt + ' m' : '—' },
          { label: '飞行速度', value: live ? d.speed + ' m/s' : '—' },
          { label: '航向角', value: live && d.heading != null ? d.heading + '°' : '—' },
          { label: '偏航角', value: live && d.yaw != null ? d.yaw + '°' : '—' },
          { label: '飞行时长', value: d.duration || '—' },
          { label: '飞行距离', value: live ? d.dist + ' km' : '—' },
          { label: '电池电量', value: (d.battery != null ? d.battery : 0) + '%' },
          { label: '巡检航线', value: d.route || '—' },
        ]
      },
      dockFields() {
        const dk = this.activeDock
        if (!dk) return []
        return [
          { label: '风向', value: dk.windDir || '—' },
          { label: '风速', value: dk.wind != null ? dk.wind + ' m/s' : '—' },
          { label: '降雨量', value: dk.rain != null ? dk.rain + ' mm' : '—' },
          { label: '充电状态', value: dk.charge || '—' },
          { label: '空调状态', value: dk.ac || '—' },
          { label: '机库环境', value: dk.env || '—' },
          { label: '机库经度', value: dk.longitude != null ? Number(dk.longitude).toFixed(4) + '°' : '—' },
          { label: '机库纬度', value: dk.latitude != null ? Number(dk.latitude).toFixed(4) + '°' : '—' },
          { label: '备降点环境', value: dk.altEnv || '—' },
          { label: '备降点经纬度', value: (dk.altLng || '—') + ' , ' + (dk.altLat || '—') },
          { label: '序列号', value: dk.sn || '—' },
        ]
      },
      dockStageKind() {
        if (this.dockView === 'route') return 'route'
        if (this.dockView === 'cockpit') return 'cockpit'
        return 'dock'
      },
      dockStageSubject() {
        const dk = this.activeDock
        if (!dk) return null
        if (this.dockView === 'live') {
          return { id: dk.id, name: dk.name, online: true }
        }
        const drone = this.drones.find((d) => d.id === dk.droneId)
        if (drone) return { id: drone.id, name: drone.name, online: drone.online }
        return { id: dk.id, name: dk.name, online: false }
      },
      mediaClockText() {
        return fmtSec(this.mediaSeconds)
      },
    },
    mounted() {
      this._timer = global.setInterval(() => {
        if (VS) this.clockText = VS.nowText()
        if (this.visible && this.mediaPlaying && this.activeTab !== 'cam') {
          this.mediaSeconds += 1
        }
      }, 1000)
    },
    beforeUnmount() {
      if (this._timer) global.clearInterval(this._timer)
    },
    methods: {
      feedSvg,
      mediaStageSvg,
      open(opts) {
        const cfg = opts || {}
        this.store = VS ? VS.load() : this.store
        this.ptzOpenId = ''
        this.maximizedId = ''
        this.mediaSeconds = 0
        this.mediaPlaying = true
        this.dockView = 'live'
        if (cfg.tab === 'drone' || cfg.droneId) {
          this.activeTab = 'drone'
          const hit = cfg.droneId && this.drones.find((d) => d.id === cfg.droneId)
          this.activeDroneId = hit ? hit.id : ((this.drones.find((d) => d.online) || this.drones[0] || {}).id || '')
        } else if (cfg.tab === 'dock' || cfg.dockId) {
          this.activeTab = 'dock'
          const hit = cfg.dockId && this.docks.find((d) => d.id === cfg.dockId)
          this.activeDockId = hit ? hit.id : ((this.docks[0] || {}).id || '')
        } else {
          this.activeTab = 'cam'
          if (cfg.cameraId && this.cameras.some((c) => c.id === cfg.cameraId)) {
            this.activePresetKey = 'custom'
            this.layout = cfg.layout || 1
            this.selectedIds = [cfg.cameraId]
          } else {
            this.activePresetKey = 'focus'
            this.layout = cfg.layout || 4
            const focusIds = this.cameras.filter((c) => c.isFocus).map((c) => c.id).slice(0, 16)
            this.selectedIds = focusIds.length ? focusIds : this.cameras.slice(0, 4).map((c) => c.id)
          }
          this.pageIndex = 0
        }
        this.visible = true
      },
      close() {
        this.visible = false
        this.maximized = false
        this.ptzOpenId = ''
      },
      switchTab(tab) {
        this.activeTab = tab
        if (tab === 'drone' && !this.activeDroneId && this.drones.length) {
          this.activeDroneId = (this.drones.find((d) => d.online) || this.drones[0]).id
        } else if (tab === 'dock' && !this.activeDockId && this.docks.length) {
          this.activeDockId = this.docks[0].id
        } else if (tab === 'cam' && !this.selectedIds.length && this.cameras.length) {
          this.applyFocusPreset()
        }
      },
      setLayout(n) {
        this.maximizedId = ''
        this.layout = n
        this.pageIndex = 0
      },
      applyFocusPreset() {
        this.maximizedId = ''
        this.activePresetKey = 'focus'
        const ids = this.cameras.filter((c) => c.isFocus).map((c) => c.id).slice(0, 16)
        this.selectedIds = ids
        this.pageIndex = 0
        if (!ids.length) ArcoVue.Message.info('当前暂无重点关注视频点位')
      },
      applyPreset(preset) {
        this.maximizedId = ''
        this.activePresetKey = preset.id
        this.layout = preset.layout || 4
        this.selectedIds = (preset.videoIds || []).filter((id) => this.cameras.some((c) => c.id === id)).slice(0, 16)
        this.pageIndex = 0
      },
      removePreset(preset) {
        this.store.presets = this.store.presets.filter((p) => p.id !== preset.id)
        if (VS) VS.save(this.store)
        if (this.activePresetKey === preset.id) this.activePresetKey = 'custom'
        ArcoVue.Message.success('已删除视角方案')
      },
      openSavePreset() {
        if (!this.selectedIds.length) {
          ArcoVue.Message.warning('请先勾选至少一路视频再保存视角方案')
          return
        }
        this.presetForm = { name: '', scope: 'personal' }
        this.savePresetVisible = true
      },
      confirmSavePreset() {
        const name = String(this.presetForm.name || '').trim()
        if (!name) {
          ArcoVue.Message.warning('请输入视角方案名称')
          return
        }
        const preset = {
          id: 'preset-' + Date.now(),
          name,
          scope: this.presetForm.scope,
          layout: this.layout,
          videoIds: this.selectedIds.slice(0, 16),
          creator: this.presetForm.scope === 'public' ? '防洪调度科' : '当前值班员',
        }
        this.store.presets.push(preset)
        if (VS) VS.save(this.store)
        this.activePresetKey = preset.id
        this.savePresetVisible = false
        ArcoVue.Message.success('已保存视角方案「' + name + '」')
      },
      toggleCamera(id) {
        this.activePresetKey = 'custom'
        const idx = this.selectedIds.indexOf(id)
        if (idx >= 0) {
          this.selectedIds.splice(idx, 1)
          if (this.maximizedId === id) this.maximizedId = ''
        } else {
          if (this.selectedIds.length >= 16) {
            ArcoVue.Message.warning('最多同时选择 16 路视频上墙')
            return
          }
          this.selectedIds.push(id)
          const cam = this.cameras.find((c) => c.id === id)
          if (cam) this.$emit('locate', 'video', cam)
        }
      },
      groupSelectedCount(group) {
        return group.items.filter((c) => this.selectedIds.includes(c.id)).length
      },
      isGroupAllSelected(group) {
        return group.items.length > 0 && group.items.every((c) => this.selectedIds.includes(c.id))
      },
      toggleGroupSelect(group) {
        this.activePresetKey = 'custom'
        if (this.isGroupAllSelected(group)) {
          const ids = new Set(group.items.map((c) => c.id))
          this.selectedIds = this.selectedIds.filter((id) => !ids.has(id))
        } else {
          for (const c of group.items) {
            if (!this.selectedIds.includes(c.id)) {
              if (this.selectedIds.length >= 16) {
                ArcoVue.Message.warning('已达 16 路上墙上限')
                break
              }
              this.selectedIds.push(c.id)
            }
          }
        }
      },
      toggleGroupFold(key) {
        const idx = this.collapsedGroups.indexOf(key)
        if (idx >= 0) this.collapsedGroups.splice(idx, 1)
        else this.collapsedGroups.push(key)
      },
      toggleFocusStar(cam) {
        cam.isFocus = !cam.isFocus
        if (VS) VS.save(this.store)
        this.$emit('updated')
        ArcoVue.Message.success(cam.isFocus ? '已加入重点关注' : '已取消重点关注')
      },
      toggleDroneStar(drone) {
        drone.star = !drone.star
        if (VS) VS.save(this.store)
        this.$emit('updated')
      },
      selectDrone(drone) {
        this.activeDroneId = drone.id
        this.mediaSeconds = 0
        this.$emit('locate', 'drone', drone)
      },
      jumpToDock(dockId) {
        if (!dockId) return
        this.activeDockId = dockId
        this.activeTab = 'dock'
        this.dockView = 'live'
        const dk = this.docks.find((d) => d.id === dockId)
        if (dk) this.$emit('locate', 'dock', dk)
      },
      selectDock(dock) {
        this.activeDockId = dock.id
        this.mediaSeconds = 0
        this.$emit('locate', 'dock', dock)
      },
      clearSelection() {
        this.selectedIds = []
        this.maximizedId = ''
        this.ptzOpenId = ''
        this.activePresetKey = 'custom'
      },
      refreshAll() {
        this.store = VS ? VS.load() : this.store
        this.$emit('updated')
        ArcoVue.Message.success('已刷新实时流与设备状态')
      },
      refreshOne(cam) {
        ArcoVue.Message.info('已重新请求「' + cam.videoName + '」实况流')
      },
      toggleMaximizeCell(cam) {
        this.maximizedId = this.maximizedId === cam.id ? '' : cam.id
        if (this.maximizedId) this.$emit('locate', 'video', cam)
      },
      togglePtz(cam) {
        this.ptzOpenId = this.ptzOpenId === cam.id ? '' : cam.id
      },
      sendPtzCommand(cam, cmd) {
        ArcoVue.Message.info('已发送云台指令：' + cam.videoName + ' · ' + cmd)
      },
      captureSnapshot(cam) {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = 640
          canvas.height = 360
          const ctx = canvas.getContext('2d')
          ctx.fillStyle = '#0f2942'
          ctx.fillRect(0, 0, 640, 360)
          ctx.fillStyle = '#e2e8f0'
          ctx.font = 'bold 20px sans-serif'
          ctx.fillText(cam.videoName, 24, 42)
          ctx.font = '14px monospace'
          ctx.fillStyle = '#93c5fd'
          ctx.fillText('抓拍时间：' + this.clockText, 24, 72)
          const a = document.createElement('a')
          a.href = canvas.toDataURL('image/png')
          a.download = cam.videoName + '_' + this.clockText.replace(/[: ]/g, '') + '.png'
          a.click()
        } catch (_) {
          /* ignore */
        }
        ArcoVue.Message.success('已抓拍「' + cam.videoName + '」截图')
      },
      openReplay(cam) {
        this.replayCamera = cam
        this.replayHour = 14
        this.replaySpeed = '1x'
        this.replayPlaying = true
        this.replayVisible = true
      },
    },
    template: `
      <div>
        <a-modal
          :visible="visible"
          :width="maximized ? 'calc(100vw - 24px)' : 'min(1220px, 94vw)'"
          :modal-class="'mvm-modal' + (maximized ? ' is-max' : '')"
          :footer="false"
          :mask-closable="true"
          @cancel="close"
        >
          <template #title>
            <div class="mvm-head-bar">
              <div class="mvm-head-tabs" role="tablist" aria-label="视频与无人机">
                <button
                  type="button"
                  role="tab"
                  class="mvm-tab-btn"
                  :class="{ 'is-active': activeTab === 'cam' }"
                  :aria-selected="activeTab === 'cam'"
                  @click="switchTab('cam')"
                >
                  <span>视频监控</span>
                  <span class="mvm-tab-count">{{ onlineCamCount }}/{{ cameras.length }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="mvm-tab-btn"
                  :class="{ 'is-active': activeTab === 'drone' }"
                  :aria-selected="activeTab === 'drone'"
                  @click="switchTab('drone')"
                >
                  <span>无人机</span>
                  <span class="mvm-tab-count">{{ drones.filter((d) => d.online && d.flying).length }}/{{ drones.length }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="mvm-tab-btn"
                  :class="{ 'is-active': activeTab === 'dock' }"
                  :aria-selected="activeTab === 'dock'"
                  @click="switchTab('dock')"
                >
                  <span>机场管理</span>
                  <span class="mvm-tab-count">{{ docks.length }}</span>
                </button>
              </div>
              <a-button size="mini" type="text" @click="maximized = !maximized">
                {{ maximized ? '还原窗口' : '放大窗口' }}
              </a-button>
            </div>
          </template>

          <!-- 页签 1：视频监控（多画面墙） -->
          <div v-if="activeTab === 'cam'" class="mvm-shell">
            <div class="mvm-panel" :class="{ 'is-collapsed': panelCollapsed }">
              <div class="mvm-panel-head">
                <div v-if="!panelCollapsed" class="mvm-panel-title">
                  <span>监控点列表</span>
                  <a-tag size="small" color="green">{{ onlineCamCount }}/{{ cameras.length }}</a-tag>
                </div>
                <a-button size="mini" type="text" :title="panelCollapsed ? '展开列表' : '收起列表'" @click="panelCollapsed = !panelCollapsed">
                  {{ panelCollapsed ? '»' : '«' }}
                </a-button>
              </div>
              <template v-if="!panelCollapsed">
                <div class="mvm-panel-controls">
                  <a-input-search v-model="panelKeyword" size="small" allow-clear placeholder="搜索监控点 / 工程 / 乡镇" />
                  <a-radio-group v-model="panelDim" type="button" size="mini" style="width:100%;display:flex;">
                    <a-radio value="group" style="flex:1;text-align:center;">自定义分区</a-radio>
                    <a-radio value="business" style="flex:1;text-align:center;">按业务区域</a-radio>
                  </a-radio-group>
                  <a-space :size="12">
                    <a-checkbox v-model="onlyOnline">仅看在线</a-checkbox>
                    <a-checkbox v-model="onlyFocus">仅看重点</a-checkbox>
                  </a-space>
                </div>
                <div class="mvm-panel-list">
                  <div v-for="grp in groupedPanelList" :key="grp.key" class="mvm-group-box">
                    <div class="mvm-group-head" @click="toggleGroupFold(grp.key)">
                      <a-space :size="6" @click.stop>
                        <a-checkbox
                          :model-value="isGroupAllSelected(grp)"
                          :indeterminate="groupSelectedCount(grp) > 0 && !isGroupAllSelected(grp)"
                          @change="toggleGroupSelect(grp)"
                        />
                        <span @click="toggleGroupFold(grp.key)">{{ grp.name }}</span>
                      </a-space>
                      <span style="font-size:11.5px;color:var(--color-text-3);font-weight:400;">
                        {{ groupSelectedCount(grp) }}/{{ grp.items.length }} {{ collapsedGroups.includes(grp.key) ? '▸' : '▾' }}
                      </span>
                    </div>
                    <div v-if="!collapsedGroups.includes(grp.key)" class="mvm-group-items">
                      <div
                        v-for="cam in grp.items"
                        :key="cam.id"
                        class="mvm-cam-row"
                        :class="{ 'is-selected': selectedIds.includes(cam.id) }"
                        @click="toggleCamera(cam.id)"
                      >
                        <div class="mvm-cam-row-left">
                          <a-checkbox :model-value="selectedIds.includes(cam.id)" @click.stop @change="toggleCamera(cam.id)" />
                          <span class="mvm-cam-row-name" :title="cam.videoName">{{ cam.videoName }}</span>
                        </div>
                        <div class="mvm-cam-row-right" @click.stop>
                          <a-tooltip v-if="cam.capabilities && cam.capabilities.ptz" content="支持云台控制">
                            <span style="font-size:11px;color:rgb(var(--primary-6));">球</span>
                          </a-tooltip>
                          <button type="button" class="mvm-mini-star" :class="{ 'is-focus': cam.isFocus }" @click="toggleFocusStar(cam)">
                            {{ cam.isFocus ? '★' : '☆' }}
                          </button>
                          <a-tag size="small" :color="cam.onlineStatus === 'online' ? 'arcoblue' : 'gray'">
                            {{ cam.onlineStatus === 'online' ? '在线' : '离线' }}
                          </a-tag>
                        </div>
                      </div>
                    </div>
                  </div>
                  <a-empty v-if="!groupedPanelList.length" description="未找到匹配的监控点" />
                </div>
              </template>
            </div>

            <div class="mvm-main">
              <div class="mvm-topbar">
                <div class="mvm-preset-strip">
                  <button
                    type="button"
                    class="mvm-preset-pill"
                    :class="{ 'is-active': activePresetKey === 'focus' }"
                    @click="applyFocusPreset"
                  >
                    <span style="color:#f7ba1e">★</span>
                    <span>重点关注</span>
                  </button>
                  <button
                    v-for="p in presets"
                    :key="p.id"
                    type="button"
                    class="mvm-preset-pill"
                    :class="{ 'is-active': activePresetKey === p.id }"
                    @click="applyPreset(p)"
                  >
                    <span>{{ p.name }}</span>
                    <span v-if="p.scope === 'personal'" class="mvm-preset-del" title="删除方案" @click.stop="removePreset(p)">×</span>
                  </button>
                  <span class="mvm-preset-pill" :class="{ 'is-active': activePresetKey === 'custom' }">
                    自定义：{{ selectedIds.length }}/16
                  </span>
                  <a-button size="mini" type="outline" @click="openSavePreset">
                    <template #icon><icon-plus /></template>保存视角
                  </a-button>
                </div>
                <a-space :size="6" wrap>
                  <a-radio-group :model-value="effectiveLayout" type="button" size="small" @change="setLayout">
                    <a-radio :value="1">1画面</a-radio>
                    <a-radio :value="4">4画面</a-radio>
                    <a-radio :value="9">9画面</a-radio>
                    <a-radio :value="16">16画面</a-radio>
                  </a-radio-group>
                  <a-button size="small" @click="refreshAll"><template #icon><icon-refresh /></template>刷新</a-button>
                </a-space>
              </div>

              <div class="mvm-stage-card">
                <div class="mvm-stage-head">
                  <div class="mvm-stage-title">
                    <span class="mvm-live-dot"></span>
                    <span>{{ activeViewTitle }}</span>
                    <a-tag size="small" color="arcoblue">已选 {{ selectedIds.length }}/16 路</a-tag>
                    <a-tag v-if="maximizedId" size="small" color="green">单屏放大 · 主码流</a-tag>
                    <span v-if="totalPages > 1" style="display:inline-flex;align-items:center;gap:4px;font-weight:400;font-size:12px;">
                      <a-button size="mini" :disabled="pageIndex <= 0" @click="pageIndex -= 1">上一页</a-button>
                      <span>{{ pageIndex + 1 }}/{{ totalPages }}</span>
                      <a-button size="mini" :disabled="pageIndex >= totalPages - 1" @click="pageIndex += 1">下一页</a-button>
                    </span>
                  </div>
                  <a-button size="mini" type="text" status="danger" :disabled="!selectedIds.length" @click="clearSelection">清空选择</a-button>
                </div>

                <div class="mvm-grid" :class="'mvm-grid--' + effectiveLayout">
                  <template v-for="(cam, idx) in visibleSlots" :key="cam ? cam.id : 'empty-' + idx">
                    <div
                      v-if="cam"
                      class="mvm-cell"
                      :class="{ 'is-ptz-open': ptzOpenId === cam.id }"
                      @dblclick="toggleMaximizeCell(cam)"
                    >
                      <div v-html="feedSvg(cam, effectiveLayout === 1)" style="width:100%;height:100%"></div>
                      <div class="mvm-cell-top">
                        <div class="mvm-cell-name">
                          <span class="mvm-status-dot" :class="cam.onlineStatus === 'online' ? 'is-online' : 'is-offline'"></span>
                          <span class="mvm-cell-name-text" :title="cam.videoName">{{ cam.videoName }}</span>
                          <span class="mvm-stream-tag">{{ effectiveLayout === 1 ? '主码流' : '子码流' }}</span>
                        </div>
                        <div class="mvm-cell-actions">
                          <button type="button" class="mvm-icon-btn" :class="{ 'is-star': cam.isFocus }" :title="cam.isFocus ? '取消重点关注' : '设为重点关注'" @click.stop="toggleFocusStar(cam)">
                            {{ cam.isFocus ? '★' : '☆' }}
                          </button>
                          <button
                            v-if="cam.capabilities && cam.capabilities.ptz && cam.onlineStatus === 'online'"
                            type="button"
                            class="mvm-icon-btn"
                            :class="{ 'is-active': ptzOpenId === cam.id }"
                            title="云台控制 (PTZ)"
                            @click.stop="togglePtz(cam)"
                          >⊕</button>
                          <button v-if="cam.onlineStatus === 'online'" type="button" class="mvm-icon-btn" title="抓拍截图" @click.stop="captureSnapshot(cam)">拍</button>
                          <button v-if="cam.capabilities && cam.capabilities.playback" type="button" class="mvm-icon-btn" title="历史录像回放" @click.stop="openReplay(cam)">↺</button>
                          <button type="button" class="mvm-icon-btn" title="重试取流" @click.stop="refreshOne(cam)">↻</button>
                          <button type="button" class="mvm-icon-btn" :title="maximizedId === cam.id ? '还原分屏' : '放大单屏'" @click.stop="toggleMaximizeCell(cam)">
                            {{ maximizedId === cam.id ? '❐' : '⛶' }}
                          </button>
                          <button type="button" class="mvm-icon-btn" title="移出画面" @click.stop="toggleCamera(cam.id)">×</button>
                        </div>
                      </div>

                      <div v-if="ptzOpenId === cam.id && cam.onlineStatus === 'online'" class="mvm-ptz-pad" @click.stop>
                        <div class="mvm-ptz-title">
                          <span>云台控制</span>
                          <span style="cursor:pointer" @click="ptzOpenId = ''">×</span>
                        </div>
                        <div class="mvm-ptz-grid">
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '左上')">↖</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '上转')">↑</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '右上')">↗</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '左转')">←</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '复位')">◎</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '右转')">→</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '左下')">↙</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '下转')">↓</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '右下')">↘</button>
                        </div>
                        <div class="mvm-ptz-zoom">
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '变倍+')">变倍 +</button>
                          <button type="button" class="mvm-ptz-btn" @click="sendPtzCommand(cam, '变倍-')">变倍 -</button>
                        </div>
                      </div>

                      <div class="mvm-cell-clock">{{ clockText }}</div>
                    </div>
                    <div v-else class="mvm-cell mvm-cell--empty">
                      <span>空闲窗口 · 从左侧监控点列表勾选上墙</span>
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </div>

          <!-- 页签 2：无人机 -->
          <div v-else-if="activeTab === 'drone'" class="mvm-shell">
            <div class="mvm-panel">
              <div class="mvm-panel-head">
                <div class="mvm-panel-title">
                  <span>无人机列表</span>
                  <a-tag size="small" color="cyan">{{ onlineDroneCount }}/{{ drones.length }}</a-tag>
                </div>
              </div>
              <div class="mvm-panel-controls">
                <a-input-search v-model="droneKeyword" size="small" allow-clear placeholder="搜索无人机 / 航线" />
                <a-checkbox v-model="droneFavOnly">仅看收藏</a-checkbox>
              </div>
              <div class="mvm-panel-list">
                <div
                  v-for="d in filteredDrones"
                  :key="d.id"
                  class="mvm-drone-row"
                  :class="{ 'is-active': activeDrone && activeDrone.id === d.id }"
                  @click="selectDrone(d)"
                >
                  <div class="mvm-drone-main">
                    <div class="mvm-drone-name" :title="d.name">{{ d.name }}</div>
                    <div class="mvm-drone-sub">{{ d.group }} · 电量 {{ d.battery }}%</div>
                  </div>
                  <div class="mvm-cam-row-right" @click.stop>
                    <button type="button" class="mvm-mini-star" :class="{ 'is-focus': d.star }" @click="toggleDroneStar(d)">
                      {{ d.star ? '★' : '☆' }}
                    </button>
                    <a-tag size="small" :color="d.flying ? 'cyan' : (d.online ? 'arcoblue' : 'gray')">{{ d.status }}</a-tag>
                  </div>
                </div>
                <a-empty v-if="!filteredDrones.length" description="暂无匹配无人机" />
              </div>
            </div>

            <div class="mvm-main">
              <div class="mvm-topbar">
                <div class="mvm-stage-title">
                  <span class="mvm-live-dot"></span>
                  <span>{{ activeDrone ? activeDrone.name : '未选择无人机' }}</span>
                  <a-tag v-if="activeDrone" size="small" :color="activeDrone.flying ? 'cyan' : (activeDrone.online ? 'arcoblue' : 'gray')">{{ activeDrone.status }}</a-tag>
                </div>
                <a-space :size="8">
                  <a-button v-if="activeDrone && activeDrone.dockId" size="small" type="outline" @click="jumpToDock(activeDrone.dockId)">
                    查看所属机场
                  </a-button>
                  <a-button size="small" @click="refreshAll"><template #icon><icon-refresh /></template>刷新</a-button>
                </a-space>
              </div>

              <div class="mvm-telem">
                <div v-for="cell in droneTelemetryCells" :key="cell.label" class="mvm-telem-item">
                  <span class="mvm-telem-label">{{ cell.label }}</span>
                  <strong class="mvm-telem-val" :title="cell.value">{{ cell.value }}</strong>
                </div>
              </div>

              <div class="mvm-single-stage">
                <div v-html="mediaStageSvg('air', activeDrone, '无人机当前离线')" style="width:100%;height:100%"></div>
              </div>
              <div class="mvm-player">
                <a-button size="mini" type="text" style="color:#e2e8f0" @click="mediaPlaying = !mediaPlaying">
                  {{ mediaPlaying ? '暂停' : '播放' }}
                </a-button>
                <span class="mvm-player-clock">{{ mediaClockText }}</span>
                <div class="mvm-player-bar"><i :style="{ width: Math.min(96, 8 + (mediaSeconds % 40) * 2) + '%' }"></i></div>
                <a-button size="mini" type="text" style="color:#e2e8f0" @click="mediaMuted = !mediaMuted">
                  {{ mediaMuted ? '已静音' : '静音' }}
                </a-button>
              </div>
            </div>
          </div>

          <!-- 页签 3：机场管理 -->
          <div v-else class="mvm-shell">
            <div class="mvm-panel">
              <div class="mvm-panel-head">
                <div class="mvm-panel-title">
                  <span>无人机机场</span>
                  <a-tag size="small" color="arcoblue">{{ docks.length }}</a-tag>
                </div>
              </div>
              <div class="mvm-panel-list">
                <div class="mvm-dock-switch">
                  <button
                    v-for="dk in docks"
                    :key="dk.id"
                    type="button"
                    class="mvm-dock-btn"
                    :class="{ 'is-active': activeDock && activeDock.id === dk.id }"
                    @click="selectDock(dk)"
                  >
                    <span>{{ dk.name }}</span>
                    <a-tag size="small" color="green">{{ dk.env }}</a-tag>
                  </button>
                </div>
                <div v-for="f in dockFields" :key="f.label" class="mvm-dock-field">
                  <span>{{ f.label }}</span>
                  <strong>{{ f.value }}</strong>
                </div>
              </div>
            </div>

            <div class="mvm-main">
              <div class="mvm-topbar">
                <div class="mvm-stage-title">
                  <span class="mvm-live-dot"></span>
                  <span>{{ activeDock ? activeDock.name : '未选择机场' }}</span>
                </div>
                <a-radio-group v-model="dockView" type="button" size="small">
                  <a-radio value="live">机场直播</a-radio>
                  <a-radio value="route">执行航线</a-radio>
                  <a-radio value="cockpit">进入驾驶舱</a-radio>
                </a-radio-group>
              </div>

              <div class="mvm-single-stage">
                <div v-html="mediaStageSvg(dockStageKind, dockStageSubject, '无机库实时画面')" style="width:100%;height:100%"></div>
              </div>
              <div class="mvm-player">
                <a-button size="mini" type="text" style="color:#e2e8f0" @click="mediaPlaying = !mediaPlaying">
                  {{ mediaPlaying ? '暂停' : '播放' }}
                </a-button>
                <span class="mvm-player-clock">{{ mediaClockText }}</span>
                <div class="mvm-player-bar"><i :style="{ width: Math.min(96, 8 + (mediaSeconds % 40) * 2) + '%' }"></i></div>
                <a-button size="mini" type="text" style="color:#e2e8f0" @click="mediaMuted = !mediaMuted">
                  {{ mediaMuted ? '已静音' : '静音' }}
                </a-button>
              </div>
            </div>
          </div>
        </a-modal>

        <!-- 保存自定义视角方案弹窗 -->
        <a-modal
          :visible="savePresetVisible"
          title="保存为常用视角方案"
          :width="420"
          @ok="confirmSavePreset"
          @cancel="savePresetVisible = false"
        >
          <a-form :model="presetForm" layout="vertical">
            <a-form-item label="方案名称" required>
              <a-input v-model="presetForm.name" placeholder="如 梅汛期四库联调视角" />
            </a-form-item>
            <a-form-item label="可见范围">
              <a-radio-group v-model="presetForm.scope">
                <a-radio value="personal">个人方案</a-radio>
                <a-radio value="public">公共会商方案</a-radio>
              </a-radio-group>
            </a-form-item>
            <div style="font-size:12px;color:var(--color-text-3);">
              将保存当前 {{ layout }} 画面布局及已选 {{ selectedIds.length }} 路视频。
            </div>
          </a-form>
        </a-modal>

        <!-- 历史录像回放弹窗 -->
        <a-modal
          v-if="replayCamera"
          :visible="replayVisible"
          :title="replayCamera.videoName + ' · 历史录像回放'"
          :width="680"
          :footer="false"
          @cancel="replayVisible = false"
        >
          <div style="position:relative;height:320px;border-radius:6px;overflow:hidden;background:#0b1120;margin-bottom:12px;">
            <div v-html="feedSvg(replayCamera, true)" style="width:100%;height:100%"></div>
            <div style="position:absolute;top:12px;left:12px;display:flex;gap:6px;">
              <a-tag size="small" color="orangered">录像回放 · {{ replaySpeed }}</a-tag>
              <a-tag size="small" color="arcoblue">{{ replayDate }} {{ String(replayHour).padStart(2, '0') }}:00</a-tag>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <a-space>
              <a-date-picker v-model="replayDate" size="small" style="width:130px" />
              <a-button size="small" type="primary" @click="replayPlaying = !replayPlaying">
                {{ replayPlaying ? '暂停' : '播放' }}
              </a-button>
              <a-radio-group v-model="replaySpeed" type="button" size="small">
                <a-radio value="1x">1x</a-radio>
                <a-radio value="2x">2x</a-radio>
                <a-radio value="4x">4x</a-radio>
              </a-radio-group>
            </a-space>
            <div style="display:flex;align-items:center;gap:8px;min-width:220px;flex:1;justify-content:flex-end;">
              <span style="font-size:12px;color:var(--color-text-3);white-space:nowrap;">时间轴</span>
              <a-slider v-model="replayHour" :min="0" :max="23" style="width:160px" />
            </div>
          </div>
        </a-modal>
      </div>
    `,
  }
})(window)
