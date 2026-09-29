import '../index.css'
import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getSupabase, isOAuthProviderEnabled, isSupabaseConfigured } from '../services/supabase'
import { authApi } from '../services/api'

import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Loader2,
  Sparkles,
  Phone,
  X,
} from 'lucide-react'

const PROVIDER_LABELS = {
  google: 'Gmail',
  discord: 'Discord',
}

const isValidIdentifier = (value) => {
  const identifier = String(value || '').trim()
  if (!identifier) return false
  if (identifier.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(identifier)
  return identifier.length >= 3
}

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim())

const getErrorMessage = (error) => {
  if (typeof error === 'string') return error
  return error?.response?.data?.message
    || error?.response?.data?.error
    || error?.message
    || ''
}

const normalizeAuthError = (error, provider = '', context = 'login') => {
  const rawMessage = getErrorMessage(error)
  const message = rawMessage.toLowerCase()
  const status = error?.response?.status
  const providerLabel = PROVIDER_LABELS[provider] || provider || 'social'
  const noResponse = !error?.response && (
    Boolean(error?.request)
    || message.includes('network error')
    || message.includes('failed to fetch')
    || message.includes('econnrefused')
  )

  if (context === 'forgot') {
    if (noResponse) return 'The password reset server cannot be reached. Make sure Novarix is running and try again.'
    if (status >= 500) return 'The server is temporarily unavailable. Please try the password reset again later.'
    return 'Password reset failed. Check your email address and try again.'
  }

  const supabaseMissing = /supabase.*(belum|not configured|tidak tersedia)|social login belum|vite_supabase|client supabase/.test(message)
  const providerUnavailable = /provider.*(not enabled|disabled)|unsupported provider|provider is not enabled/.test(message)

  if (supabaseMissing) {
    return 'Social login is not configured. Use your email, username, or phone number and password.'
  }
  if (provider && providerUnavailable) {
    return `${providerLabel} login is not available yet. Use your email, username, or phone number and password.`
  }
  if (noResponse) {
    return 'The login server cannot be reached. Make sure Novarix is running and try again.'
  }
  if (status === 401 || /invalid credentials|email\/phone and password are required/.test(message)) {
    return 'The email, username, phone number, or password is incorrect.'
  }
  if (status >= 500) {
    return 'The Novarix server is temporarily unavailable. Please try again shortly.'
  }

  return 'Login failed. Check your credentials and try again.'
}

const getOAuthCallbackMessage = (code) => ({
  oauth_not_configured: 'Social login is not configured. Use your email, username, or phone number and password.',
  oauth_client_missing: 'Social login is temporarily unavailable. Please try again later.',
  oauth_no_session: 'The provider did not return a login session. Please try again.',
  oauth_sync_failed: 'Provider login succeeded, but the Novarix session could not be created. Please try again.',
}[code] || '')

const GmailIcon = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M3 18V6l9 6 9-6v12" fill="none" stroke="#EA4335" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M3 6l5.5 3.7" fill="none" stroke="#FBBC04" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M21 6l-5.5 3.7" fill="none" stroke="#34A853" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M3 18V6" fill="none" stroke="#4285F4" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
)

const DiscordIcon = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="currentColor" d="M19.54 5.32A16.1 16.1 0 0 0 15.6 4l-.48.98a14.3 14.3 0 0 0-4.24 0L10.4 4a16.2 16.2 0 0 0-3.95 1.32C3.95 8.96 3.27 12.5 3.61 15.99a16.3 16.3 0 0 0 4.86 2.48l1.18-1.6c-.65-.24-1.27-.54-1.85-.9l.45-.35c3.57 1.67 7.44 1.67 10.97 0l.45.35c-.58.37-1.2.67-1.85.91l1.18 1.6a16.3 16.3 0 0 0 4.86-2.49c.4-4.05-.69-7.56-4.32-10.67ZM9.74 14.05c-1.07 0-1.95-.98-1.95-2.18s.86-2.19 1.95-2.19 1.96.98 1.95 2.19c0 1.2-.86 2.18-1.95 2.18Zm4.52 0c-1.08 0-1.95-.98-1.95-2.18s.86-2.19 1.95-2.19 1.95.98 1.95 2.19c0 1.2-.86 2.18-1.95 2.18Z"/>
  </svg>
)

