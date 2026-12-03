
import {
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  FileText,
  Activity,
  ArrowUpRight,
} from 'lucide-react'

import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import Button from '../components/ui/Button'
import Logo from '../components/ui/Logo'
import { useAuth } from '../lib/auth'
import { errorMessage } from '../lib/errorMessages'
import { Badge, Field, Input } from '../v2/kit'

interface LocationState {
  from?: string
}

export default function LoginPage() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const requestedDestination =
    (location.state as LocationState | null)?.from

  const destination =
    requestedDestination?.startsWith('/') &&
    !requestedDestination.startsWith('//')
      ? requestedDestination
      : '/'

  useEffect(() => {
    if (!loading && user) {
      navigate(
        user.must_change_password ? '/change-password' : destination,
        { replace: true },
      )
    }
  }, [loading, user, navigate, destination])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    setBusy(true)
    setMessage(null)

    try {
      const next = await login(username, password)

      navigate(
        next.must_change_password
          ? '/change-password'
          : destination,
        { replace: true },
      )
    } catch (error) {
      setMessage(
        errorMessage(
          error,
          'تعذر تسجيل الدخول. تحقق من الاتصال وحاول مرة أخرى.',
        ),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main
      dir="rtl"
      className="login-premium relative min-h-dvh overflow-hidden bg-[#080F1D] text-white"
    >
      {/* Background effects */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="login-glow login-glow-one" />
        <div className="login-glow login-glow-two" />

        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
            backgroundSize: '55px 55px',
          }}
        />

        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#C6A15B]/50 to-transparent" />
      </div>

      <div className="relative mx-auto flex min-h-dvh max-w-[1440px] flex-col lg:flex-row">

        {/* Login section */}
        <section className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10 lg:px-14">

          <div className="login-card w-full max-w-[460px]">

            {/* Logo */}
            <div className="mb-10 flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#C6A15B]/30 bg-[#C6A15B]/10 shadow-[0_0_30px_rgba(198,161,91,0.08)]">
                <Logo size="lg" />
              </div>

              <div>
                <h2 className="font-serif text-xl font-bold tracking-wide text-white">
                  سجل العملاء
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  إدارة السجلات والمستندات
                </p>
              </div>
            </div>

            {/* Heading */}
            <div className="mb-8">
              <Badge tone="navy">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  دخول آمن
                </span>
              </Badge>

              <h1 className="mt-5 font-serif text-3xl font-bold tracking-tight text-white sm:text-4xl">
                أهلاً بعودتك
              </h1>

              <p className="mt-3 text-sm leading-7 text-slate-400">
                سجّل الدخول للوصول إلى نظام إدارة سجلات العملاء
                والمستندات الخاصة بك.
              </p>
            </div>

            {/* Form */}
            <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">

              <Field label="اسم المستخدم" htmlFor="username">
                <Input
                  id="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  required
                  className="premium-input"
                />
              </Field>

              <Field
                label="كلمة المرور"
                htmlFor="password"
                hint="حساسية الأحرف مفعّلة"
              >
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    className="premium-input pe-11"
                  />

                  <button
                    type="button"
                    aria-label={
                      showPassword
                        ? 'إخفاء كلمة المرور'
                        : 'إظهار كلمة المرور'
                    }
                    onClick={() =>
                      setShowPassword((current) => !current)
                    }
                    className="absolute end-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-all hover:bg-[#C6A15B]/10 hover:text-[#D9B66F]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </Field>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  نسيت كلمة المرور؟
                </span>

                <span className="font-medium text-[#D9B66F]">
                  تواصل مع مدير النظام
                </span>
              </div>

              {/* Error */}
              {message && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300"
                >
                  {message}
                </p>
              )}

              {/* Submit */}
              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={busy}
                className="premium-login-button"
              >
                {!busy && (
                  <LockKeyhole className="h-4 w-4" />
                )}

                {busy
                  ? 'جارٍ تسجيل الدخول...'
                  : 'تسجيل الدخول'}
              </Button>
            </form>

            {/* Security notice */}
            <div className="mt-8 flex items-start gap-3 border-t border-white/10 pt-6">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C6A15B]" />

              <div>
                <p className="text-xs font-semibold text-slate-300">
                  بيئة عمل آمنة
                </p>

                <p className="mt-1 text-[11px] leading-6 text-slate-500">
                  متاح فقط داخل شبكة المكتب أو عبر الاتصال الآمن.
                  جميع البيانات محمية بصلاحيات الوصول.
                </p>
              </div>
            </div>

          </div>
        </section>

        {/* Branding section */}
        <section className="relative hidden flex-1 flex-col justify-between overflow-hidden border-r border-white/[0.06] bg-[#0C1627] p-10 lg:flex xl:p-16">

          {/* Decorative background */}
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -right-40 top-20 h-[500px] w-[500px] rounded-full border border-[#C6A15B]/10" />

            <div className="absolute -right-24 top-36 h-[350px] w-[350px] rounded-full border border-[#C6A15B]/10" />

            <div className="absolute bottom-0 left-0 h-96 w-96 rounded-full bg-[#C6A15B]/[0.04] blur-[100px]" />
          </div>

          {/* Top */}
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C6A15B]/20 bg-[#C6A15B]/[0.06] px-4 py-2 text-xs text-[#D9B66F]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C6A15B]" />
              نظام إدارة متكامل
            </div>

            <h2 className="mt-12 max-w-lg font-serif text-4xl font-bold leading-[1.5] text-white xl:text-5xl">
              سجلات منظمة.
              <br />

              <span className="text-[#D9B66F]">
                وصول آمن.
              </span>

              <br />

              قرارات أسرع.
            </h2>

            <p className="mt-6 max-w-md text-sm leading-8 text-slate-400">
              منصة مركزية لإدارة بيانات العملاء ومستنداتهم،
              مع صلاحيات دقيقة وسجل نشاط يساعدك على إدارة
              العمل بثقة وكفاءة.
            </p>
          </div>

          {/* Feature cards */}
          <div className="relative my-10 space-y-4">

            <div className="premium-feature">
              <div className="premium-feature-icon">
                <ShieldCheck className="h-5 w-5" />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white">
                  حماية البيانات
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  وصول محدد حسب صلاحيات كل موظف
                </p>
              </div>

              <ArrowUpRight className="ms-auto h-4 w-4 text-[#C6A15B]/60" />
            </div>

            <div className="premium-feature">
              <div className="premium-feature-icon">
                <FileText className="h-5 w-5" />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white">
                  أرشفة المستندات
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  مستندات منظمة وسهلة البحث
                </p>
              </div>

              <ArrowUpRight className="ms-auto h-4 w-4 text-[#C6A15B]/60" />
            </div>

            <div className="premium-feature">
              <div className="premium-feature-icon">
                <Activity className="h-5 w-5" />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white">
                  سجل النشاط
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  متابعة الإجراءات والعمليات
                </p>
              </div>

              <ArrowUpRight className="ms-auto h-4 w-4 text-[#C6A15B]/60" />
            </div>

          </div>

          {/* Bottom */}
          <div className="relative flex items-center justify-between border-t border-white/10 pt-6 text-[11px] text-slate-500">
            <span>نسخة المكتب · 2026</span>

            <span className="flex items-center gap-2">
              <LockKeyhole className="h-3.5 w-3.5 text-[#C6A15B]" />
              اتصال آمن
            </span>
          </div>

        </section>

      </div>

      {/* Animation styles */}
      <style>{`
        .login-premium {
          isolation: isolate;
        }

        .login-glow {
          position: absolute;
          border-radius: 9999px;
          filter: blur(100px);
          pointer-events: none;
        }

        .login-glow-one {
          width: 420px;
          height: 420px;
          top: -180px;
          right: 5%;
          background: rgba(198, 161, 91, 0.09);
          animation: premium-float 12s ease-in-out infinite;
        }

        .login-glow-two {
          width: 350px;
          height: 350px;
          bottom: -160px;
          left: 5%;
          background: rgba(35, 79, 125, 0.17);
          animation: premium-float 15s ease-in-out infinite reverse;
        }

        .login-card {
          animation: premium-entrance 0.8s ease-out both;
        }

        .premium-feature {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 17px;
          border: 1px solid rgba(255,255,255,0.07);
          border-radius: 14px;
          background: rgba(255,255,255,0.025);
          transition: all 0.3s ease;
        }

        .premium-feature:hover {
          transform: translateX(-5px);
          border-color: rgba(198,161,91,0.35);
          background: rgba(198,161,91,0.06);
        }

        .premium-feature-icon {
          display: flex;
          width: 44px;
          height: 44px;
          flex-shrink: 0;
          align-items: center;
          justify-content: center;
          border-radius: 12px;
          color: #D9B66F;
          border: 1px solid rgba(198,161,91,0.22);
          background: rgba(198,161,91,0.08);
        }

        .premium-input {
          transition: border-color 0.25s ease,
                      box-shadow 0.25s ease;
        }

        .premium-input:focus-within {
          border-color: #C6A15B;
          box-shadow: 0 0 0 3px rgba(198,161,91,0.10);
        }

        .premium-login-button {
          transition: transform 0.25s ease,
                      box-shadow 0.25s ease;
        }

        .premium-login-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 30px rgba(198,161,91,0.20);
        }

        @keyframes premium-entrance {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes premium-float {
          0%, 100% {
            transform: translate3d(0, 0, 0);
          }
          50% {
            transform: translate3d(20px, 25px, 0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .login-card,
          .login-glow {
            animation: none !important;
          }

          .premium-feature,
          .premium-login-button {
            transition: none !important;
          }
        }
      `}</style>
    </main>
  )
}
