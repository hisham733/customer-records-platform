import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  Files,
  FolderOpen,
  GitMerge,
  HardDrive,
  History,
  Image,
  ListChecks,
  LockKeyhole,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  ScanLine,
  Search,
  ShieldCheck,
  Upload,
  UploadCloud,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { cn } from '../lib/cn'
import { AppFrame, LogoMark } from './shell'
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  Field,
  Input,
  KpiCard,
  PageHeader,
  Progress,
  Segmented,
  StatusDot,
  type Column,
} from './kit'

/* ----------------------------------------------------------------------------
 * Login
 * ------------------------------------------------------------------------- */

export function LoginMockup() {
  return (
    <div className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-v2-line bg-v2-card shadow-v2-lg">
      <div className="grid lg:grid-cols-2">
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <div className="flex items-center gap-3 lg:hidden">
            <LogoMark />
            <div>
              <p className="font-serif text-base font-bold text-v2-ink">سجل العملاء</p>
              <p className="text-[11px] text-v2-ink-3">شبكة المكتب</p>
            </div>
          </div>

          <div className="mt-8 lg:mt-0">
            <Badge tone="navy">دخول آمن</Badge>
            <h1 className="mt-3 font-serif text-3xl font-bold text-v2-ink">تسجيل الدخول</h1>
            <p className="mt-1 text-sm text-v2-ink-2">استخدم حساب المكتب للوصول إلى السجل والمستندات.</p>
          </div>

          <form className="mt-7 space-y-4" onSubmit={(event) => event.preventDefault()}>
            <Field label="اسم المستخدم" htmlFor="mock-username">
              <Input id="mock-username" defaultValue="ahmad.ali" autoComplete="username" />
            </Field>
            <Field label="كلمة المرور" htmlFor="mock-password" hint="حساسية الأحرف مفعّلة">
              <div className="relative">
                <Input
                  id="mock-password"
                  type="password"
                  defaultValue="records-office-2026"
                  autoComplete="current-password"
                  className="pe-11"
                />
                <button
                  type="button"
                  aria-label="إظهار كلمة المرور"
                  className="absolute end-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-v2-ink-3 hover:bg-v2-muted hover:text-v2-ink"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </Field>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-v2-ink-2">
                <input type="checkbox" className="h-4 w-4 rounded border-v2-line accent-v2-action" />
                تذكرني على هذا الجهاز
              </label>
              <span className="font-semibold text-v2-action">نسيت كلمة المرور؟</span>
            </div>

            <Button type="submit" fullWidth size="lg">
              <LockKeyhole className="h-4 w-4" aria-hidden="true" />
              تسجيل الدخول
            </Button>
          </form>

          <div className="mt-6 flex items-center gap-2 border-t border-v2-line pt-4 text-[11px] text-v2-ink-3">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            متاح فقط داخل شبكة المكتب أو عبر الرابط الآمن.
          </div>
        </div>

        <div className="relative hidden overflow-hidden bg-v2-navy p-10 text-v2-on-navy lg:flex lg:flex-col lg:justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                'radial-gradient(circle at 18% 18%, rgba(255,255,255,0.14), transparent 42%), radial-gradient(circle at 85% -5%, rgba(176,138,62,0.35), transparent 46%), linear-gradient(160deg, rgba(255,255,255,0.06), transparent 40%)',
            }}
          />
          <div className="relative">
            <div className="flex items-center gap-3">
              <LogoMark size="lg" />
              <div>
                <p className="font-serif text-lg font-bold">سجل العملاء</p>
                <p className="text-[11px] text-v2-on-navy/70">إدارة السجلات والمستندات</p>
              </div>
            </div>
            <h2 className="mt-10 max-w-xs font-serif text-3xl font-bold leading-snug">
              سجل رسمي. وصول آمن. قرار أسرع.
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-7 text-v2-on-navy/75">
              كل عميل ومستنداته في مكان واحد، مع صلاحيات دقيقة لكل موظف.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-v2-on-navy/85">
              {[
                'بيانات محفوظة على شبكة المكتب',
                'مستندات مؤرشفة وقابلة للبحث',
                'سجل نشاط لكل إجراء',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-v2-on-navy/70" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative flex items-center justify-between border-t border-v2-on-navy/15 pt-4 text-[11px] text-v2-on-navy/60">
            <span>نسخة المكتب · 2026</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              اتصال مشفّر
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * Home
 * ------------------------------------------------------------------------- */

interface CustomerRow {
  id: string
  house: string
  name: string
  block: string
  docs: number
  updated: string
}

const RECENT_CUSTOMERS: CustomerRow[] = [
  { id: '1', house: '43-6', name: 'أحمد علي', block: '4', docs: 3, updated: 'اليوم' },
  { id: '2', house: '44-2', name: 'فاطمة الزهراء', block: '4', docs: 5, updated: 'أمس' },
  { id: '3', house: '41-1', name: 'محمد حسن', block: '3', docs: 2, updated: '24 نوفمبر' },
  { id: '4', house: '45-6', name: 'نور عائشة', block: '5', docs: 7, updated: '22 نوفمبر' },
]

const customerColumns: Column<CustomerRow>[] = [
  {
    key: 'house',
    header: 'رقم المنزل',
    render: (row) => (
      <span className="font-mono text-sm font-semibold text-v2-action" dir="ltr">
        {row.house}
      </span>
    ),
  },
  {
    key: 'name',
    header: 'الاسم',
    render: (row) => <span className="font-medium text-v2-ink">{row.name}</span>,
  },
  { key: 'block', header: 'البلوك', render: (row) => row.block },
  {
    key: 'docs',
    header: 'المستندات',
    render: (row) => <Badge tone="neutral">{row.docs} مستندات</Badge>,
  },
  { key: 'updated', header: 'آخر تحديث', render: (row) => row.updated, align: 'end' },
]

function QuickAction({
  icon: Icon,
  label,
  hint,
  accent = 'green',
}: {
  icon: LucideIcon
  label: string
  hint: string
  accent?: 'green' | 'navy' | 'brass'
}) {
  const accents = {
    green: 'bg-v2-green-soft text-v2-green',
    navy: 'bg-v2-action/10 text-v2-action',
    brass: 'bg-v2-brass/10 text-v2-brass',
  }[accent]
  return (
    <button
      type="button"
      className="group flex items-center gap-3 rounded-xl border border-v2-line bg-v2-card p-3 text-start transition duration-150 hover:bg-v2-muted"
    >
      <span className={cn('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]', accents)}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-v2-ink">{label}</span>
        <span className="block truncate text-[11px] text-v2-ink-3">{hint}</span>
      </span>
    </button>
  )
}

const ACTIVITY: { icon: LucideIcon; title: string; meta: string; tone: string }[] = [
  {
    icon: UploadCloud,
    title: 'رفع مستند «عقد الإيجار 2026»',
    meta: 'أحمد علي · قبل 5 دقائق',
    tone: 'bg-v2-green-soft text-v2-green',
  },
  {
    icon: UserPlus,
    title: 'عميل جديد «نور عائشة»',
    meta: 'سارة · قبل 22 دقيقة',
    tone: 'bg-v2-action/10 text-v2-action',
  },
  {
    icon: FileSpreadsheet,
    title: 'استيراد Excel — 128 صفاً',
    meta: 'النظام · قبل ساعة',
    tone: 'bg-v2-action/10 text-v2-action',
  },
  {
    icon: AlertTriangle,
    title: '4 ملاحظات في جودة البيانات',
    meta: 'النظام · قبل ساعتين',
    tone: 'bg-v2-warning/10 text-v2-warning',
  },
  {
    icon: GitMerge,
    title: 'دمج مستندين لرقم المنزل 43-6',
    meta: 'أحمد علي · أمس',
    tone: 'bg-v2-brass/10 text-v2-brass',
  },
]

export function HomeMockup() {
  return (
    <AppFrame active="home" title="نظرة عامة" subtitle="الأحد، 27 نوفمبر 2026">
      <div className="space-y-5">
        <PageHeader
          title="صباح الخير، أحمد"
          description="هذا ملخص سجل العملاء والمستندات لهذا الأسبوع."
          actions={
            <>
              <Button variant="secondary" size="sm">
                <Upload className="h-4 w-4" aria-hidden="true" />
                رفع مستند
              </Button>
              <Button size="sm">
                <Plus className="h-4 w-4" aria-hidden="true" />
                عميل جديد
              </Button>
            </>
          }
        />

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="المؤشرات">
          <KpiCard
            label="العملاء"
            value="8,432"
            delta="+126 هذا الشهر"
            icon={Users}
            spark={[22, 24, 23, 28, 30, 34, 38]}
          />
          <KpiCard
            label="المستندات"
            value="12,908"
            delta="+342 هذا الأسبوع"
            icon={Files}
            spark={[18, 22, 21, 26, 31, 30, 36]}
          />
          <KpiCard
            label="التخزين المستخدم"
            value="4.8 ج.ب"
            delta="24% من 20 ج.ب"
            deltaTone="flat"
            icon={HardDrive}
          />
          <KpiCard
            label="عمليات الرفع"
            value="126"
            delta="+18% عن الأسبوع الماضي"
            icon={UploadCloud}
            spark={[12, 14, 13, 18, 16, 22, 26]}
          />
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="إجراءات سريعة">
          <QuickAction icon={UserPlus} label="عميل جديد" hint="إضافة سجل خلال دقيقة" accent="navy" />
          <QuickAction icon={ScanLine} label="مسح مستند" hint="تصوير وإرسال كـ PDF" />
          <QuickAction icon={Upload} label="رفع ملفات" hint="PDF أو صور أو Office" />
          <QuickAction icon={FileSpreadsheet} label="استيراد Excel" hint="تحديث جماعي للسجلات" accent="brass" />
        </section>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <div className="flex items-center justify-between gap-2 p-4 pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-v2-ink">أحدث العملاء</h2>
                <p className="text-xs text-v2-ink-3">آخر السجلات التي تم تحديثها</p>
              </div>
              <Button variant="ghost" size="sm">
                عرض الكل
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <DataTable
              columns={customerColumns}
              rows={RECENT_CUSTOMERS}
              getKey={(row) => row.id}
              className="rounded-none border-0 border-t border-v2-line"
            />
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-bold text-v2-ink">النشاط</h2>
              <Button variant="ghost" size="sm">
                <History className="h-4 w-4" aria-hidden="true" />
                السجل
              </Button>
            </div>
            <ol className="mt-3 space-y-3">
              {ACTIVITY.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className={cn('mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full', item.tone)}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-v2-ink">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-v2-ink-3">{item.meta}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="p-4 xl:col-span-2">
            <h2 className="font-serif text-lg font-bold text-v2-ink">تنبيهات التشغيل</h2>
            <div className="mt-3 divide-y divide-v2-line">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <StatusDot tone="ok">آخر نسخة احتياطية</StatusDot>
                <span className="text-xs text-v2-ink-2">ناجحة · 02:00</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <StatusDot tone="warn">جودة البيانات</StatusDot>
                <span className="text-xs text-v2-ink-2">4 ملاحظات مفتوحة</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <StatusDot tone="ok">التخزين</StatusDot>
                <div className="flex w-40 items-center gap-2">
                  <Progress value={24} />
                  <span className="text-xs tabular-nums text-v2-ink-2">24%</span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <StatusDot tone="info">الجلسات</StatusDot>
                <span className="text-xs text-v2-ink-2">3 مستخدمين متصلين</span>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-v2-action" aria-hidden="true" />
              <h2 className="font-serif text-lg font-bold text-v2-ink">آخر استيراد</h2>
            </div>
            <p className="mt-3 text-sm font-semibold text-v2-ink">سجل_العملاء_نوفمبر.xlsx</p>
            <p className="mt-1 text-xs text-v2-ink-3">128 صفاً · 126 محدّث · 2 ملاحظات</p>
            <div className="mt-3 flex items-center gap-2">
              <Badge tone="success">مكتمل</Badge>
              <span className="inline-flex items-center gap-1 text-[11px] text-v2-ink-3">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                قبل ساعة
              </span>
            </div>
            <Button variant="secondary" size="sm" className="mt-4 w-full">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              فتح تقرير الاستيراد
            </Button>
          </Card>
        </div>
      </div>
    </AppFrame>
  )
}

/* ----------------------------------------------------------------------------
 * Customer detail
 * ------------------------------------------------------------------------- */

type FileKind = 'pdf' | 'image' | 'scan'

const FILES: { name: string; meta: string; kind: FileKind; tag: string; uploading?: boolean }[] = [
  { name: 'عقد الإيجار 2026', meta: '2.4 م.ب · 24 نوفمبر · أحمد علي', kind: 'pdf', tag: 'PDF' },
  { name: 'صورة الهوية', meta: '840 ك.ب · 22 نوفمبر · سارة', kind: 'image', tag: 'JPG' },
  { name: 'كشف الراتب', meta: '1.1 م.ب · 20 نوفمبر · أحمد علي', kind: 'pdf', tag: 'PDF' },
  { name: 'مسح ضوئي — 3 صفحات', meta: '3.8 م.ب · 18 نوفمبر · مسح', kind: 'scan', tag: 'PDF' },
  { name: 'إثبات السكن', meta: '620 ك.ب · 15 نوفمبر · سارة', kind: 'image', tag: 'PNG' },
  { name: 'طلب تجديد.pdf', meta: 'جارٍ الرفع · 62%', kind: 'pdf', tag: 'PDF', uploading: true },
]

function FileCard({ file }: { file: (typeof FILES)[number] }) {
  const Icon = file.kind === 'image' ? Image : FileText
  const thumb =
    file.kind === 'image'
      ? 'from-v2-green-soft via-v2-muted to-v2-card text-v2-green'
      : file.kind === 'scan'
        ? 'from-v2-muted via-v2-card to-v2-green-soft text-v2-action'
        : 'from-v2-muted via-v2-card to-v2-page text-v2-action'

  return (
    <Card interactive className="overflow-hidden">
      <div className={cn('relative flex h-28 items-center justify-center bg-gradient-to-br', thumb)}>
        <Icon className="h-10 w-10 opacity-80" aria-hidden="true" />
        <Badge tone="neutral" className="absolute start-2 top-2 bg-v2-card/90">
          {file.tag}
        </Badge>
        {!file.uploading ? (
          <span className="absolute end-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md bg-v2-card/90 text-v2-ink-2">
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <div className="p-3">
        <p className="truncate text-sm font-semibold text-v2-ink">{file.name}</p>
        <p className="mt-1 truncate text-[11px] text-v2-ink-3">{file.meta}</p>
        {file.uploading ? <Progress value={62} className="mt-2.5" /> : null}
      </div>
    </Card>
  )
}

export function CustomerDetailMockup() {
  const [tab, setTab] = useState<'overview' | 'documents' | 'activity'>('documents')

  return (
    <AppFrame active="customers" title="سجل العميل" subtitle="43-6 · أحمد علي">
      <div className="space-y-5">
        <nav className="flex items-center gap-1 text-xs text-v2-ink-3" aria-label="مسار التنقل">
          <span>العملاء</span>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="font-mono text-v2-ink" dir="ltr">
            43-6
          </span>
        </nav>

        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <Avatar name="أحمد علي" size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-serif text-2xl font-bold text-v2-ink">أحمد علي</h1>
                  <Badge tone="navy" className="font-mono" >
                    <span dir="ltr">43-6</span>
                  </Badge>
                  <Badge tone="success">نشط</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-v2-ink-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    البلوك 4
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    رقم المنزل 43-6
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    آخر تحديث: اليوم 09:24
                  </span>
                </div>
                <p className="mt-3 max-w-xl text-sm text-v2-ink-2">
                  مستأجر منذ 2021 · العقد السنوي يحتاج تجديداً في يناير · جميع المستندات مكتملة.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm">
                <Pencil className="h-4 w-4" aria-hidden="true" />
                تعديل
              </Button>
              <Button variant="secondary" size="sm">
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                مسح
              </Button>
              <Button size="sm">
                <Upload className="h-4 w-4" aria-hidden="true" />
                رفع مستند
              </Button>
            </div>
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            ariaLabel="أقسام السجل"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'overview', label: 'نظرة عامة' },
              { value: 'documents', label: 'المستندات' },
              { value: 'activity', label: 'النشاط' },
            ]}
          />
          <div className="flex items-center gap-2">
            <div className="hidden h-9 w-48 items-center gap-2 rounded-[10px] border border-v2-line bg-v2-card px-3 text-xs text-v2-ink-3 sm:flex">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              ابحث في المستندات…
            </div>
            <Button variant="secondary" size="sm">
              <ListChecks className="h-4 w-4" aria-hidden="true" />
              تصفية
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {FILES.map((file) => (
            <FileCard key={file.name} file={file} />
          ))}
        </div>

        <Card className="border-dashed p-6 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-v2-green-soft text-v2-green">
            <UploadCloud className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 font-serif text-lg font-bold text-v2-ink">اسحب الملفات هنا أو اختر ملفاً</p>
          <p className="mt-1 text-xs text-v2-ink-3">
            PDF، JPG، PNG، WebP، TIF، DOCX، XLSX · حتى 30 م.ب لكل ملف
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button variant="secondary" size="sm">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              اختيار ملفات
            </Button>
            <Button variant="ghost" size="sm">
              <ScanLine className="h-4 w-4" aria-hidden="true" />
              مسح بالكاميرا
            </Button>
          </div>
        </Card>
      </div>
    </AppFrame>
  )
}

export function MockupCaption({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-center text-xs text-v2-ink-3">{children}</p>
}
