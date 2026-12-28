window.AdminAuth = {
  DEMO_USERNAME: 'admin',
  DEMO_PASSWORD: '123456',
  /** 登录后引导页开关；关闭后直接进入首个有权限应用 */
  GUIDE_DISMISSED_KEY: 'arco-pro-guide-dismissed',
  /** 按授权顺序排列的应用入口（无 PortalSystemStore 时的静态回退） */
  AUTHORIZED_APPS: [
    { key: 'business', name: '业务后台', href: './dashboard.html' },
    { key: 'twin-screen', name: '防洪调度大屏', href: '../大屏/态势总览/index.html' },
    { key: 'knowledge', name: '水利知识平台', href: './kb-dashboard.html' },
  ],
  isGuideEnabled() {
    return localStorage.getItem(this.GUIDE_DISMISSED_KEY) === '0'
  },
  setGuideDismissed(dismissed) {
    if (dismissed) localStorage.setItem(this.GUIDE_DISMISSED_KEY, '1')
    else localStorage.setItem(this.GUIDE_DISMISSED_KEY, '0')
  },
  /** 仅返回：已授权 + 已配置 + 有跳转地址的应用（无权限入口不出现） */
  getAuthorizedApps() {
    const store = window.PortalSystemStore
    if (store && typeof store.listApps === 'function') {
      const userId = store.currentUserId()
      return store
        .listApps()
        .filter(
          (app) =>
            app.enabled !== false &&
            app.configured &&
            app.href &&
            store.isUserAuthorized(app.key, userId)
        )
        .map((app) => ({
          key: app.key,
          name: app.name,
          href: app.href,
        }))
    }
    return (this.AUTHORIZED_APPS || []).map((app) => ({ ...app }))
  },
  getFirstAuthorizedApp() {
    const first = this.getAuthorizedApps()[0]
    return first && first.href ? first.href : './portal-home.html'
  },
  getBusinessAppUrl() {
    const apps = this.getAuthorizedApps()
    const biz = apps.find((app) => app && app.key === 'business' && app.href)
    return (biz && biz.href) || this.getFirstAuthorizedApp()
  },
  resolvePostLoginUrl() {
    const apps = this.getAuthorizedApps()
    // 0/1 个有权应用：不进引导页，直接进入（0 个落到门户首页）
    if (apps.length <= 1) return this.getFirstAuthorizedApp()
    return this.isGuideEnabled() ? './portal-guide.html' : this.getBusinessAppUrl()
  },
  /** Gallery 预览（缩略 / 弹窗 / srcdoc），不受真实登录态影响 */
  isGalleryPreview() {
    try {
      if (window.__GALLERY_ADMIN_PREVIEW__) return true
      if (new URLSearchParams(window.location.search).get('galleryPreview') === '1') {
        return true
      }
    } catch (_) {
      /* ignore */
    }
    return false
  },
  isLoggedIn() {
    return (
      localStorage.getItem('arco-pro-user-status') === 'login' ||
      sessionStorage.getItem('arco-pro-user-status') === 'login'
    )
  },
  requireAuth() {
    // Gallery 缩略 iframe：?galleryPreview=1 跳过登录（仅预览，非交付）
    if (this.isGalleryPreview()) return true
    if (!this.isLoggedIn()) {
      window.location.href = 'login-cover.html?reason=expired'
      return false
    }
    return true
  },
  validateCredentials(userName, password) {
    const name = String(userName || '').trim()
    const pwd = String(password || '')
    return {
      userNameOk: name === this.DEMO_USERNAME,
      passwordOk: pwd === this.DEMO_PASSWORD,
    }
  },
  login(params, remember) {
    if (remember && params) {
      localStorage.setItem('arco-pro-login-params', JSON.stringify(params))
    } else {
      localStorage.removeItem('arco-pro-login-params')
    }
    localStorage.setItem('arco-pro-user-status', 'login')
    sessionStorage.setItem('arco-pro-user-status', 'login')
  },
  logout() {
    localStorage.removeItem('arco-pro-user-status')
    sessionStorage.removeItem('arco-pro-user-status')
    if (window.ArcoProTabBar && typeof ArcoProTabBar.reset === 'function') {
      ArcoProTabBar.reset()
    }
    window.location.href = 'login-cover.html?reason=logout'
  },
  getLoginParams() {
    try {
      return JSON.parse(localStorage.getItem('arco-pro-login-params') || 'null')
    } catch {
      return null
    }
  },
  resolveLoginFormDefaults() {
    const saved = this.getLoginParams()
    if (
      saved &&
      String(saved.userName || '').trim() &&
      String(saved.password || '')
    ) {
      return {
        userName: String(saved.userName),
        password: String(saved.password),
        rememberPassword: true,
      }
    }
    return {
      userName: this.DEMO_USERNAME,
      password: this.DEMO_PASSWORD,
      rememberPassword: true,
    }
  },
  getUserInfo() {
    const defaults = {
      name: '王立群',
      account: 'wangliqun',
      email: 'wanglq@company.com',
      role: '系统管理员',
      department: '调度运行科',
    }
    try {
      const saved = JSON.parse(localStorage.getItem('arco-pro-user-info') || 'null')
      if (saved && typeof saved === 'object' && saved.name) {
        return { ...defaults, ...saved }
      }
    } catch (_) {
      /* ignore */
    }
    return { ...defaults }
  },
  setUserInfo(info) {
    const next = { ...this.getUserInfo(), ...(info || {}) }
    localStorage.setItem('arco-pro-user-info', JSON.stringify(next))
    return next
  },
}

