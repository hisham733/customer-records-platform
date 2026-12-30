import {
  Check,
  FileText,
  Home,
  Info,
  Layers,
  LogIn,
  Moon,
  MousePointerClick,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Users,
  Zap,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { cn } from '../lib/cn'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  Field,
  Input,
  KpiCard,
  PageHeader,
  Segmented,
  Skeleton,
  Sparkline,
  StatusDot,
  Toast,
  type Column,
} from './kit'
import { CustomerDetailMockup, HomeMockup, LoginMockup } from './mockups'

type Tab = 'foundations' | 'components' | 'motion' | 'mockups'
type Mockup = 'login' | 'home' | 'customer'

const TABS: { value: Tab; label: string }[] = [
  { value: 'foundations', label: 'الأساسيات' },
  { value: 'components', label: 'المكوّنات' },
  { value: 'motion', label: 'الحركة' },
  { value: 'mockups', label: 'الشاشات' },
]

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-serif text-xl font-bold text-v2-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-v2-ink-2">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

function Swatch({ name, className }: { name: string; className: string }) {
  return (
    <div className="min-w-0">
      <div className={cn('h-12 rounded-lg border border-v2-line', className)} />
      <p className="mt-1.5 truncate font-mono text-[11px] text-v2-ink-2">{name}</p>
    </div>
  )
}

const SURFACES = [
  { name: 'v2-page', className: 'bg-v2-page' },
  { name: 'v2-card', className: 'bg-v2-card' },
  { name: 'v2-muted', className: 'bg-v2-muted' },
  { name: 'v2-line', className: 'bg-v2-line' },
]

const TEXT_TOKENS = [
  { name: 'v2-ink', className: 'bg-v2-ink' },
  { name: 'v2-ink-2', className: 'bg-v2-ink-2' },
  { name: 'v2-ink-3', className: 'bg-v2-ink-3' },
  { name: 'v2-on-navy', className: 'bg-v2-on-navy' },
]

const BRAND_TOKENS = [
  { name: 'v2-navy', className: 'bg-v2-navy' },
  { name: 'v2-action', className: 'bg-v2-action' },
  { name: 'v2-green', className: 'bg-v2-green' },
  { name: 'v2-green-soft', className: 'bg-v2-green-soft' },
  { name: 'v2-brass', className: 'bg-v2-brass' },
]

const SEMANTIC_TOKENS = [
  { name: 'v2-danger', className: 'bg-v2-danger' },
  { name: 'v2-warning', className: 'bg-v2-warning' },
]

const ICONS = [Home, Users, FileText, Upload, Settings, ShieldCheck, Sparkles]

