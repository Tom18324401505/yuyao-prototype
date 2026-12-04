/**
 * 现场工作 · 水位过程图
 * 起报前为实测（橙色虚线），起报后为预报（蓝色实线），叠加警戒、保证水位线并标出最高预报水位。
 */
;(function (global) {
  const Store = global.FieldForecastStore
  const WIDTH = 640
  const HEIGHT = 190
  const LEFT = 44
  const RIGHT = 626
  const TOP = 16
  const BOTTOM = 158

  function toTime(text) {
    return Date.parse(String(text).replace(/-/g, '/'))
  }

  const FieldForecastChart = {
    name: 'FieldForecastChart',
    props: {
      record: { type: Object, required: true },
      stationKey: { type: String, required: true },
    },
    computed: {
      station() {
        return Store.stationOf(this.stationKey)
      },
      model() {
        const station = this.station
        const points = Store.series(this.record, station)
        if (!points.length) return null
        const levels = points.map((point) => point.level).concat([station.warn, station.ensure])
        let min = Math.min.apply(null, levels)
        let max = Math.max.apply(null, levels)
        const pad = Math.max((max - min) * 0.12, 0.08)
        min -= pad
        max += pad
        const start = toTime(points[0].time)
        const end = toTime(points[points.length - 1].time)
        const x = (point) => LEFT + ((toTime(point.time) - start) / Math.max(1, end - start)) * (RIGHT - LEFT)
        const y = (value) => BOTTOM - ((value - min) / (max - min)) * (BOTTOM - TOP)
        const path = (list) => list.map((point, index) => (index ? 'L' : 'M') + x(point).toFixed(1) + ',' + y(point.level).toFixed(1)).join(' ')
        const observed = points.filter((point) => !point.forecast)
        const forecast = points.filter((point) => point.forecast)
        const extreme = Store.extremes(this.record, station)
        return {
          observed: path(observed),
          // 预报线从起报前最后一个实测点起画，保证两段线衔接
          forecast: forecast.length ? path(observed.slice(-1).concat(forecast)) : '',
          warnY: y(station.warn),
          ensureY: y(station.ensure),
          yTicks: Array.from({ length: 5 }, (_, index) => ({ y: TOP + ((BOTTOM - TOP) * index) / 4, label: (max - ((max - min) * index) / 4).toFixed(2) })),
          xTicks: points.filter((_, index) => index % 48 === 0 || index === points.length - 1).map((point) => ({ x: x(point), label: point.time.slice(5, 13) })),
          peak: extreme.maxTime ? { x: x({ time: extreme.maxTime }), y: y(extreme.max) } : null,
          peakLabel: extreme.maxTime,
        }
      },
    },
    template: `
      <div class="fw-chart-box fwf-chart-box">
        <svg v-if="model" viewBox="0 0 640 190" role="img" :aria-label="station.name + '水位过程线，含实测、预报及警戒保证水位'">
          <g v-for="(tick, index) in model.yTicks" :key="'y' + index">
            <line class="fwf-grid-line" x1="44" :y1="tick.y" x2="626" :y2="tick.y" />
            <text class="fwf-tick-text" x="38" :y="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
          </g>
          <line class="fwf-axis" x1="44" y1="158" x2="626" y2="158" />
          <line class="fwf-ref-warn" x1="44" :y1="model.warnY" x2="626" :y2="model.warnY" />
          <text class="fwf-tick-text" x="626" :y="model.warnY - 3" text-anchor="end">警戒 {{ station.warn.toFixed(2) }}</text>
          <line class="fwf-ref-ensure" x1="44" :y1="model.ensureY" x2="626" :y2="model.ensureY" />
          <text class="fwf-tick-text" x="626" :y="model.ensureY - 3" text-anchor="end">保证 {{ station.ensure.toFixed(2) }}</text>
          <path class="fwf-line-observed" :d="model.observed" />
          <path v-if="model.forecast" class="fwf-line-forecast" :d="model.forecast" />
          <circle v-if="model.peak" class="fwf-peak-point" :cx="model.peak.x" :cy="model.peak.y" r="3.5"><title>最高预报水位 {{ model.peakLabel }}</title></circle>
          <text v-for="(tick, index) in model.xTicks" :key="'x' + index" class="fwf-tick-text" :x="tick.x" y="174" text-anchor="middle">{{ tick.label }}</text>
        </svg>
        <a-empty v-else description="该站点暂无过程数据" />
      </div>
    `,
  }

  global.FieldForecastChart = FieldForecastChart
})(window)
