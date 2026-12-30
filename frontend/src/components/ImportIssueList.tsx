import { useEffect, useState } from 'react'

import type { ImportIssue, IssueGroup } from '../lib/excel'
import { ISSUE_LABELS, issueLabel, issueMessage } from '../lib/strings'
import Card from './ui/Card'

export default function ImportIssueList({ issues, groups = [] }: { issues: ImportIssue[]; groups?: IssueGroup[] }) {
  const [filter, setFilter] = useState('')
  useEffect(() => {
    setFilter('')
  }, [issues])

  const codeOf = (issue: ImportIssue) => issue.issue_code || issue.issue_type
  const types = Array.from(new Set(issues.map(codeOf))).sort()
  const visible = filter ? issues.filter((issue) => codeOf(issue) === filter) : issues

  if (issues.length === 0) {
    return <p className="mt-2 text-sm text-v2-ink-3">لا توجد مشكلات لهذا الاستيراد.</p>
  }

  return (
    <div className="mt-2">
      {groups.length > 0 ? (
        <div className="mb-3 space-y-2">
          <p className="text-sm font-semibold text-v2-ink">ملخص المشكلات حسب النوع</p>
          {groups.map((group) => (
            <div
              key={group.code}
              className="rounded-lg border border-v2-line bg-v2-muted/40 p-2 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-v2-ink">{group.label}</span>
                <span className="text-xs text-v2-ink-3">{group.count} صف</span>
              </div>
              <p className="mt-1 font-mono text-xs text-v2-ink-2" dir="ltr">
                {group.rows.join(', ')}
              </p>
            </div>
          ))}
        </div>
      ) : null}
      <label className="text-sm">
        <span className="text-v2-ink-2">نوع المشكلة</span>
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="ms-2 rounded-lg border border-v2-line bg-v2-card px-2 py-1 text-sm dark:border-v2-line dark:bg-v2-muted"
        >
          <option value="">الكل</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {ISSUE_LABELS[type] ?? type}
            </option>
          ))}
        </select>
      </label>
      <Card className="mt-2 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-v2-line text-sm dark:divide-v2-line">
            <thead className="bg-v2-page dark:bg-v2-muted">
              <tr>
                <th className="px-3 py-2 text-center font-semibold">الصف</th>
                <th className="px-3 py-2 text-center font-semibold">البلوك</th>
                <th className="px-3 py-2 text-center font-semibold">رقم المنزل</th>
                <th className="px-3 py-2 text-center font-semibold">النوع</th>
                <th className="px-3 py-2 text-center font-semibold">القيمة</th>
                <th className="px-3 py-2 text-right font-semibold">الرسالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-v2-line dark:divide-v2-line">
              {visible.map((issue) => (
                <tr key={issue.id}>
                  <td className="px-3 py-2 text-center">{issue.row_number}</td>
                  <td className="px-3 py-2 text-center font-mono" dir="ltr">{issue.block ?? ''}</td>
                  <td className="px-3 py-2 text-center font-mono" dir="ltr">{issue.house_number ?? ''}</td>
                  <td className="px-3 py-2 text-center">{issueLabel(codeOf(issue))}</td>
                  <td className="max-w-xs truncate px-3 py-2 text-center text-v2-ink-3" dir="ltr">
                    {issue.value ?? ''}
                  </td>
                  <td className="px-3 py-2 text-right">{issueMessage(codeOf(issue), issue.message)}</td>
                </tr>
              ))}
              {visible.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-v2-ink-3" colSpan={6}>
                    لا توجد مشكلات من هذا النوع.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
