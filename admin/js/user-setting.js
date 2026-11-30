;(function () {
  const SETTING_DEFAULT_COLOR = (window.ArcoProSettings && ArcoProSettings.themeColorPreset) || 'blue'
  const SETTING_DEFAULT_LAYOUT = (window.ArcoProSettings && ArcoProSettings.layoutMode === 'side') ? 'side' : 'top'

  const UserSettingPage = {
    data() {
      const user = (window.AdminAuth && AdminAuth.getUserInfo()) || {}
      return {
        user,
        roles: ['门户管理员组', '调度运行组'],
        dark: window.ArcoProTheme ? ArcoProTheme.getInitialDark() : false,
        colorId: window.ArcoProTheme ? ArcoProTheme.getInitialColorId() : 'blue',
        themePresets: window.ArcoProTheme ? ArcoProTheme.presetList : [],
        chartPalettes: [],
        chartPaletteId: 'theme',
        layoutMode: window.ArcoProLayout ? ArcoProLayout.getInitialMode() : 'top',
      }
    },
    computed: {
      userInitial() {
        return (this.user.name || '用').slice(0, 1)
      },
    },
    mounted() {
      this.loadChartPalettes()
    },
    methods: {
      // 图表配色脚本由主题模块异步加载，最多等待 2 秒
      loadChartPalettes() {
        const api = window.ArcoProChartPalette
        if (api && Array.isArray(api.schemes)) {
          this.chartPalettes = api.schemes.map((scheme) => {
            const display = api.schemeForDisplay(scheme)
            return {
              id: display.id,
              title: display.title,
              badge: display.badge || '',
              colors: (display.colors || []).map((color) => color.hex || color),
            }
          })
          this.chartPaletteId = api.getCurrentId()
          return
        }
        if ((this._paletteTries || 0) < 8) {
          this._paletteTries = (this._paletteTries || 0) + 1
          setTimeout(this.loadChartPalettes, 250)
        }
      },
      setDark(dark) {
        this.dark = dark
        if (!window.ArcoProTheme) return
        ArcoProTheme.applyDark(dark)
        ArcoProTheme.persistDark(dark)
      },
      setColor(id) {
        this.colorId = id
        if (window.ArcoProTheme) ArcoProTheme.setColor(id)
      },
      setChartPalette(id) {
        this.chartPaletteId = id
        if (window.ArcoProChartPalette) ArcoProChartPalette.set(id)
      },
      setLayout(mode) {
        if (mode === this.layoutMode) return
        this.layoutMode = mode
        if (window.ArcoProLayout) ArcoProLayout.persist(mode)
        ArcoVue.Message.info('布局模式已保存，刷新后生效')
      },
      restoreDefaults() {
        this.setDark(false)
        this.setColor(SETTING_DEFAULT_COLOR)
        this.setChartPalette('theme')
        this.layoutMode = SETTING_DEFAULT_LAYOUT
        if (window.ArcoProLayout) ArcoProLayout.persist(SETTING_DEFAULT_LAYOUT)
        ArcoVue.Message.success('已恢复默认外观')
      },
    },
    template: `
      <div class="list-card-page user-setting-page">
        <a-card class="general-card setting-intro" :bordered="false">
          <div class="setting-intro-body">
            <div class="setting-intro-text">
              <h2 class="setting-intro-title">用户设置</h2>
              <p class="setting-intro-desc">账号信息与界面偏好集中在此维护，偏好保存在本机浏览器。</p>
            </div>
            <a-button @click="restoreDefaults">恢复默认外观</a-button>
          </div>
        </a-card>

        <a-row :gutter="[16, 16]">
          <a-col :xs="24" :lg="8">
            <a-card class="general-card setting-card" :bordered="false">
              <div class="setting-account">
                <a-avatar :size="56" class="setting-account-avatar">{{ userInitial }}</a-avatar>
                <div class="setting-account-meta">
                  <div class="setting-account-name">{{ user.name }}</div>
                  <div class="setting-account-sub">{{ user.account }}</div>
                </div>
              </div>
              <div class="setting-divider"></div>
              <div class="setting-field">
                <span class="setting-field-label">所属组织</span>
                <span class="setting-field-value">余姚市水利局 · 防洪调度中心</span>
              </div>
              <div class="setting-field">
                <span class="setting-field-label">部门</span>
                <span class="setting-field-value">{{ user.department || '调度运行科' }}</span>
              </div>
              <div class="setting-field">
                <span class="setting-field-label">有效角色组</span>
                <span class="setting-field-value">{{ roles.join(' / ') }}</span>
              </div>
              <div class="setting-field">
                <span class="setting-field-label">登录账号</span>
                <span class="setting-field-value">{{ user.email || '—' }}</span>
              </div>
            </a-card>
          </a-col>

          <a-col :xs="24" :lg="16">
            <a-card class="general-card setting-card" :bordered="false">
              <h3 class="setting-section-title">界面显示</h3>

              <div class="setting-row">
                <div class="setting-row-label">
                  <span class="setting-row-title">主题模式</span>
                  <span class="setting-row-hint">浅色适合日常办公，深色适合值班大屏环境</span>
                </div>
                <a-radio-group :model-value="dark ? 'dark' : 'light'" type="button" @change="setDark($event === 'dark')">
                  <a-radio value="light">浅色</a-radio>
                  <a-radio value="dark">深色</a-radio>
                </a-radio-group>
              </div>

              <div class="setting-divider"></div>

              <div class="setting-row setting-row--block">
                <div class="setting-row-label">
                  <span class="setting-row-title">主题色</span>
                  <span class="setting-row-hint">影响按钮、选中态与链接等强调色</span>
                </div>
                <div class="setting-swatches">
                  <button
                    v-for="preset in themePresets"
                    :key="preset.id"
                    type="button"
                    class="setting-swatch"
                    :class="{ 'is-active': preset.id === colorId }"
                    @click="setColor(preset.id)"
                  >
                    <span class="setting-swatch-dot" :style="{ background: preset.hex }"></span>
                    <span class="setting-swatch-label">{{ preset.label }}</span>
                  </button>
                </div>
              </div>

              <div class="setting-divider"></div>

              <div class="setting-row setting-row--block">
                <div class="setting-row-label">
                  <span class="setting-row-title">图表配色</span>
                  <span class="setting-row-hint">统一统计图与指标卡的分类色板</span>
                </div>
                <div class="setting-palettes">
                  <button
                    v-for="palette in chartPalettes"
                    :key="palette.id"
                    type="button"
                    class="setting-palette"
                    :class="{ 'is-active': palette.id === chartPaletteId }"
                    @click="setChartPalette(palette.id)"
                  >
                    <span class="setting-palette-head">
                      <span class="setting-palette-title">{{ palette.title }}</span>
                      <span v-if="palette.badge" class="setting-palette-badge">{{ palette.badge }}</span>
                    </span>
                    <span class="setting-palette-bars">
                      <span
                        v-for="(hex, i) in palette.colors.slice(0, 8)"
                        :key="palette.id + '-' + i"
                        class="setting-palette-bar"
                        :style="{ background: hex }"
                      ></span>
                    </span>
                  </button>
                </div>
              </div>

              <div class="setting-divider"></div>

              <div class="setting-row">
                <div class="setting-row-label">
                  <span class="setting-row-title">导航布局</span>
                  <span class="setting-row-hint">侧边导航适合多级菜单，顶部导航更省横向空间</span>
                </div>
                <a-radio-group :model-value="layoutMode" type="button" @change="setLayout($event)">
                  <a-radio value="side">侧边导航</a-radio>
                  <a-radio value="top">顶部导航</a-radio>
                </a-radio-group>
              </div>
            </a-card>
          </a-col>
        </a-row>
      </div>
    `,
  }

  mountProPage({
    pageKey: 'user/setting',
    title: '用户设置',
    pageComponent: UserSettingPage,
    breadcrumb: true,
  })
})()
