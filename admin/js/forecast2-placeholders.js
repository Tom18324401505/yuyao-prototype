/**
 * 预报调度 2.0 其余 5 个一级菜单的导航承载页（按设计顺序接续深化，确保 2.0 菜单全量零 404）
 */
;(function () {
  const META = {
    'forecast2/watch': {
      title: '滚动预报值守台',
      badge: '预报调度 2.0 · 待接续深化',
      desc: '聚焦 24h 自动基线盯防、实测偏差告警、自动滚动策略配置及「多期预报演变趋势对照」，与「现场工作 > 预警发布」严格分离；支持一键转入专家模式。',
      sources: ['洪水场次（FieldTyphoonStore）', '预报调度 2.0 自动基线成果', '实时遥测水位偏差'],
      nextLinks: [
        { label: '前往预报调度任务', href: './forecast2-tasks.html', type: 'primary' },
        { label: '一键转专家模式', href: './forecast2-quick.html?mode=expert&action=optimize&task=T-20260810-1800&run=AUTO-1800' },
        { label: '查看最新基线成果', href: './forecast2-diagnosis.html?task=T-20260810-1800&run=AUTO-1800' },
      ],
    },
    'forecast2/decision': {
      title: '方案比选',
      badge: '预报调度 2.0 · 待接续深化',
      desc: '承接已锁定送审的正式方案，执行同条件比选、「正算①→反算→正算②」对比、堤防安全超高权衡及人工最终定案，定案后直转调度令管理或沉淀至调度预案库。',
      sources: ['预报调度 2.0 已锁定方案', '成果管理 > 调度预案库'],
      nextLinks: [
        { label: '前往预报调度任务查看入池版本', href: './forecast2-tasks.html', type: 'primary' },
        { label: '前往方案制作（专家模式）', href: './forecast2-quick.html?mode=expert&action=optimize&task=T-20260810-1800&run=V1-PRE80' },
        { label: '前往预报调度一体化', href: './forecast2-diagnosis.html?task=T-20260810-1800&run=V1-PRE80' },
      ],
    },
    'forecast2/orders': {
      title: '调令管理',
      badge: '预报调度 2.0 · 无审批纯记录',
      desc: '无繁琐审批流程，专注登记和追踪由外部单位下发、并关联本系统方案比选调度建议单的正式调度令；台风突变时支持按生效时刻新立滚动变更令接替旧令，不造成应急死锁。',
      sources: ['方案比选（调度建议单）', '洪水场次（FieldTyphoonStore）'],
      nextLinks: [
        { label: '查看推荐方案成果', href: './forecast2-diagnosis.html?task=T-20260810-1800&run=V1-PRE80', type: 'primary' },
        { label: '返回预报调度任务', href: './forecast2-tasks.html' },
      ],
    },
    'forecast2/records': {
      title: '工程调度记录',
      badge: '预报调度 2.0 · 水库/水闸/泵站',
      desc: '按水库、水闸、泵站三大工程分类记录与同步现场实际调度工情（启闭时间、孔数开度、开机台数、实测出流/强排流量），并与调度令要求值做实况偏差对比。',
      sources: ['流域工程底座（EngineeringArchive）', '调度令管理', 'SCADA 实际工情'],
      nextLinks: [
        { label: '查看现有工程调度页面（1.0）', href: './field-project-dispatch.html' },
        { label: '返回预报调度任务', href: './forecast2-tasks.html', type: 'primary' },
      ],
    },
    'forecast2/replay': {
      title: '洪后复盘',
      badge: '预报调度 2.0 · 战后复盘与典型库反哺',
      desc: '按场次筛选已归档预报调度任务，结合同期实测水雨工情、视频与调度操作记录开展复盘和国标精度评定；支持战后调参双分支（策略优化回流决策对比 / 模型参数率定建议单）、生成典型洪水/暴雨及关联洪后复盘报告。',
      sources: ['洪水场次（FieldTyphoonStore）', '调度令与工程调度记录', '成果管理 > 典型洪水/典型暴雨/调度预案库'],
      nextLinks: [
        { label: '打开方案制作开展反演试算', href: './forecast2-quick.html?mode=expert&action=optimize&task=T-20260810-1800&run=V1-PRE80', type: 'primary' },
        { label: '前往预报调度任务', href: './forecast2-tasks.html' },
      ],
    },
  }

  window.mountForecast2Placeholder = function (pageKey) {
    const info = META[pageKey] || META['forecast2/watch']
    const Comp = {
      name: 'Forecast2PlaceholderPage',
      data() {
        const state = window.Forecast2Store ? Forecast2Store.loadState() : { tasks: [] }
        return {
          info,
          taskCount: state.tasks.length,
          pinnedCount: state.tasks.reduce((s, t) => s + (t.runs || []).filter((r) => r.pinned).length, 0),
        }
      },
      methods: {
        go(href) { location.href = href },
      },
      template: `
        <div class="f2-page">
          <a-card class="general-card pro-page-card">
            <div class="pro-toolbar" style="margin-bottom:14px;">
              <div class="pro-toolbar-main">
                <h2 class="pro-menu-title">{{ info.title }}</h2>
                <a-tag color="arcoblue">{{ info.badge }}</a-tag>
              </div>
              <div class="pro-toolbar-right">
                <a-button v-for="btn in info.nextLinks" :key="btn.href" :type="btn.type || 'secondary'" @click="go(btn.href)">
                  {{ btn.label }}
                </a-button>
              </div>
            </div>
            <a-alert type="info" :closable="false" style="margin-bottom:14px;">{{ info.desc }}</a-alert>
            <a-descriptions :column="2" bordered>
              <a-descriptions-item label="复用现有数据源">{{ info.sources.join(' · ') }}</a-descriptions-item>
              <a-descriptions-item label="当前活跃任务 / 已锁定方案">{{ taskCount }} 个任务 / {{ pinnedCount }} 个已纳入决策方案</a-descriptions-item>
              <a-descriptions-item label="覆盖范围">余姚流域骨干水库群、姚江一维河网、堤防险工分段与感潮闸泵</a-descriptions-item>
            </a-descriptions>
          </a-card>
        </div>
      `,
    }
    mountProPage({ pageKey, title: info.title, pageComponent: Comp, breadcrumb: true })
  }
})()
