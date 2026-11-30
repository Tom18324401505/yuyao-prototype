;(function () {
  // Gallery 预览：即使已登录也停留在登录样板，避免跳转
  if (AdminAuth.isLoggedIn() && !AdminAuth.isGalleryPreview()) {
    window.location.href = 'portal-home.html'
    return
  }

  const { createApp } = Vue
  const ArcoVue = window.ArcoVue
  const t = ArcoProLocale.login
  document.title = t.pageTitle + ' - 平原防洪预报调度一体化平台'
  const DEMO_CODE = '123456'
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const CODE_COUNTDOWN = 60

  function emptyForgetForm() {
    return { email: '', code: '', password: '', confirm: '' }
  }

  function emptyRegisterForm() {
    return { userName: '', email: '', code: '', password: '', confirm: '' }
  }

  function emptyForgetErrors() {
    return { email: '', code: '', password: '', confirm: '' }
  }

  function emptyRegisterErrors() {
    return { userName: '', email: '', code: '', password: '', confirm: '' }
  }

  function hasErrors(errors) {
    return Object.keys(errors).some((key) => !!errors[key])
  }

  createApp({
    data() {
      const form = AdminAuth.resolveLoginFormDefaults()
      return {
        userName: form.userName,
        password: form.password,
        rememberPassword: form.rememberPassword,
        loginMode: 'password',
        userNameError: '',
        passwordError: '',
        loading: false,
        t,
        forgetVisible: false,
        registerVisible: false,
        forgetForm: emptyForgetForm(),
        registerForm: emptyRegisterForm(),
        forgetErrors: emptyForgetErrors(),
        registerErrors: emptyRegisterErrors(),
        forgetCountdown: 0,
        registerCountdown: 0,
        forgetCodeSent: false,
        registerCodeSent: false,
        forgetSubmitting: false,
        registerSubmitting: false,
        _forgetTimer: null,
        _registerTimer: null,
      }
    },
    computed: {
      forgetCodeBtnText() {
        if (this.forgetCountdown > 0) return `${this.forgetCountdown}S`
        return this.forgetCodeSent ? this.t.codeResend : this.t.codeSend
      },
      registerCodeBtnText() {
        if (this.registerCountdown > 0) return `${this.registerCountdown}S`
        return this.registerCodeSent ? this.t.codeResend : this.t.codeSend
      },
    },
    beforeUnmount() {
      this.clearCountdown('forget')
      this.clearCountdown('register')
    },
    methods: {
      tip(type, content) {
        if (window.ArcoVue && ArcoVue.Message) ArcoVue.Message[type](content)
      },
      handleSubmit() {
        const name = String(this.userName || '').trim()
        const pwd = String(this.password || '')
        this.userNameError = name ? '' : this.t.userNameErr
        this.passwordError = pwd ? '' : this.t.passwordErr
        if (this.userNameError || this.passwordError) return
        const cred = AdminAuth.validateCredentials(name, pwd)
        if (!cred.userNameOk) this.userNameError = this.t.userNameInvalid
        if (!cred.passwordOk) this.passwordError = this.t.passwordInvalid
        if (this.userNameError || this.passwordError) return
        this.loading = true
        setTimeout(() => {
          this.loading = false
          AdminAuth.login(
            { userName: name, password: pwd },
            this.rememberPassword
          )
          // 引导页未关闭时先进入应用引导；已关闭则直达首个有权限应用
          window.location.href = AdminAuth.resolvePostLoginUrl()
        }, 400)
      },
      onUserNameInput() {
        if (this.userNameError) this.userNameError = ''
      },
      onPasswordInput() {
        if (this.passwordError) this.passwordError = ''
      },
      onUserNameFocus() {
        if (this.userNameError) this.userNameError = ''
      },
      onPasswordFocus() {
        if (this.passwordError) this.passwordError = ''
      },
      openForget() {
        this.forgetForm = emptyForgetForm()
        this.forgetErrors = emptyForgetErrors()
        this.forgetCodeSent = false
        this.clearCountdown('forget')
        this.forgetVisible = true
      },
      closeForget() {
        this.forgetVisible = false
        this.clearCountdown('forget')
      },
      openRegister() {
        this.registerForm = emptyRegisterForm()
        this.registerErrors = emptyRegisterErrors()
        this.registerCodeSent = false
        this.clearCountdown('register')
        this.registerVisible = true
      },
      closeRegister() {
        this.registerVisible = false
        this.clearCountdown('register')
      },
      clearForgetError(field) {
        if (this.forgetErrors[field]) this.forgetErrors[field] = ''
      },
      clearRegisterError(field) {
        if (this.registerErrors[field]) this.registerErrors[field] = ''
      },
      clearCountdown(kind) {
        const timerKey = kind === 'forget' ? '_forgetTimer' : '_registerTimer'
        const countKey = kind === 'forget' ? 'forgetCountdown' : 'registerCountdown'
        if (this[timerKey]) {
          clearInterval(this[timerKey])
          this[timerKey] = null
        }
        this[countKey] = 0
      },
      startCountdown(kind) {
        const timerKey = kind === 'forget' ? '_forgetTimer' : '_registerTimer'
        const countKey = kind === 'forget' ? 'forgetCountdown' : 'registerCountdown'
        this.clearCountdown(kind)
        this[countKey] = CODE_COUNTDOWN
        this[timerKey] = setInterval(() => {
          if (this[countKey] <= 1) {
            this.clearCountdown(kind)
            return
          }
          this[countKey] -= 1
        }, 1000)
      },
      getEmailError(email) {
        const value = String(email || '').trim()
        if (!value) return this.t.emailRequired
        if (!EMAIL_RE.test(value)) return this.t.emailInvalid
        return ''
      },
      getCodeError(sent, code) {
        if (!sent) return this.t.codeSendFirst
        if (!String(code || '').trim()) return this.t.codeRequired
        if (String(code).trim() !== DEMO_CODE) return this.t.codeInvalid
        return ''
      },
      getPasswordError(password) {
        const value = String(password || '')
        if (!value) return this.t.passwordRequired
        if (value.length < 6) return this.t.passwordMin
        return ''
      },
      getConfirmError(password, confirm) {
        if (!String(confirm || '')) return this.t.passwordConfirmRequired
        if (String(password || '') !== String(confirm || '')) return this.t.passwordMismatch
        return ''
      },
      sendForgetCode() {
        if (this.forgetCountdown > 0) return
        const emailError = this.getEmailError(this.forgetForm.email)
        this.forgetErrors.email = emailError
        if (emailError) return
        this.forgetCodeSent = true
        this.clearForgetError('code')
        this.startCountdown('forget')
        this.tip('success', this.t.codeSent)
      },
      sendRegisterCode() {
        if (this.registerCountdown > 0) return
        const emailError = this.getEmailError(this.registerForm.email)
        this.registerErrors.email = emailError
        if (emailError) return
        this.registerCodeSent = true
        this.clearRegisterError('code')
        this.startCountdown('register')
        this.tip('success', this.t.codeSent)
      },
      submitForget() {
        const form = this.forgetForm
        const errors = emptyForgetErrors()
        errors.email = this.getEmailError(form.email)
        errors.code = this.getCodeError(this.forgetCodeSent, form.code)
        errors.password = this.getPasswordError(form.password)
        errors.confirm = this.getConfirmError(form.password, form.confirm)
        this.forgetErrors = errors
        if (hasErrors(errors)) return false
        this.forgetSubmitting = true
        return new Promise((resolve) => {
          setTimeout(() => {
            this.forgetSubmitting = false
            this.clearCountdown('forget')
            this.forgetVisible = false
            this.tip('success', this.t.forgetSuccess)
            resolve(true)
          }, 400)
        })
      },
      submitRegister() {
        const form = this.registerForm
        const errors = emptyRegisterErrors()
        errors.userName = String(form.userName || '').trim() ? '' : this.t.userNameRequired
        errors.email = this.getEmailError(form.email)
        errors.code = this.getCodeError(this.registerCodeSent, form.code)
        errors.password = this.getPasswordError(form.password)
        errors.confirm = this.getConfirmError(form.password, form.confirm)
        this.registerErrors = errors
        if (hasErrors(errors)) return false
        this.registerSubmitting = true
        return new Promise((resolve) => {
          setTimeout(() => {
            this.registerSubmitting = false
            this.userName = form.userName
            this.password = ''
            this.clearCountdown('register')
            this.registerVisible = false
            this.tip('success', this.t.registerSuccess)
            resolve(true)
          }, 400)
        })
      },
    },
    mounted() {
      // 会话失效或主动退出后回到登录页，给出明确提示（不静默）
      try {
        const reason = new URLSearchParams(window.location.search).get('reason')
        if (reason === 'expired') this.tip('warning', this.t.sessionExpired)
        else if (reason === 'logout') this.tip('info', this.t.sessionLogout)
      } catch (_) {
        /* ignore */
      }
    },
    template: `
      <div class="login-container login-container--cover">
        <div class="login-water-map" aria-hidden="true">
          <img src="./assets/images/yuyao-water-system.svg?v=5" alt="" />
        </div>
        <div class="login-hero">
          <div class="login-brand">
            <span class="pro-logo-mark" aria-hidden="true">
              <icon-logo class="pro-logo-mark-icon" />
            </span>
            <span class="login-brand-text">
              <span class="login-brand-name">平原防洪预报调度一体化平台</span>
              <span class="login-brand-sub">FLOOD CONTROL COMMAND</span>
            </span>
          </div>
          <div class="login-hero-body">
            <span class="login-hero-tag"><i></i>防汛值守 · 实时调度</span>
            <h1 class="login-hero-title">全域水情<br /><span>一屏掌控</span></h1>
            <p class="login-hero-desc">降雨预报、洪水演进与闸泵联调同步在线，为每一次调度决策提供依据。</p>
            <div class="login-hero-chips">
              <span>雨情预报</span>
              <span>水库调度</span>
              <span>闸泵联调</span>
            </div>
          </div>
          <footer class="login-footer pro-footer">平原防洪预报调度一体化平台 V2.1 · 统一门户原型 · 水系底图 © OpenStreetMap 贡献者</footer>
        </div>

        <div class="login-content">
          <div class="login-form-wrapper login-form-card">
            <div class="login-form-title">{{ t.title }}</div>
            <div class="login-form-sub-title">{{ t.subTitle }}</div>

            <div class="login-mode-switch" role="tablist" aria-label="登录方式">
              <button
                type="button"
                role="tab"
                class="login-mode-tab"
                :class="{ 'is-active': loginMode === 'password' }"
                :aria-selected="loginMode === 'password'"
                @click="loginMode = 'password'"
              >密码登录</button>
              <button
                type="button"
                role="tab"
                class="login-mode-tab"
                :class="{ 'is-active': loginMode === 'qr' }"
                :aria-selected="loginMode === 'qr'"
                @click="loginMode = 'qr'"
              >扫码登录</button>
            </div>

            <div v-show="loginMode === 'password'" class="login-form-fields">
              <div class="login-form-field login-form-field--user" :class="{ 'is-error': !!userNameError }" @focusin="onUserNameFocus">
                <a-input
                  v-model="userName"
                  :placeholder="t.userNamePh"
                  :error="!!userNameError"
                  allow-clear
                  @input="onUserNameInput"
                  @clear="onUserNameInput"
                  @press-enter="handleSubmit"
                >
                  <template #prefix><i class="pro-fa-icon fa-light fa-user" aria-hidden="true"></i></template>
                </a-input>
                <div v-if="userNameError" class="login-form-field-error">{{ userNameError }}</div>
              </div>
              <div class="login-form-field login-form-field--password" :class="{ 'is-error': !!passwordError }" @focusin="onPasswordFocus">
                <a-input-password
                  v-model="password"
                  :placeholder="t.passwordPh"
                  :error="!!passwordError"
                  allow-clear
                  @input="onPasswordInput"
                  @clear="onPasswordInput"
                  @press-enter="handleSubmit"
                >
                  <template #prefix><icon-lock /></template>
                </a-input-password>
                <div v-if="passwordError" class="login-form-field-error">{{ passwordError }}</div>
              </div>
              <div class="login-form-password-actions">
                <a-checkbox v-model="rememberPassword">{{ t.remember }}</a-checkbox>
                <a-typography-text type="secondary" class="login-forget" @click="openForget">{{ t.forget }}</a-typography-text>
              </div>
              <a-button type="primary" long :loading="loading" class="login-form-submit" @click="handleSubmit">{{ t.loginBtn }}</a-button>
              <a-button type="text" long class="login-form-register-btn" @click="openRegister">{{ t.register }}</a-button>
              <div class="login-form-demo-hint">
                <i class="login-form-demo-hint-icon pro-fa-icon fa-light fa-shield-halved" aria-hidden="true"></i>
                <span>{{ t.authHint }}</span>
              </div>
              <div class="login-form-demo-hint">
                <i class="login-form-demo-hint-icon pro-fa-icon fa-light fa-circle-info" aria-hidden="true"></i>
                <span>{{ t.demoAccount }}</span>
              </div>
            </div>

            <div v-show="loginMode === 'qr'" class="login-qr-panel">
              <div class="login-qr-box" aria-label="扫码登录二维码（原型占位）">
                <svg viewBox="0 0 120 120" role="presentation">
                  <defs>
                    <pattern id="loginQrNoise" width="16" height="16" patternUnits="userSpaceOnUse">
                      <rect width="16" height="16" fill="#ffffff" />
                      <rect x="1" y="1" width="5" height="5" fill="#0b1c28" />
                      <rect x="9" y="3" width="4" height="4" fill="#0b1c28" />
                      <rect x="3" y="9" width="4" height="4" fill="#0b1c28" />
                      <rect x="10" y="10" width="5" height="5" fill="#0b1c28" />
                    </pattern>
                  </defs>
                  <rect width="120" height="120" fill="#ffffff" />
                  <rect x="4" y="4" width="112" height="112" fill="url(#loginQrNoise)" />
                  <g fill="#0b1c28">
                    <rect x="12" y="12" width="26" height="26" rx="3" />
                    <rect x="82" y="12" width="26" height="26" rx="3" />
                    <rect x="12" y="82" width="26" height="26" rx="3" />
                  </g>
                  <g fill="#ffffff">
                    <rect x="17" y="17" width="16" height="16" rx="2" />
                    <rect x="87" y="17" width="16" height="16" rx="2" />
                    <rect x="17" y="87" width="16" height="16" rx="2" />
                  </g>
                  <g fill="#0b1c28">
                    <rect x="21" y="21" width="8" height="8" rx="1" />
                    <rect x="91" y="21" width="8" height="8" rx="1" />
                    <rect x="21" y="91" width="8" height="8" rx="1" />
                  </g>
                </svg>
              </div>
              <p class="login-qr-title">请使用移动端扫码登录</p>
              <p class="login-qr-desc">原型演示：扫码登录暂未接入，请使用密码登录</p>
            </div>
          </div>
        </div>

        <a-modal
          :visible="forgetVisible"
          :title="t.forgetTitle"
          title-align="start"
          :width="420"
          unmount-on-close
          :ok-text="t.forgetSubmit"
          :cancel-text="t.cancel"
          :ok-loading="forgetSubmitting"
          :on-before-ok="submitForget"
          @cancel="closeForget"
        >
          <a-form :model="forgetForm" layout="vertical" class="login-auth-form">
            <a-form-item
              :label="t.email"
              required
              :validate-status="forgetErrors.email ? 'error' : undefined"
              :help="forgetErrors.email || undefined"
              @focusin="clearForgetError('email')"
            >
              <a-input
                v-model="forgetForm.email"
                :placeholder="t.emailPh"
                :error="!!forgetErrors.email"
                allow-clear
                @input="clearForgetError('email')"
                @clear="clearForgetError('email')"
              />
            </a-form-item>
            <a-form-item
              :label="t.code"
              required
              :validate-status="forgetErrors.code ? 'error' : undefined"
              :help="forgetErrors.code || undefined"
            >
              <div class="login-auth-code" :class="{ 'is-error': !!forgetErrors.code }" @focusin="clearForgetError('code')">
                <a-input
                  v-model="forgetForm.code"
                  :placeholder="t.codePh"
                  allow-clear
                  maxlength="6"
                  @input="clearForgetError('code')"
                  @clear="clearForgetError('code')"
                />
                <a-button type="text" :disabled="forgetCountdown > 0" @click="sendForgetCode">{{ forgetCodeBtnText }}</a-button>
              </div>
            </a-form-item>
            <a-form-item
              :label="t.newPassword"
              required
              :validate-status="forgetErrors.password ? 'error' : undefined"
              :help="forgetErrors.password || undefined"
              @focusin="clearForgetError('password')"
            >
              <a-input-password
                v-model="forgetForm.password"
                :placeholder="t.newPasswordPh"
                :error="!!forgetErrors.password"
                allow-clear
                @input="clearForgetError('password')"
                @clear="clearForgetError('password')"
              />
            </a-form-item>
            <a-form-item
              :label="t.passwordConfirm"
              required
              :validate-status="forgetErrors.confirm ? 'error' : undefined"
              :help="forgetErrors.confirm || undefined"
              @focusin="clearForgetError('confirm')"
            >
              <a-input-password
                v-model="forgetForm.confirm"
                :placeholder="t.passwordConfirmRequired"
                :error="!!forgetErrors.confirm"
                allow-clear
                @input="clearForgetError('confirm')"
                @clear="clearForgetError('confirm')"
              />
            </a-form-item>
          </a-form>
        </a-modal>

        <a-modal
          :visible="registerVisible"
          :title="t.registerTitle"
          title-align="start"
          :width="420"
          unmount-on-close
          :ok-text="t.registerSubmit"
          :cancel-text="t.cancel"
          :ok-loading="registerSubmitting"
          :on-before-ok="submitRegister"
          @cancel="closeRegister"
        >
          <a-form :model="registerForm" layout="vertical" class="login-auth-form">
            <a-form-item
              :label="t.userName"
              required
              :validate-status="registerErrors.userName ? 'error' : undefined"
              :help="registerErrors.userName || undefined"
              @focusin="clearRegisterError('userName')"
            >
              <a-input
                v-model="registerForm.userName"
                :placeholder="t.registerUserNamePh"
                :error="!!registerErrors.userName"
                allow-clear
                @input="clearRegisterError('userName')"
                @clear="clearRegisterError('userName')"
              />
            </a-form-item>
            <a-form-item
              :label="t.email"
              required
              :validate-status="registerErrors.email ? 'error' : undefined"
              :help="registerErrors.email || undefined"
              @focusin="clearRegisterError('email')"
            >
              <a-input
                v-model="registerForm.email"
                :placeholder="t.emailPh"
                :error="!!registerErrors.email"
                allow-clear
                @input="clearRegisterError('email')"
                @clear="clearRegisterError('email')"
              />
            </a-form-item>
            <a-form-item
              :label="t.code"
              required
              :validate-status="registerErrors.code ? 'error' : undefined"
              :help="registerErrors.code || undefined"
            >
              <div class="login-auth-code" :class="{ 'is-error': !!registerErrors.code }" @focusin="clearRegisterError('code')">
                <a-input
                  v-model="registerForm.code"
                  :placeholder="t.codePh"
                  allow-clear
                  maxlength="6"
                  @input="clearRegisterError('code')"
                  @clear="clearRegisterError('code')"
                />
                <a-button type="text" :disabled="registerCountdown > 0" @click="sendRegisterCode">{{ registerCodeBtnText }}</a-button>
              </div>
            </a-form-item>
            <a-form-item
              :label="t.password"
              required
              :validate-status="registerErrors.password ? 'error' : undefined"
              :help="registerErrors.password || undefined"
              @focusin="clearRegisterError('password')"
            >
              <a-input-password
                v-model="registerForm.password"
                :placeholder="t.registerPasswordPh"
                :error="!!registerErrors.password"
                allow-clear
                @input="clearRegisterError('password')"
                @clear="clearRegisterError('password')"
              />
            </a-form-item>
            <a-form-item
              :label="t.passwordConfirm"
              required
              :validate-status="registerErrors.confirm ? 'error' : undefined"
              :help="registerErrors.confirm || undefined"
              @focusin="clearRegisterError('confirm')"
            >
              <a-input-password
                v-model="registerForm.confirm"
                :placeholder="t.passwordConfirmRequired"
                :error="!!registerErrors.confirm"
                allow-clear
                @input="clearRegisterError('confirm')"
                @clear="clearRegisterError('confirm')"
              />
            </a-form-item>
          </a-form>
        </a-modal>
      </div>
    `,
  })
    .use(ArcoVue)
    .use(window.ArcoVueIcon)
    .mount('#app')

  // 登录页固定深色版式（不随后台明暗模式切换），弹窗一并沿用深色令牌
  document.body.classList.add('login-dark')
})()