const nativeOAuthLogin = async (provider, { onError, onSuccess, onLoading }) => {
  onLoading?.(true)
  try {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase is not configured.')
    }

    const supabase = getSupabase()
    if (!supabase || typeof supabase.auth?.signInWithOAuth !== 'function') {
      throw new Error('The Supabase client is unavailable.')
    }

    const normalizedProvider = String(provider).toLowerCase()
    if (!Object.prototype.hasOwnProperty.call(PROVIDER_LABELS, normalizedProvider)) {
      throw new Error(`Provider ${provider} is not supported.`)
    }
    if (!isOAuthProviderEnabled(normalizedProvider)) {
      throw new Error('OAuth provider is not enabled')
    }

    // Use a dedicated callback so PKCE exchange and backend session sync have
    // one deterministic entry point before protected-route evaluation.
    const redirectTo = typeof window === 'undefined'
      ? '/auth/callback'
      : `${window.location.origin}/auth/callback`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: normalizedProvider,
      options: {
        redirectTo,
        queryParams: normalizedProvider === 'google'
          ? { access_type: 'offline', prompt: 'consent' }
          : undefined,
      },
    })

    if (error) throw error
    onSuccess?.(`Redirecting to ${PROVIDER_LABELS[normalizedProvider]} authentication...`)
  } catch (error) {
    onError?.(error)
  } finally {
    onLoading?.(false)
  }
}

