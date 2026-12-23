/**
 * 预报调度 2.0 · AntV G2 v5 通用图表组件（严格遵循 antv-g2-chart 规范）
 * - Spec Mode only（chart.clear + chart.options + chart.render）
 * - 合法 Mark：interval / line / area / lineX / lineY / rangeX
 * - 显式 Mark 美学基线：lineWidth: 2, radius: 4, fillOpacity: 0.5, padding: 'auto'
 * - 自动同步 Arco Pro 明暗主题（classic / classicDark）与 chart-palette.js 色板
 * - 兼容 Tab 切换与弹窗打开（容器宽度由 0 变为可见时自动触发重绘）
 */
;(function (global) {
  function isDarkTheme() {
    return (
      document.body.getAttribute('arco-theme') === 'dark' ||
      document.documentElement.getAttribute('arco-theme') === 'dark'
    )
  }

  function cssVar(name, fallback) {
    const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return val || fallback
  }

  function palette() {
    return {
      primary: cssVar('--chart-1', '#165DFF'),
      secondary: cssVar('--chart-2', '#0FC6C2'),
      tertiary: cssVar('--chart-3', '#722ED1'),
      accent: cssVar('--chart-4', '#14C9C9'),
      warn: '#FF7D00',
      danger: '#F53F3F',
      ok: '#00B42A',
      muted: '#86909C',
    }
  }

  const Forecast2G2Chart = {
    name: 'Forecast2G2Chart',
    props: {
      spec: { type: Object, default: null },
      height: { type: Number, default: 260 },
      ariaLabel: { type: String, default: '统计分析图表' },
      clickable: { type: Boolean, default: false },
    },
    emits: ['element-click', 'plot-click'],
    template: `<div class="f2-g2-host" :style="{ height: height + 'px', cursor: clickable ? 'pointer' : '' }" ref="host" role="img" :aria-label="ariaLabel" @click="onHostClick"></div>`,
    mounted() {
      this._renderedOnce = false
      this._lastWidth = 0
      this.initChart()
      this.ro = new ResizeObserver(() => {
        if (!this.$refs.host) return
        const w = this.$refs.host.clientWidth
        if (w <= 60) return
        if (!this.chart) {
          this.initChart()
          return
        }
        if (!this._renderedOnce) {
          this.draw()
        } else if (Math.abs(w - this._lastWidth) > 4) {
          this._lastWidth = w
          this.chart.changeSize(w, this.height)
        }
      })
      this.ro.observe(this.$refs.host)
      this.mo = new MutationObserver(() => this.draw())
      this.mo.observe(document.body, { attributes: true, attributeFilter: ['arco-theme', 'data-chart-palette'] })
    },
    beforeUnmount() {
      if (this.ro) this.ro.disconnect()
      if (this.mo) this.mo.disconnect()
      if (this.chart) {
        try {
          this.chart.destroy()
        } catch (_) {
          /* ignore */
        }
        this.chart = null
      }
    },
    watch: {
      spec: {
        deep: true,
        handler() {
          this.draw()
        },
      },
      height() {
        if (this.chart && this.$refs.host && this.$refs.host.clientWidth > 60) {
          this.chart.changeSize(this.$refs.host.clientWidth, this.height)
        }
      },
    },
    methods: {
      initChart() {
        if (!global.G2 || !global.G2.Chart || !this.$refs.host) return
        if (this.$refs.host.clientWidth <= 60) return
        this.chart = new global.G2.Chart({
          container: this.$refs.host,
          autoFit: true,
          height: this.height,
        })
        this.chart.on('element:click', (ev) => {
          const datum = ev && ev.data && ev.data.data
          if (datum) {
            this._lastElementClickTs = Date.now()
            this.$emit('element-click', datum, ev)
          }
        })
        this.draw()
      },
      onHostClick(ev) {
        if (!this.clickable || !this.$refs.host) return
        if (this._lastElementClickTs && Date.now() - this._lastElementClickTs < 120) return
        const rect = this.$refs.host.getBoundingClientRect()
        const offsetX = ev.clientX - rect.left
        const offsetY = ev.clientY - rect.top
        this.$emit('plot-click', { offsetX, offsetY, width: rect.width, height: rect.height })
      },
      draw() {
        if (!this.$refs.host || this.$refs.host.clientWidth <= 60) return
        if (!this.chart) {
          this.initChart()
          return
        }
        if (!this.spec) return
        this._lastWidth = this.$refs.host.clientWidth
        this._renderedOnce = true
        const theme = isDarkTheme() ? 'classicDark' : 'classic'
        try {
          this.chart.clear()
        } catch (_) {
          /* ignore */
        }
        const opts = {
          padding: 'auto',
          animate: false,
          theme,
          ...this.spec,
        }
        if (Array.isArray(opts.children)) {
          opts.children = opts.children.map((ch) => (ch && typeof ch === 'object' ? { animate: false, ...ch } : ch))
        }
        this.chart.options(opts)
        this.chart.render().catch((err) => {
          console.error('[Forecast2G2Chart]', err)
        })
      },
    },
  }

  global.Forecast2G2Chart = Forecast2G2Chart
  global.Forecast2ChartPalette = palette
})(window)