function Foundations() {
  return (
    <div className="space-y-8">
      <Section title="الأسطح والنصوص" description="ألوان مؤسسية هادئة: عاجي للأسطح، كحلي للبنية، أخضر للنجاح.">
        <Card className="p-4">
          <p className="mb-3 text-xs font-semibold text-v2-ink-3">الأسطح</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SURFACES.map((token) => (
              <Swatch key={token.name} {...token} />
            ))}
          </div>
          <p className="mb-3 mt-6 text-xs font-semibold text-v2-ink-3">النصوص</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TEXT_TOKENS.map((token) => (
              <Swatch key={token.name} {...token} />
            ))}
          </div>
        </Card>
      </Section>

      <Section title="الهوية" description="الكحلي للبنية والأزرار الأساسية، الأخضر للحالة الإيجابية، والنحاسي لخطوط دقيقة فقط.">
        <Card className="p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {BRAND_TOKENS.map((token) => (
              <Swatch key={token.name} {...token} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SEMANTIC_TOKENS.map((token) => (
              <Swatch key={token.name} {...token} />
            ))}
          </div>
        </Card>
      </Section>

      <Section title="الطباعة" description="Amiri للعناوين، IBM Plex Sans Arabic للواجهة، أرقام جدولية لرقم المنزل.">
        <Card className="divide-y divide-v2-line">
          <div className="flex flex-wrap items-end justify-between gap-2 p-4">
            <p className="font-serif text-3xl font-bold text-v2-ink">سجل العملاء</p>
            <code className="text-[11px] text-v2-ink-3">Amiri 700 · 30px</code>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2 p-4">
            <p className="font-serif text-2xl font-bold text-v2-ink">عنوان صفحة</p>
            <code className="text-[11px] text-v2-ink-3">Amiri 700 · 24px</code>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2 p-4">
            <p className="text-sm font-semibold text-v2-ink">عنوان قسم</p>
            <code className="text-[11px] text-v2-ink-3">Plex 600 · 14px</code>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2 p-4">
            <p className="max-w-xl text-[15px] leading-7 text-v2-ink-2">
              نص أساسي للقراءة الطويلة داخل السجل، بتباعد أسطر مريح ووضوح عالٍ في الوضعين الفاتح والداكن.
            </p>
            <code className="text-[11px] text-v2-ink-3">Plex 400 · 15/28</code>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2 p-4">
            <p className="font-mono text-sm font-semibold text-v2-action" dir="ltr">
              43-6 · 44-2 · 45-6
            </p>
            <code className="text-[11px] text-v2-ink-3">tabular numerals</code>
          </div>
        </Card>
      </Section>

      <Section title="الشكل والعمق" description="زوايا 10–16px، حدود رقيقة، وظلال ناعمة للطبقات فقط.">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'rounded-lg · 8px', className: 'rounded-lg' },
            { label: 'rounded-xl · 12px', className: 'rounded-xl' },
            { label: 'rounded-2xl · 16px', className: 'rounded-2xl' },
          ].map((item) => (
            <div
              key={item.label}
              className={cn('flex h-24 items-end border border-v2-line bg-v2-card p-3 shadow-v2-sm', item.className)}
            >
              <code className="text-[11px] text-v2-ink-3">{item.label}</code>
            </div>
          ))}
        </div>
      </Section>

      <Section title="الأيقونات" description="Lucide بسماكة 1.75–2، مقاس 16/20px داخل الواجهة.">
        <Card className="flex flex-wrap items-center gap-3 p-4">
          {ICONS.map((Icon) => (
            <span
              key={Icon.displayName ?? 'icon'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-v2-muted text-v2-action"
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
          ))}
        </Card>
      </Section>
    </div>
  )
}

interface DemoRow {
  id: string
  house: string
  name: string
  docs: number
  status: 'ok' | 'warn'
}

const DEMO_ROWS: DemoRow[] = [
  { id: '1', house: '43-6', name: 'أحمد علي', docs: 3, status: 'ok' },
  { id: '2', house: '44-2', name: 'فاطمة الزهراء', docs: 5, status: 'ok' },
  { id: '3', house: '41-1', name: 'محمد حسن', docs: 2, status: 'warn' },
]

const DEMO_COLUMNS: Column<DemoRow>[] = [
  {
    key: 'house',
    header: 'رقم المنزل',
    render: (row) => (
      <span className="font-mono text-sm font-semibold text-v2-action" dir="ltr">
        {row.house}
      </span>
    ),
  },
  { key: 'name', header: 'الاسم', render: (row) => <span className="font-medium text-v2-ink">{row.name}</span> },
  { key: 'docs', header: 'المستندات', render: (row) => <Badge tone="neutral">{row.docs}</Badge> },
  {
    key: 'status',
    header: 'الحالة',
    align: 'end',
    render: (row) => (
      <StatusDot tone={row.status === 'ok' ? 'ok' : 'warn'}>
        {row.status === 'ok' ? 'مكتمل' : 'ناقص'}
      </StatusDot>
    ),
  },
]

