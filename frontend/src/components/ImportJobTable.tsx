import type { ImportJob } from '../lib/excel'
import { formatDateTime } from '../lib/format'
import { importStatusLabel } from '../lib/strings'
import Card from './ui/Card'

function statusClass(status: ImportJob['status']): string {
  if (status === 'completed') return 'text-emerald-700 dark:text-emerald-300'
  if (status === 'failed') return 'text-rose-700 dark:text-rose-300'
  return 'text-amber-700 dark:text-amber-300'
}

export default function ImportJobTable({
  jobs,
  selectedId,
  onSelect,
}: {
  jobs: ImportJob[]
  selectedId: string | null
  onSelect: (job: ImportJob) => void
}) {
  return (
    <Card className="mt-3 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-v2-line text-sm dark:divide-v2-line">
          <thead className="bg-v2-page text-right dark:bg-v2-muted">
            <tr>
              <th className="px-3 py-3 font-semibold text-v2-ink">الملف</th>
              <th className="px-3 py-3 font-semibold text-v2-ink">الحالة</th>
              <th className="px-3 py-3 font-semibold text-v2-ink">التقدم</th>
              <th className="px-3 py-3 font-semibold text-v2-ink">أُنشئ</th>
              <th className="px-3 py-3 font-semibold text-v2-ink">حُدّث</th>
              <th className="px-3 py-3 font-semibold text-v2-ink">الملفات</th>
              <th className="px-3 py-3 font-semibold text-v2-ink">المشكلات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-v2-line dark:divide-v2-line">
            {jobs.map((job) => (
              <tr
                key={job.id}
                className={job.id === selectedId ? 'bg-v2-page dark:bg-v2-muted' : ''}
              >
                <td className="px-3 py-3">
                  <button
                    type="button"
                    className="text-brand underline-offset-2 hover:underline"
                    onClick={() => onSelect(job)}
                  >
                    {job.filename}
                  </button>
                  <p className="text-xs text-v2-ink-3">
                    {formatDateTime(job.created_at)}
                  </p>
                </td>
                <td className={`px-3 py-3 font-medium ${statusClass(job.status)}`}>
                  {importStatusLabel(job.status)}
                </td>
                <td className="px-3 py-3">{`${job.processed_rows}/${job.total_rows}`}</td>
                <td className="px-3 py-3">{job.created_count}</td>
                <td className="px-3 py-3">{job.updated_count}</td>
                <td className="px-3 py-3">{job.files_ingested_count}</td>
                <td className="px-3 py-3">{job.issues_count}</td>
              </tr>
            ))}
            {jobs.length === 0 ? (
              <tr>
                <td className="px-3 py-4 text-v2-ink-3" colSpan={7}>
                  لا توجد عمليات استيراد بعد.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
