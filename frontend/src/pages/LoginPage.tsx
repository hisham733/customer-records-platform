import { ArrowLeft, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import Logo from '../components/ui/Logo'
import { useAuth } from '../lib/auth'
import { errorMessage } from '../lib/errorMessages'
import { useSettings } from '../lib/settings'
import { Button, Field, Input } from '../v2/kit'

interface LocationState {
  from?: string
}

const highlights = [
  ['٠١', 'صلاحيات محددة لكل موظف'],
  ['٠٢', 'أرشفة المستندات والبحث السريع'],
  ['٠٣', 'سجل نشاط لكل إجراء'],
] as const

const headlinePhrases = ['وقرارات أسرع.', 'وأرشفة أدق.', 'وسجل أوضح.'] as const

const hairlinePattern = {
  backgroundImage:
    'repeating-linear-gradient(135deg, rgba(198,161,91,0.06) 0px, rgba(198,161,91,0.06) 1px, transparent 1px, transparent 16px)',
} as const

export default function LoginPage() {
  const { user, loading, login } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [phraseIndex, setPhraseIndex] = useState(0)

  const requestedDestination = (location.state as LocationState | null)?.from

  const destination =
    requestedDestination?.startsWith('/') && !requestedDestination.startsWith('//')
      ? requestedDestination
      : '/'

  useEffect(() => {
    if (!loading && user) {
      navigate(user.must_change_password ? '/change-password' : destination, {
        replace: true,
      })
    }
  }, [loading, user, navigate, destination])

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    const timer = window.setInterval(() => {
      setPhraseIndex((current) => (current + 1) % headlinePhrases.length)
    }, 4200)

    return () => window.clearInterval(timer)
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    setBusy(true)
    setMessage(null)

    try {
      const next = await login(username, password)

      navigate(next.must_change_password ? '/change-password' : destination, {
        replace: true,
      })
    } catch (error) {
      setMessage(
        errorMessage(error, 'تعذر تسجيل الدخول. تحقق من الاتصال وحاول مرة أخرى.'),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main
      dir="rtl"
      className="flex min-h-dvh flex-col bg-[#0B2239] text-v2-ink lg:grid lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:bg-v2-page"
    >
      <header className="relative overflow-hidden px-6 pb-20 pt-10 text-[#EAF1F7] lg:hidden">
        <div
          aria-hidden="true"
          className="login-pan pointer-events-none absolute inset-0"
          style={hairlinePattern}
        />
        <div
          aria-hidden="true"
          className="login-spin pointer-events-none absolute -top-24 -left-20 h-[260px] w-[260px] rounded-full border border-dashed border-[#C6A15B]/25"
        />
        <div
          aria-hidden="true"
          className="login-spin-reverse pointer-events-none absolute -top-12 -left-8 h-[170px] w-[170px] rounded-full border border-dashed border-[#C6A15B]/15"
        />

        <div className="relative">
          <div className="login-rise flex items-center gap-3">
            <Logo size="md" />
            <span className="font-serif text-lg font-bold text-[#EAF1F7]">
              {settings.app_name}
            </span>
          </div>

          <p
            className="login-rise mt-8 font-serif text-[26px] font-bold leading-[1.7]"
            style={{ animationDelay: '120ms' }}
          >
            سجلّات دقيقة، وصول آمن،
            <br />
            <span key={phraseIndex} className="login-phrase inline-block text-[#D9B66F]">
              {headlinePhrases[phraseIndex]}
            </span>
          </p>
        </div>
      </header>

      <section className="login-sheet relative -mt-10 flex flex-1 flex-col rounded-t-[28px] bg-v2-page px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 sm:px-10 lg:mt-0 lg:min-h-dvh lg:flex-none lg:rounded-none lg:px-12 lg:pb-10 lg:pt-10 xl:px-14">
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center">
          <span
            aria-hidden="true"
            className="mx-auto mb-8 block h-1 w-10 rounded-full bg-v2-line lg:hidden"
          />

          <div className="login-rise hidden lg:block">
            <Logo size="md" showText />
          </div>

          <span
            aria-hidden="true"
            className="login-rule hidden h-px w-10 bg-v2-brass lg:mt-10 lg:block"
          />

          <h1
            className="login-rise mt-2 font-serif text-3xl font-bold tracking-tight text-v2-ink lg:mt-5"
            style={{ animationDelay: '120ms' }}
          >
            تسجيل الدخول
          </h1>

          <p
            className="login-rise mt-2 text-sm leading-7 text-v2-ink-2"
            style={{ animationDelay: '180ms' }}
          >
            أدخل بيانات حسابك للوصول إلى سجلات العملاء والمستندات.
          </p>

          <form onSubmit={(event) => void handleSubmit(event)} className="mt-8 space-y-5">
            <div className="login-rise" style={{ animationDelay: '260ms' }}>
              <Field label="اسم المستخدم" htmlFor="username">
                <Input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  autoFocus
                />
              </Field>
            </div>

            <div className="login-rise space-y-1.5" style={{ animationDelay: '340ms' }}>
              <div className="flex items-baseline justify-between gap-3">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-v2-ink-2"
                >
                  كلمة المرور
                </label>
                <span className="text-[11px] text-v2-ink-3">
                  نسيت كلمة المرور؟ تواصل مع مدير النظام
                </span>
              </div>

              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyUp={(event) => setCapsLock(event.getModifierState?.('CapsLock') ?? false)}
                  onKeyDown={(event) => setCapsLock(event.getModifierState?.('CapsLock') ?? false)}
                  autoComplete="current-password"
                  required
                  className="pe-11"
                />

                <button
                  type="button"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute end-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-v2-ink-3 transition-colors hover:bg-v2-muted hover:text-v2-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-v2-action/40"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>

              {capsLock && (
                <p className="text-[11px] font-medium text-v2-warning">
                  مفتاح Caps Lock مفعّل - قد تتغير حساسية الأحرف.
                </p>
              )}
            </div>

            {message && (
              <p
                role="alert"
                className="rounded-lg border border-v2-danger/25 bg-v2-danger/10 px-3 py-2 text-sm text-v2-danger"
              >
                {message}
              </p>
            )}

            <div className="login-rise" style={{ animationDelay: '420ms' }}>
              <Button type="submit" size="lg" fullWidth loading={busy}>
                {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
                {!busy && <ArrowLeft className="h-4 w-4" />}
              </Button>
            </div>
          </form>
        </div>

        <p
          className="login-rise mx-auto mt-10 flex w-full max-w-[380px] items-center gap-2 text-[11px] text-v2-ink-3"
          style={{ animationDelay: '340ms' }}
        >
          <LockKeyhole className="h-3.5 w-3.5 shrink-0" />
          متاح داخل شبكة المكتب أو عبر الاتصال المشفّر.
        </p>
      </section>

      <aside className="relative hidden overflow-hidden bg-[#0B2239] text-[#EAF1F7] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          aria-hidden="true"
          className="login-pan pointer-events-none absolute inset-0"
          style={hairlinePattern}
        />
        <div
          aria-hidden="true"
          className="login-spin pointer-events-none absolute -bottom-32 -left-32 h-[420px] w-[420px] rounded-full border border-dashed border-[#C6A15B]/25"
        />
        <div
          aria-hidden="true"
          className="login-spin-reverse pointer-events-none absolute -bottom-24 -left-24 h-[300px] w-[300px] rounded-full border border-dashed border-[#C6A15B]/15"
        />
        <div
          aria-hidden="true"
          className="login-line absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C6A15B]/60 to-transparent"
        />

        <div className="relative">
          <p className="login-rise flex items-center gap-3 text-[11px] font-semibold tracking-[0.18em] text-[#C6A15B]">
            <span aria-hidden="true" className="login-pulse h-1.5 w-1.5 rounded-full bg-[#C6A15B]" />
            سجل العملاء · إدارة المستندات
          </p>

          <h2 className="mt-10 max-w-xl font-serif text-4xl font-bold leading-[1.6] xl:text-[44px]">
            <span className="login-rise block" style={{ animationDelay: '100ms' }}>
              سجلّات دقيقة،
            </span>
            <span className="login-rise block" style={{ animationDelay: '180ms' }}>
              وصول آمن،
            </span>
            <span key={phraseIndex} className="login-phrase block text-[#D9B66F]">
              {headlinePhrases[phraseIndex]}
            </span>
          </h2>

          <p
            className="login-rise mt-6 max-w-md text-sm leading-8 text-[#EAF1F7]/60"
            style={{ animationDelay: '200ms' }}
          >
            منصة موحّدة لبيانات العملاء ومستنداتهم، بصلاحيات دقيقة وسجل نشاط كامل
            يحفظ لكل إجراء مصدره ووقته.
          </p>
        </div>

        <ol className="relative">
          {highlights.map(([index, label], position) => (
            <li
              key={index}
              className="login-rise flex items-baseline gap-5 border-t border-white/10 py-4 last:border-b"
              style={{ animationDelay: `${320 + position * 90}ms` }}
            >
              <span className="font-serif text-sm text-[#C6A15B]">{index}</span>
              <span className="text-sm text-[#EAF1F7]/80">{label}</span>
            </li>
          ))}
        </ol>

        <div
          className="login-rise relative flex items-center justify-between text-[11px] text-[#EAF1F7]/45"
          style={{ animationDelay: '620ms' }}
        >
          <span>نسخة المكتب · {new Date().getFullYear()}</span>
          <span className="flex items-center gap-2">
            <LockKeyhole className="h-3.5 w-3.5 text-[#C6A15B]" />
            اتصال مشفّر
          </span>
        </div>
      </aside>

      <style>{`
        @keyframes login-rise {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes login-rule {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        @keyframes login-line {
          from { opacity: 0; transform: scaleX(0.35); }
          to { opacity: 1; transform: scaleX(1); }
        }
        @keyframes login-phrase {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes login-sheet {
          from { opacity: 0; transform: translateY(26px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes login-spin {
          to { transform: rotate(360deg); }
        }
        @keyframes login-pan {
          from { background-position: 0 0; }
          to { background-position: 160px 160px; }
        }
        @keyframes login-pulse {
          0%, 100% { opacity: 0.35; transform: scale(0.85); }
          50% { opacity: 1; transform: scale(1); }
        }
        .login-rise {
          animation: login-rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .login-rule {
          transform-origin: right;
          animation: login-rule 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) 0.05s both;
        }
        .login-line {
          transform-origin: center;
          animation: login-line 1.1s ease-out both;
        }
        .login-phrase {
          animation: login-phrase 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .login-sheet {
          animation: login-sheet 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .login-spin {
          animation: login-spin 90s linear infinite;
        }
        .login-spin-reverse {
          animation: login-spin 120s linear infinite reverse;
        }
        .login-pan {
          animation: login-pan 50s linear infinite alternate;
        }
        .login-pulse {
          animation: login-pulse 4s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-rise, .login-rule, .login-line, .login-phrase, .login-sheet,
          .login-spin, .login-spin-reverse, .login-pan, .login-pulse {
            animation: none !important;
          }
        }
      `}</style>
    </main>
  )
}
