/**
 * 现场工作模块：共用示意数据与工具。
 * 说明：本文件数据均为原型示意数据，不代表真实监测或业务数据；
 *      引用对象名称与工程档案、监测绑定等页面保持同一口径。
 */
;(function () {
  // 余姚市乡镇街道目录（与项目行政区划档案一致，19 条）
  const townships = [
    '梨洲街道', '凤山街道', '兰江街道', '阳明街道', '低塘街道', '朗霞街道',
    '黄家埠镇', '小曹娥镇', '泗门镇', '马渚镇', '丈亭镇', '三七市镇',
    '河姆渡镇', '大隐镇', '陆埠镇', '梁弄镇', '大岚镇', '四明山镇', '鹿亭乡',
  ]

  // 工程与测站字典：名称取自工程档案 / 监测绑定 / 空间档案页
  const reservoirs = ['四明湖水库', '梁辉水库', '陆埠水库', '双溪口水库']
  const gates = ['蜀山大闸', '牟山湖闸', '丈亭闸']
  const pumps = ['梁辉泵站', '城区泵站', '泗门泵站']
  const rivers = ['姚江干流', '梁辉溪', '慈江']
  const stations = [
    '四明湖水库坝前站', '梁辉水库入库站', '东排闸上水位站',
    '牟山湖雨量站', '丈亭闸闸位站', '丈亭水位站', '姚江上游水位站',
  ]

  function pad(value) {
    return String(value).padStart(2, '0')
  }

  /** Date → YYYY-MM-DD HH:mm */
  function stamp(date) {
    const d = date || new Date()
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
    )
  }

  function nowStamp() {
    return stamp(new Date())
  }

  /** 两个时间文本之间的时长（小时，保留 1 位小数） */
  function hoursBetween(startText, endText) {
    const start = new Date(String(startText || '').replace(/-/g, '/')).getTime()
    const end = endText ? new Date(String(endText).replace(/-/g, '/')).getTime() : Date.now()
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
    return Math.round((end - start) / 36e5 * 10) / 10
  }

  function options(list) {
    return (list || []).map((item) => ({ label: item, value: item }))
  }

  /**
   * 窄屏（≤768）监听：抽屉宽度、表格列裁剪等按端内既有写法使用。
   * 页面通过 mixins: [FieldWorkData.narrowMixin] 引入。
   */
  const narrowMixin = {
    data() {
      return { isNarrow: typeof window !== 'undefined' && window.innerWidth <= 768 }
    },
    mounted() {
      this._fwOnResize = () => {
        this.isNarrow = window.innerWidth <= 768
      }
      window.addEventListener('resize', this._fwOnResize)
    },
    beforeUnmount() {
      if (this._fwOnResize) window.removeEventListener('resize', this._fwOnResize)
    },
  }

  window.FieldWorkData = {
    townships,
    reservoirs,
    gates,
    pumps,
    rivers,
    stations,
    townshipOptions: options(townships),
    reservoirOptions: options(reservoirs),
    gateOptions: options(gates),
    pumpOptions: options(pumps),
    stationOptions: options(stations),
    pad,
    stamp,
    nowStamp,
    hoursBetween,
    options,
    narrowMixin,
  }
})()
