;(function () {
  const VS = window.VideoStore

  function feedSvg(cam, isHighRes) {
    if (cam.onlineStatus !== 'online') {
      return `
        <svg class="vw-feed-svg" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice">
          <rect width="400" height="225" fill="#141a24" />
          <g stroke="#242e3f" stroke-width="1">
            <line x1="0" y1="75" x2="400" y2="75" />
            <line x1="0" y1="150" x2="400" y2="150" />
            <line x1="133" y1="0" x2="133" y2="225" />
            <line x1="266" y1="0" x2="266" y2="225" />
          </g>
          <text x="200" y="106" text-anchor="middle" fill="#cbd5e1" font-size="14" font-weight="600">设备离线 · 上游视频聚合平台无信号</text>
          <text x="200" y="128" text-anchor="middle" fill="#64748b" font-size="11.5">${cam.selfCheckMsg || '请检查前端链路或点击右上角重试'}</text>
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
    const uid = 'vw-' + cam.id + (isHighRes ? '-hi' : '')
    return `
      <svg class="vw-feed-svg" viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice">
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

  const VideoWallPage = {
    name: 'VideoWallPage',
    data() {
      const store = VS.load()
      const focusParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('focus') : ''
      const focusIds = store.cameras.filter((c) => c.isFocus).map((c) => c.id).slice(0, 16)
      const initialIds = focusParam && store.cameras.some((c) => c.id === focusParam)
        ? [focusParam]
        : (focusIds.length ? focusIds : store.cameras.slice(0, 4).map((c) => c.id))
      return {
        store,
        activePresetKey: focusParam ? 'custom' : 'focus', // 'focus' | 'custom' | preset.id
        layout: focusParam ? 1 : 4, // 1 | 4 | 9 | 16
        selectedIds: initialIds,
        pageIndex: 0,
        maximizedId: '',
        overlayEnabled: true,
        ptzOpenId: '',
        ptzLastAction: '',
        panelCollapsed: false,
        panelDim: 'group', // 'group' | 'business'
        panelKeyword: '',
        onlyOnline: false,
        onlyFocus: false,
        collapsedGroups: [],
        clockText: VS.nowText(),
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
        return this.store.cameras || []
      },
      presets() {
        return this.store.presets || []
      },
      onlineCount() {
        return this.cameras.filter((c) => c.onlineStatus === 'online').length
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
          const list = (this.store.groups || []).map((g) => {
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
    },
    mounted() {
      this._timer = window.setInterval(() => {
        this.clockText = VS.nowText()
      }, 1000)
    },
    beforeUnmount() {
      if (this._timer) window.clearInterval(this._timer)
    },
    methods: {
      feedSvg,
      telemetryFor: VS.telemetryFor,
      deviceTypeLabel: VS.deviceTypeLabel,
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
        this.overlayEnabled = preset.overlayEnabled !== false
        this.pageIndex = 0
      },
      removePreset(preset) {
        this.store.presets = this.store.presets.filter((p) => p.id !== preset.id)
        VS.save(this.store)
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
          overlayEnabled: this.overlayEnabled,
          creator: this.presetForm.scope === 'public' ? '防洪调度科' : '当前值班员',
        }
        this.store.presets.push(preset)
        VS.save(this.store)
        this.activePresetKey = preset.id
        this.savePresetVisible = false
        ArcoVue.Message.success(`已保存视角方案「${name}」`)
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
        VS.save(this.store)
        ArcoVue.Message.success(cam.isFocus ? '已加入重点关注' : '已取消重点关注')
      },
      clearSelection() {
        this.selectedIds = []
        this.maximizedId = ''
        this.ptzOpenId = ''
        this.activePresetKey = 'custom'
      },
      refreshAll() {
        this.store = VS.load()
        ArcoVue.Message.success('已向视频聚合平台重新拉取全部实时流状态')
      },
      refreshOne(cam) {
        ArcoVue.Message.info(`已重新向视频聚合平台请求「${cam.videoName}」实况流`)
      },
      toggleMaximize(cam) {
        this.maximizedId = this.maximizedId === cam.id ? '' : cam.id
      },
      togglePtz(cam) {
        this.ptzOpenId = this.ptzOpenId === cam.id ? '' : cam.id
        this.ptzLastAction = ''
      },
      sendPtzCommand(cam, cmd) {
        this.ptzLastAction = cmd
        ArcoVue.Message.info(`已通过视频聚合平台发送云台指令：${cam.videoName} · ${cmd}`)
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
          ctx.fillText('抓拍时间：' + this.clockText + ' · 数据源：' + cam.sourcePlatform, 24, 72)
          const tel = VS.telemetryFor(cam)
          if (tel && this.overlayEnabled) {
            ctx.fillStyle = '#34d399'
            ctx.fillText(tel.title + '：' + tel.items.map((i) => i.k + ' ' + i.v).join(' | '), 24, 330)
          }
          const a = document.createElement('a')
          a.href = canvas.toDataURL('image/png')
          a.download = cam.videoName + '_' + this.clockText.replace(/[: ]/g, '') + '.png'
          a.click()
        } catch (_) {
          /* ignore */
        }
        ArcoVue.Message.success(`已抓拍「${cam.videoName}」带水印截图`)
      },
      openReplay(cam) {
        this.replayCamera = cam
        this.replayHour = 14
        this.replaySpeed = '1x'
        this.replayPlaying = true
        this.replayVisible = true
      },
      toggleFullscreen() {
        const el = this.$refs.stageCard
        if (!el) return
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {})
        } else if (el.requestFullscreen) {
          el.requestFullscreen().catch(() => {})
        }
      },
      gotoManagement() {
        window.location.href = 'video-management.html'
      },
    },
    template: `
      <div class="pro-page vw-page">
        <div class="vw-shell">
          <!-- 左侧主区域：视角切换 + 多画面视频墙 -->
          <div class="vw-main">
            <div class="vw-topbar">
              <div class="vw-preset-strip">
                <button
                  type="button"
                  class="vw-preset-pill"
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
                  class="vw-preset-pill"
                  :class="{ 'is-active': activePresetKey === p.id }"
                  @click="applyPreset(p)"
                >
                  <span>{{ p.name }}</span>
                  <span v-if="p.scope === 'personal'" class="vw-preset-del" title="删除方案" @click.stop="removePreset(p)">×</span>
                </button>
                <span
                  class="vw-preset-pill"
                  :class="{ 'is-active': activePresetKey === 'custom' }"
                >
                  自定义视角：已选 {{ selectedIds.length }}/16
                </span>
                <a-button size="mini" type="outline" @click="openSavePreset">
                  <template #icon><icon-plus /></template>保存视角
                </a-button>
              </div>

              <a-space :size="8" wrap>
                <a-radio-group :model-value="effectiveLayout" type="button" size="small" @change="setLayout">
                  <a-radio :value="1">1画面</a-radio>
                  <a-radio :value="4">4画面</a-radio>
                  <a-radio :value="9">9画面</a-radio>
                  <a-radio :value="16">16画面</a-radio>
                </a-radio-group>
                <a-button size="small" @click="toggleFullscreen">全屏</a-button>
                <a-button size="small" @click="refreshAll"><template #icon><icon-refresh /></template>刷新</a-button>
                <a-button size="small" type="text" @click="gotoManagement">点位配置</a-button>
              </a-space>
            </div>

            <div ref="stageCard" class="vw-stage-card">
              <div class="vw-stage-head">
                <div class="vw-stage-title">
                  <span class="vw-live-dot"></span>
                  <span>{{ activeViewTitle }}</span>
                  <a-tag size="small" color="arcoblue">已选 {{ selectedIds.length }}/16 路视频</a-tag>
                  <a-tag v-if="maximizedId" size="small" color="green">单屏放大 · 主码流</a-tag>
                  <span v-if="totalPages > 1" style="display:inline-flex;align-items:center;gap:4px;font-weight:400;font-size:12px;">
                    <a-button size="mini" :disabled="pageIndex <= 0" @click="pageIndex -= 1">上一页</a-button>
                    <span>{{ pageIndex + 1 }}/{{ totalPages }}</span>
                    <a-button size="mini" :disabled="pageIndex >= totalPages - 1" @click="pageIndex += 1">下一页</a-button>
                  </span>
                </div>
                <a-space :size="10">
                  <a-button size="mini" type="text" status="danger" :disabled="!selectedIds.length" @click="clearSelection">清空选择</a-button>
                  <a-button
                    size="small"
                    :type="overlayEnabled ? 'primary' : 'outline'"
                    @click="overlayEnabled = !overlayEnabled"
                  >
                    要素叠加：{{ overlayEnabled ? '开' : '关' }}
                  </a-button>
                </a-space>
              </div>

              <div class="vw-grid" :class="'vw-grid--' + effectiveLayout">
                <template v-for="(cam, idx) in visibleSlots" :key="cam ? cam.id : 'empty-' + idx">
                  <div
                    v-if="cam"
                    class="vw-cell"
                    :class="{ 'is-ptz-open': ptzOpenId === cam.id }"
                    @dblclick="toggleMaximize(cam)"
                  >
                    <div v-html="feedSvg(cam, effectiveLayout === 1)" style="width:100%;height:100%"></div>

                    <!-- 窗口顶部信息与操作 -->
                    <div class="vw-cell-top">
                      <div class="vw-cell-name">
                        <span class="vw-status-dot" :class="cam.onlineStatus === 'online' ? 'is-online' : 'is-offline'"></span>
                        <span class="vw-cell-name-text" :title="cam.videoName">{{ cam.videoName }}</span>
                        <span class="vw-stream-tag">{{ effectiveLayout === 1 ? '主码流' : '子码流' }}</span>
                      </div>
                      <div class="vw-cell-actions">
                        <button type="button" class="vw-icon-btn" :class="{ 'is-star': cam.isFocus }" :title="cam.isFocus ? '取消重点关注' : '设为重点关注'" @click.stop="toggleFocusStar(cam)">
                          {{ cam.isFocus ? '★' : '☆' }}
                        </button>
                        <button
                          v-if="cam.capabilities && cam.capabilities.ptz && cam.onlineStatus === 'online'"
                          type="button"
                          class="vw-icon-btn"
                          :class="{ 'is-active': ptzOpenId === cam.id }"
                          title="云台控制 (PTZ)"
                          @click.stop="togglePtz(cam)"
                        >
                          ⊕
                        </button>
                        <button v-if="cam.onlineStatus === 'online'" type="button" class="vw-icon-btn" title="抓拍带水印截图" @click.stop="captureSnapshot(cam)">📷</button>
                        <button v-if="cam.capabilities && cam.capabilities.playback" type="button" class="vw-icon-btn" title="历史录像回放" @click.stop="openReplay(cam)">↺</button>
                        <button type="button" class="vw-icon-btn" title="重试取流" @click.stop="refreshOne(cam)">↻</button>
                        <button type="button" class="vw-icon-btn" :title="maximizedId === cam.id ? '还原分屏' : '双击或点击放大单屏'" @click.stop="toggleMaximize(cam)">
                          {{ maximizedId === cam.id ? '❐' : '⛶' }}
                        </button>
                        <button type="button" class="vw-icon-btn" title="移出画面" @click.stop="toggleCamera(cam.id)">×</button>
                      </div>
                    </div>

                    <!-- 球机云台浮层 -->
                    <div v-if="ptzOpenId === cam.id && cam.onlineStatus === 'online'" class="vw-ptz-pad" @click.stop>
                      <div class="vw-ptz-title">
                        <span>云台控制</span>
                        <span style="cursor:pointer" @click="ptzOpenId = ''">×</span>
                      </div>
                      <div class="vw-ptz-grid">
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '左上')">↖</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '上转')">↑</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '右上')">↗</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '左转')">←</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '复位')">◎</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '右转')">→</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '左下')">↙</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '下转')">↓</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '右下')">↘</button>
                      </div>
                      <div class="vw-ptz-zoom">
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '变倍+')">变倍 +</button>
                        <button type="button" class="vw-ptz-btn" @click="sendPtzCommand(cam, '变倍-')">变倍 -</button>
                      </div>
                    </div>

                    <!-- 水雨情要素叠加 OSD -->
                    <div v-if="overlayEnabled && cam.onlineStatus === 'online' && telemetryFor(cam)" class="vw-osd">
                      <div class="vw-osd-head">
                        <span>{{ telemetryFor(cam).title }}</span>
                        <span style="font-weight:400;opacity:0.8;">{{ telemetryFor(cam).observedAt }}</span>
                      </div>
                      <div v-for="item in telemetryFor(cam).items" :key="item.k" class="vw-osd-row">
                        <span class="vw-osd-k">{{ item.k }}</span>
                        <span class="vw-osd-v" :class="'is-' + (item.tone || 'normal')">{{ item.v }}</span>
                        <span v-if="item.badge" class="vw-osd-badge">{{ item.badge }}</span>
                      </div>
                    </div>

                    <div class="vw-cell-clock">{{ clockText }}</div>
                  </div>

                  <div v-else class="vw-cell vw-cell--empty">
                    <span>空闲窗口 · 从右侧监控点列表勾选上墙</span>
                  </div>
                </template>
              </div>
            </div>
          </div>

          <!-- 右侧：可折叠监控点列表面板 -->
          <div class="vw-panel" :class="{ 'is-collapsed': panelCollapsed }">
            <div class="vw-panel-head">
              <div v-if="!panelCollapsed" class="vw-panel-title">
                <span>监控点列表</span>
                <a-tag size="small" color="green">{{ onlineCount }}/{{ cameras.length }}</a-tag>
              </div>
              <a-button size="mini" type="text" :title="panelCollapsed ? '展开监控点列表' : '收起列表'" @click="panelCollapsed = !panelCollapsed">
                {{ panelCollapsed ? '«' : '»' }}
              </a-button>
            </div>

            <template v-if="!panelCollapsed">
              <div class="vw-panel-controls">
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

              <div class="vw-panel-list">
                <div v-for="grp in groupedPanelList" :key="grp.key" class="vw-group-box">
                  <div class="vw-group-head" @click="toggleGroupFold(grp.key)">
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
                  <div v-if="!collapsedGroups.includes(grp.key)" class="vw-group-items">
                    <div
                      v-for="cam in grp.items"
                      :key="cam.id"
                      class="vw-cam-row"
                      @click="toggleCamera(cam.id)"
                    >
                      <div class="vw-cam-row-left">
                        <a-checkbox :model-value="selectedIds.includes(cam.id)" @click.stop @change="toggleCamera(cam.id)" />
                        <span class="vw-cam-row-name" :title="cam.videoName">{{ cam.videoName }}</span>
                      </div>
                      <div class="vw-cam-row-right" @click.stop>
                        <a-tooltip v-if="cam.capabilities && cam.capabilities.ptz" content="支持云台控制">
                          <span style="font-size:11px;color:rgb(var(--primary-6));">球</span>
                        </a-tooltip>
                        <button type="button" class="vw-mini-star" :class="{ 'is-focus': cam.isFocus }" @click="toggleFocusStar(cam)">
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
        </div>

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
              将保存当前 {{ layout }} 画面布局、已选 {{ selectedIds.length }} 路视频及要素叠加设置。
            </div>
          </a-form>
        </a-modal>

        <!-- 历史录像回放弹窗（透传视频聚合平台回放能力） -->
        <a-modal
          v-if="replayCamera"
          :visible="replayVisible"
          :title="replayCamera.videoName + ' · 历史录像回放'"
          :width="680"
          :footer="false"
          @cancel="replayVisible = false"
        >
          <div style="position:relative;height:320px;border-radius:8px;overflow:hidden;background:#0b1120;margin-bottom:12px;">
            <div v-html="feedSvg(replayCamera, true)" style="width:100%;height:100%"></div>
            <div style="position:absolute;top:12px;left:12px;display:flex;gap:6px;">
              <a-tag size="small" color="orangered">录像回放 · {{ replaySpeed }}</a-tag>
              <a-tag size="small" color="arcoblue">{{ replayDate }} {{ String(replayHour).padStart(2, '0') }}:00:00</a-tag>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <a-space>
              <a-button type="primary" size="small" @click="replayPlaying = !replayPlaying">{{ replayPlaying ? '暂停' : '继续播放' }}</a-button>
              <a-radio-group v-model="replaySpeed" type="button" size="small">
                <a-radio value="1x">1x</a-radio>
                <a-radio value="2x">2x</a-radio>
                <a-radio value="4x">4x</a-radio>
              </a-radio-group>
            </a-space>
            <div style="display:flex;align-items:center;gap:10px;min-width:260px;flex:1;">
              <span style="font-size:12px;color:var(--color-text-3);white-space:nowrap;">回放时段</span>
              <a-slider v-model="replayHour" :min="0" :max="23" style="flex:1" />
              <span style="font-size:12px;font-family:monospace;">{{ String(replayHour).padStart(2, '0') }}:00</span>
            </div>
          </div>
          <div style="margin-top:8px;font-size:12px;color:var(--color-text-3);">
            录像流由 {{ replayCamera.sourcePlatform }} 按短时效令牌签发，前端不保存设备凭证。
          </div>
        </a-modal>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'field/video-wall',
    title: '视频监控',
    pageComponent: VideoWallPage,
    breadcrumb: true,
  })
})()