function Components() {
  return (
    <div className="space-y-8">
      <Section title="الأزرار" description="ارتفاع 36/44/48px، ضغط 0.98، وحلقة تركيز واضحة.">
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button>إجراء أساسي</Button>
            <Button variant="secondary">إجراء ثانوي</Button>
            <Button variant="subtle">إجراء هادئ</Button>
            <Button variant="ghost">شفاف</Button>
            <Button variant="danger">حذف</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm">صغير</Button>
            <Button size="md">متوسط</Button>
            <Button size="lg">كبير</Button>
            <Button loading>جارٍ الحفظ…</Button>
            <Button disabled>معطّل</Button>
          </div>
        </Card>
      </Section>

      <Section title="الحقول" description="تسمية فوق الحقل، تلميح أو خطأ، وتركيز كحلي.">
        <Card className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="اسم المستخدم" htmlFor="demo-user" hint="أحرف لاتينية وأرقام">
            <Input id="demo-user" placeholder="ahmad.ali" />
          </Field>
          <Field label="رقم المنزل" htmlFor="demo-house" error="رقم المنزل مستخدم بالفعل.">
            <Input id="demo-house" defaultValue="43-6" invalid />
          </Field>
        </Card>
      </Section>

      <Section title="الشارات والحالة" description="شارات مسطحة، ونقاط حالة للألوان الدلالية.">
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <Badge>محايد</Badge>
          <Badge tone="navy">كحلي</Badge>
          <Badge tone="success">مكتمل</Badge>
          <Badge tone="warning">يحتاج مراجعة</Badge>
          <Badge tone="danger">مرفوض</Badge>
          <Badge tone="brass">مميز</Badge>
          <span className="mx-2 h-5 w-px bg-v2-line" />
          <StatusDot tone="ok">متصل</StatusDot>
          <StatusDot tone="warn">تحذير</StatusDot>
          <StatusDot tone="error">خطأ</StatusDot>
          <StatusDot tone="info">معلومة</StatusDot>
          <StatusDot tone="idle">غير نشط</StatusDot>
        </Card>
      </Section>

      <Section title="الهويات والصورة الرمزية" description="أحرف أولى ثابتة اللون لكل اسم.">
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <Avatar name="أحمد علي" size="sm" />
          <Avatar name="فاطمة الزهراء" size="md" />
          <Avatar name="محمد حسن" size="lg" />
          <Avatar name="نور عائشة" size="md" />
        </Card>
      </Section>

      <Section title="البطاقات والمؤشرات" description="بطاقات هادئة، ومؤشرات بأرقام جدولية وخط اتجاهي.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="العملاء" value="8,432" delta="+126 هذا الشهر" icon={Users} spark={[22, 24, 23, 28, 30, 34, 38]} />
          <KpiCard label="المستندات" value="12,908" delta="+342 هذا الأسبوع" icon={FileText} spark={[18, 22, 21, 26, 31, 30, 36]} />
          <KpiCard label="التخزين" value="4.8 ج.ب" delta="24% من 20 ج.ب" deltaTone="flat" icon={Layers} />
          <KpiCard label="الرفع" value="126" delta="+18%" icon={Upload} spark={[12, 14, 13, 18, 16, 22, 26]} />
        </div>
        <Card className="p-4">
          <CardHeader className="p-0">
            <CardTitle>بطاقة محتوى</CardTitle>
            <Badge tone="success">نشط</Badge>
          </CardHeader>
          <CardDescription>وصف مختصر يشرح الغرض من البطاقة والإجراء المتاح.</CardDescription>
          <div className="mt-4">
            <Sparkline values={[12, 18, 14, 22, 20, 28, 26, 32]} className="h-10 w-40" />
          </div>
          <CardFooter className="mt-4 p-0">
            <Button size="sm">إجراء</Button>
            <Button size="sm" variant="secondary">إلغاء</Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="الجدول" description="رأس مثبّت، صفوف هادئة، وحالة واضحة.">
        <DataTable columns={DEMO_COLUMNS} rows={DEMO_ROWS} getKey={(row) => row.id} />
      </Section>

      <Section title="التنبيهات والحالات" description="توست للأحداث، وأشكال تحميل، وحالة فراغ مصمّمة.">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            <Toast tone="success" title="تم رفع المستند" description="عقد الإيجار 2026 · 2.4 م.ب" />
            <Toast tone="error" title="تعذر رفع الملف" description="حجم الملف يتجاوز 30 م.ب." />
            <Toast tone="info" title="تم إنشاء العميل" description="43-6 · أحمد علي" />
          </div>
          <div className="space-y-3">
            <Card className="space-y-2 p-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </Card>
            <EmptyState
              icon={MousePointerClick}
              title="لا توجد مستندات بعد"
              description="ارفع أول مستند لهذا العميل ليظهر هنا."
              action={<Button size="sm">رفع مستند</Button>}
            />
          </div>
        </div>
      </Section>

      <Section title="رأس الصفحة" description="عنوان بخط Amiri وإجراءات على نفس السطر.">
        <Card className="p-4">
          <PageHeader
            title="العملاء"
            description="8,432 سجلاً · بحث فوري في الاسم والبلوك ورقم المنزل."
            actions={
              <>
                <Button variant="secondary" size="sm">تصدير</Button>
                <Button size="sm">عميل جديد</Button>
              </>
            }
          />
        </Card>
      </Section>
    </div>
  )
}