const Login = () => {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [socialLoading, setSocialLoading] = useState('')
  const identifierInputRef = useRef(null)

  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotMessage, setForgotMessage] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotError, setForgotError] = useState('')

  const { login } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!forgotOpen) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setForgotOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [forgotOpen])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const callbackMessage = getOAuthCallbackMessage(params.get('error'))
    if (callbackMessage) {
      setError(callbackMessage)
      params.delete('error')
      window.history.replaceState({}, document.title, `${window.location.pathname}${params.toString() ? `?${params}` : ''}`)
    }
  }, [])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setInfo('')

    if (!isValidIdentifier(identifier)) {
      setError('Enter a valid email address, username, or phone number.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setLoading(true)
    try {
      await login({
        identifier: identifier.trim(),
        password,
        rememberMe: true,
      })
      navigate('/dashboard', { replace: true })
    } catch (loginError) {
      setError(normalizeAuthError(loginError))
    } finally {
      setLoading(false)
    }
  }

  const handleSocialClick = async (provider) => {
    setError('')
    setInfo('')
    setSocialLoading(provider)

    try {
      await nativeOAuthLogin(provider, {
        onLoading: (isLoading) => setSocialLoading(isLoading ? provider : ''),
        onError: (oauthError) => setError(normalizeAuthError(oauthError, provider)),
        onSuccess: setInfo,
      })
    } catch (oauthError) {
      setError(normalizeAuthError(oauthError, provider))
      setSocialLoading('')
    }
  }

  const handleGoogleLogin = async () => {
    await handleSocialClick('google')
  }

  const focusPhoneLogin = () => {
    setError('')
    setInfo('Enter your phone number and password to sign in.')
    identifierInputRef.current?.focus()
  }

  const openForgotPassword = () => {
    setForgotOpen(true)
    setForgotEmail(identifier.includes('@') ? identifier.trim() : '')
    setForgotMessage('')
    setForgotError('')
  }

  const handleForgotSubmit = async (event) => {
    event.preventDefault()
    setForgotError('')
    setForgotMessage('')

    if (!isValidEmail(forgotEmail)) {
      setForgotError('Enter a valid email address.')
      return
    }

    setForgotLoading(true)
    try {
      const response = await authApi.forgotPassword(forgotEmail.trim())
      setForgotMessage(response.data?.message || 'If the account exists, a password reset link will be sent to your email.')
    } catch (forgotRequestError) {
      setForgotError(normalizeAuthError(forgotRequestError, '', 'forgot'))
    } finally {
      setForgotLoading(false)
    }
  }

  return (
    <div className="login-shell">
      <main className="login-card login-card-enter" aria-labelledby="login-title">
        <header className="flex flex-col items-center text-center">
          <div className="login-brand-icon-wrap" aria-hidden="true">
            <div className="login-brand-icon-glow" />
            <div className="login-brand-icon login-gradient-bg">
              <Sparkles className="h-9 w-9 text-white" />
              <Sparkles className="absolute -right-1 -top-1 h-4 w-4 text-white" />
            </div>
          </div>
          <h1 id="login-title" className="login-title login-gradient-text login-gradient-animated">Novarix</h1>
          <p className="login-subtitle">Welcome to social media Novarix</p>
        </header>

        {error ? (
          <div role="alert" className="login-alert login-card-enter">
            <AlertCircle className="login-alert-icon" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        {info ? (
          <div role="status" aria-live="polite" className="login-info login-card-enter">
            <CheckCircle2 className="login-info-icon" aria-hidden="true" />
            <p>{info}</p>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
          <InputField
            label="Email, Username, or Phone Number"
            type="text"
            name="identifier"
            Icon={Mail}
            inputRef={identifierInputRef}
            placeholder="name@gmail.com / username / +628123456789"
            value={identifier}
            onChange={(event) => {
              setIdentifier(event.target.value)
              if (error) setError('')
            }}
            autoComplete="username"
            required
            error={identifier && !isValidIdentifier(identifier) ? 'Enter a valid email, username, or phone number.' : ''}
          />

          <InputField
            label="Password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            Icon={Lock}
            placeholder="At least 6 characters"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error) setError('')
            }}
            autoComplete="current-password"
            required
            error={password && password.length < 6 ? 'Password must be at least 6 characters.' : ''}
            rightAction={(
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((visible) => !visible)}
                className="login-input-toggle"
              >
                {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
            )}
          />

          <div className="flex justify-end pt-0.5">
            <button type="button" onClick={openForgotPassword} className="login-link">
            Forgot password?
            </button>
          </div>

          <button type="submit" disabled={loading} className="login-primary-button group">
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </span>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <div className="login-divider mt-8" aria-hidden="true">
          <span />
          <strong>or continue with</strong>
          <span />
        </div>

        <div className="login-social-grid mt-7">
          <SocialButton
            label="Gmail"
            Icon={GmailIcon}
            loading={socialLoading === 'google'}
            onClick={handleGoogleLogin}
            className="login-social-gmail"
          />
          <SocialButton
            label="Discord"
            Icon={DiscordIcon}
            loading={socialLoading === 'discord'}
            onClick={() => handleSocialClick('discord')}
            className="login-social-discord"
          />
          <SocialButton
            label="Phone"
            Icon={Phone}
            onClick={focusPhoneLogin}
            className="login-social-phone"
          />
        </div>

        <p className="mt-7 text-center text-sm text-neutral-400">
          New to Novarix?{' '}
          <Link to="/register" className="login-link login-link-inline">
            Create account
          </Link>
        </p>
      </main>

      {forgotOpen ? (
        <div
          className="login-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          onMouseDown={() => setForgotOpen(false)}
        >
          <div className="login-modal" onMouseDown={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="login-modal-close"
              aria-label="Close reset password"
              onClick={() => setForgotOpen(false)}
            >
              <X className="h-[18px] w-[18px]" />
            </button>
            <h2 id="forgot-password-title" className="text-xl font-black text-white">Reset password</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-400">
              Enter your Novarix email address. If the account exists, we will send a password reset link.
            </p>

            {forgotMessage ? (
              <div role="status" aria-live="polite" className="login-info mt-5">
                <CheckCircle2 className="login-info-icon" aria-hidden="true" />
                <p>{forgotMessage}</p>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} noValidate className="mt-5 space-y-4">
                <label htmlFor="forgot-email-input" className="login-field-label">Email address</label>
                <input
                  id="forgot-email-input"
                  type="email"
                  name="forgotEmail"
                  value={forgotEmail}
                  onChange={(event) => {
                    setForgotEmail(event.target.value)
                    if (forgotError) setForgotError('')
                  }}
                  placeholder="name@gmail.com"
                  autoComplete="email"
                  required
                  aria-invalid={Boolean(forgotError)}
                  aria-describedby={forgotError ? 'forgot-email-error' : undefined}
                  className="login-input"
                />
                {forgotError ? <p id="forgot-email-error" className="login-field-error">{forgotError}</p> : null}
                <button type="submit" disabled={forgotLoading} className="login-primary-button">
                  {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  <span>{forgotLoading ? 'Sending...' : 'Send reset link'}</span>
                </button>
              </form>
            )}

            <button type="button" className="login-modal-secondary" onClick={() => setForgotOpen(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

const InputField = ({
  label,
  type,
  name,
  Icon,
  placeholder,
  value,
  onChange,
  required,
  error,
  autoComplete,
  rightAction,
  inputRef,
}) => {
  const inputId = `${name}-input`
  const errorId = `${name}-error`

  return (
    <label htmlFor={inputId} className="block">
      <span className="login-field-label">{label}</span>
      <div className={`login-input-wrap${error ? ' login-input-wrap-error' : ''}`}>
        {Icon ? <Icon className="login-input-icon" aria-hidden="true" /> : null}
        <input
          id={inputId}
          ref={inputRef}
          type={type}
          name={name}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="login-input"
        />
        {rightAction ? <div className="login-input-action">{rightAction}</div> : null}
      </div>
      {error ? <p id={errorId} className="login-field-error">{error}</p> : null}
    </label>
  )
}

const SocialButton = ({ label, Icon, onClick, loading, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={loading}
    title={`Sign in with ${label}`}
    aria-label={`Sign in with ${label}`}
    className={`login-social-button ${className}`}
  >
    {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Icon className="login-social-icon" />}
    <span>{label}</span>
  </button>
)

export default Login
