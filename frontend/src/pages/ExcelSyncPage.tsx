import { Download, Upload } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import ExportActions from '../components/ExportActions'
import ImportIssueList from '../components/ImportIssueList'
import ImportJobTable from '../components/ImportJobTable'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Chip from '../components/ui/Chip'
import { useCan } from '../lib/auth'
import { errorMessage } from '../lib/errorMessages'
import {
  downloadReport,
  getJob,
  listIssueGroups,
  listIssues,
  listJobs,
  uploadImport,
  type ImportIssue,
  type ImportJob,
  type IssueGroup,
} from '../lib/excel'
import { formatDateTime } from '../lib/format'
import { importStatusLabel } from '../lib/strings'
import { useMediaQuery } from '../lib/useMediaQuery'

function statusTone(status: ImportJob['status']) {
  if (status === 'completed') return 'success' as const
  if (status === 'failed') return 'danger' as const
  return 'warning' as const
}

export default function ExcelSyncPage() {
  const can = useCan()
  const isDesktop = useMediaQuery('(min-width: 640px)')
  const [jobs, setJobs] = useState<ImportJob[]>([])
  const [selected, setSelected] = useState<ImportJob | null>(null)
  const [issues, setIssues] = useState<ImportIssue[]>([])
  const [issueGroups, setIssueGroups] = useState<IssueGroup[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const selectedId = useRef<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const listing = await listJobs()
      setJobs(listing.items)
      const current = selectedId.current
      if (current) {
        const fresh = await getJob(current)
        selectedId.current = fresh.id
        setSelected(fresh)
        setIssues((await listIssues(current)).items)
        setIssueGroups(await listIssueGroups(current))
      }
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تحميل عمليات الاستيراد.'))
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => void refresh(), 3000)
    return () => window.clearInterval(timer)
  }, [refresh])

  async function selectJob(job: ImportJob) {
    selectedId.current = job.id
    setSelected(job)
    setError(null)
    try {
      setIssues((await listIssues(job.id)).items)
      setIssueGroups(await listIssueGroups(job.id))
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تحميل المشكلات.'))
    }
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const job = await uploadImport(file)
      selectedId.current = job.id
      setSelected(job)
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر استيراد الملف.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleReport() {
    if (!selected) return
    try {
      await downloadReport(selected.id)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تنزيل التقرير.'))
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">
          إكسل
        </h1>
        <p className="text-sm text-v2-ink-2">
          صدّر كل العملاء والمستندات، أو استورد ملفاً لإنشاء العملاء وتحديثهم.
        </p>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-brand" />
            <h2 className="font-semibold text-v2-ink">التصدير</h2>
          </div>
          <p className="mt-1 text-sm text-v2-ink-2">
            ورقة للعملاء وورقة للمستندات مع روابط مباشرة، أو السجل العام بالتنسيق المطلوب.
          </p>
          {can('excel.export') ? (
            <div className="mt-3">
              <ExportActions />
            </div>
          ) : (
            <p className="mt-3 text-sm text-v2-ink-3">
              لا تملك صلاحية التصدير.
            </p>
          )}
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-brand" />
            <h2 className="font-semibold text-v2-ink">الاستيراد</h2>
          </div>
          <p className="mt-1 text-sm text-v2-ink-2">
            ملفات .xlsx فقط. لا تُحذف المستندات الموجودة.
          </p>
          {can('excel.import') ? (
            <input
              type="file"
              accept=".xlsx"
              disabled={busy}
              onChange={(event) => void handleUpload(event.target.files?.[0])}
              className="mt-3 block w-full text-sm text-v2-ink-2 file:ms-3 file:rounded-xl file:border-0 file:bg-v2-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-v2-ink dark:text-v2-ink-3 dark:file:bg-v2-muted dark:file:text-v2-ink"
            />
          ) : (
            <p className="mt-3 text-sm text-v2-ink-3">
              لا تملك صلاحية الاستيراد.
            </p>
          )}
        </Card>
      </div>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-bold text-v2-ink">
            عمليات الاستيراد
          </h2>
          {selected && can('excel.import') ? (
            <Button variant="secondary" size="sm" onClick={() => void handleReport()}>
              <Download className="h-4 w-4" />
              تنزيل التقرير
            </Button>
          ) : null}
        </div>
        {can('excel.import') ? (
          isDesktop ? (
            <ImportJobTable
              jobs={jobs}
              selectedId={selected?.id ?? null}
              onSelect={(job) => void selectJob(job)}
            />
          ) : (
            <ul className="mt-3 space-y-2">
              {jobs.length === 0 ? (
                <li className="rounded-xl border border-dashed border-v2-line p-4 text-sm text-v2-ink-3 dark:border-v2-line dark:text-v2-ink-3">
                  لا توجد عمليات استيراد بعد.
                </li>
              ) : (
                jobs.map((job) => (
                  <li key={job.id}>
                    <button type="button" className="block w-full text-right" onClick={() => void selectJob(job)}>
                      <Card className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-v2-ink">{job.filename}</p>
                          <Chip tone={statusTone(job.status)}>{importStatusLabel(job.status)}</Chip>
                        </div>
                        <p className="mt-1 text-xs text-v2-ink-3">
                          {job.processed_rows}/{job.total_rows} صف · {formatDateTime(job.created_at)}
                        </p>
                      </Card>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )
        ) : (
          <p className="mt-3 text-sm text-v2-ink-3">
            لا تملك صلاحية عرض عمليات الاستيراد.
          </p>
        )}

        {selected ? (
          <Card className="mt-4 p-4">
            <p className="text-sm font-medium text-v2-ink dark:text-v2-ink">
              {selected.filename} — {importStatusLabel(selected.status)}
              {selected.error_message ? `: ${selected.error_message}` : ''}
            </p>
            <ImportIssueList issues={issues} groups={issueGroups} />
          </Card>
        ) : null}
      </section>
    </div>
  )
}