function Demo({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: (replay: number) => ReactNode
}) {
  const [replay, setReplay] = useState(0)
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-v2-ink">{title}</p>
          <p className="mt-0.5 text-xs text-v2-ink-3">{description}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setReplay((value) => value + 1)}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          إعادة
        </Button>
      </div>
      <div className="mt-4 flex min-h-[128px] items-center justify-center rounded-lg border border-dashed border-v2-line bg-v2-page p-4">
        <div key={replay} className="w-full">
          {children(replay)}
        </div>
      </div>
    </Card>
  )
}

function Motion() {
  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-center justify-between gap-3 border-v2-action/20 bg-v2-green-soft/40 p-4">
        <div className="flex items-start gap-3">
          <Zap className="mt-0.5 h-4 w-4 text-v2-green" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-v2-ink">حركة مؤسسية هادئة</p>
            <p className="mt-0.5 text-xs text-v2-ink-2">
              140–280ms · انتقالات 6–14px · بلا ارتداد أو حلقات · تُعطّل مع reduced motion.
            </p>
          </div>
        </div>
        <Badge tone="success">CSS + View Transitions</Badge>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Demo title="ظهور تدريجي" description="الصفحات والبطاقات — 180ms">
          {() => (
            <div className="animate-v2-fade-up rounded-lg border border-v2-line bg-v2-card p-4 shadow-v2-sm">
              <p className="text-sm font-semibold text-v2-ink">محتوى يظهر بسلاسة</p>
              <p className="mt-1 text-xs text-v2-ink-3">translateY(6px) + opacity</p>
            </div>
          )}
        </Demo>

        <Demo title="لوحة منسدلة" description="الأوراق والحوارات — 280ms">
          {() => (
            <div className="animate-v2-slide-up rounded-xl border border-v2-line bg-v2-card p-4 shadow-v2-md">
              <p className="text-sm font-semibold text-v2-ink">لوحة سفلية</p>
              <p className="mt-1 text-xs text-v2-ink-3">translateY(14px) + scale(0.98)</p>
            </div>
          )}
        </Demo>

        <Demo title="تنبيه" description="التوست — 200ms">
          {() => <Toast tone="success" title="تم حفظ التعديلات" description="سجل العميل 43-6" />}
        </Demo>

        <Demo title="رفض النموذج" description="اهتزاز مرة واحدة — 240ms">
          {() => (
            <div className="animate-v2-shake space-y-1">
              <Field label="رقم المنزل" htmlFor="motion-house" error="رقم المنزل مستخدم بالفعل.">
                <Input id="motion-house" defaultValue="43-6" invalid />
              </Field>
            </div>
          )}
        </Demo>

        <Demo title="تحميل" description="لمعان هادئ — 1.2s">
          {() => (
            <div className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-full" />
            </div>
          )}
        </Demo>

        <Demo title="رسم الخط البياني" description="مرة واحدة عند التحميل — 500ms">
          {() => (
            <div>
              <Sparkline values={[10, 16, 13, 22, 19, 28, 25, 34]} className="h-16 w-full" />
            </div>
          )}
        </Demo>

        <Demo title="ضغط الزر" description="زر المسح — 160ms">
          {() => (
            <div className="flex justify-center">
              <span className="animate-v2-pop inline-flex h-14 w-14 items-center justify-center rounded-full bg-v2-action text-v2-on-action shadow-v2-md">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </span>
            </div>
          )}
        </Demo>

        <Demo title="مؤشر التنقل" description="شريط فعّال — 180ms">
          {() => (
            <div className="mx-auto flex max-w-xs items-center justify-around rounded-xl border border-v2-line bg-v2-card p-2">
              {[Home, Users, FileText, Settings].map((Icon, index) => (
                <span key={index} className="flex flex-col items-center gap-1 text-[10px] text-v2-ink-3">
                  <span className={cn('h-0.5 w-6 rounded-full', index === 1 ? 'bg-v2-action' : 'bg-transparent')} />
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              ))}
            </div>
          )}
        </Demo>
      </div>
    </div>
  )
}

function Mockups() {
  const [mockup, setMockup] = useState<Mockup>('login')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          ariaLabel="الشاشات"
          value={mockup}
          onChange={setMockup}
          options={[
            { value: 'login', label: 'تسجيل الدخول', icon: LogIn },
            { value: 'home', label: 'الرئيسية', icon: Home },
            { value: 'customer', label: 'سجل العميل', icon: Users },
          ]}
        />
        <Badge tone="warning">
          <Info className="h-3 w-3" aria-hidden="true" />
          نموذج ببيانات تجريبية
        </Badge>
      </div>

      {mockup === 'login' ? <LoginMockup /> : null}
      {mockup === 'home' ? <HomeMockup /> : null}
      {mockup === 'customer' ? <CustomerDetailMockup /> : null}

      <p className="text-center text-xs text-v2-ink-3">
        هذه معاينات فقط — الشاشات الحالية لم تتغير بعد.
      </p>
    </div>
  )
}

export default function StyleGuidePage() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return 'light'
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const [motion, setMotion] = useState(true)
  const [tab, setTab] = useState<Tab>('foundations')

  return (
    <div
      data-theme={theme}
      data-motion={motion ? 'on' : 'off'}
      className="min-h-dvh bg-v2-page text-v2-ink"
    >
      <header className="sticky top-0 z-30 border-b border-v2-line bg-v2-card/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-v2-action text-v2-on-action">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-serif text-base font-bold text-v2-ink">نظام التصميم v2</p>
              <p className="text-[11px] text-v2-ink-3">مراجعة قبل التطبيق · Formal trust</p>
            </div>
            <Badge tone="navy" className="hidden sm:inline-flex">مراجعة</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              ariaLabel="المظهر"
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'light', label: 'فاتح', icon: Sun },
                { value: 'dark', label: 'داكن', icon: Moon },
              ]}
            />
            <Button
              variant={motion ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={motion}
              onClick={() => setMotion((value) => !value)}
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              الحركة {motion ? 'مفعّلة' : 'متوقفة'}
            </Button>
            <Link
              to="/customers"
              className="text-xs font-semibold text-v2-ink-2 underline-offset-4 hover:text-v2-action hover:underline"
            >
              العودة إلى التطبيق
            </Link>
          </div>
        </div>

        <div className="mx-auto max-w-[1280px] px-4">
          <nav className="flex gap-1 overflow-x-auto" aria-label="أقسام دليل التصميم">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-current={tab === item.value ? 'page' : undefined}
                onClick={() => setTab(item.value)}
                className={cn(
                  'shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition duration-150',
                  tab === item.value
                    ? 'border-v2-action text-v2-action'
                    : 'border-transparent text-v2-ink-3 hover:text-v2-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] px-4 py-6">
        {tab === 'foundations' ? <Foundations /> : null}
        {tab === 'components' ? <Components /> : null}
        {tab === 'motion' ? <Motion /> : null}
        {tab === 'mockups' ? <Mockups /> : null}
      </main>

      <footer className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 pb-8 text-[11px] text-v2-ink-3">
        <span className="inline-flex items-center gap-1.5">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          المرحلة 0 — لا تغيير على الشاشات الحالية
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          وصول داخلي فقط
        </span>
      </footer>
    </div>
  )
}
