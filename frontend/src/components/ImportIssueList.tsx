import { useEffect, useState } from 'react'

import type { ImportIssue } from '../lib/excel'
import { ISSUE_LABELS, issueLabel, issueMessage } from '../lib/strings'
import Card from './ui/Card'

export default function ImportIssueList({ issues }: { issues: ImportIssue[] }) {
  const [filter, setFilter] = useState('')
  useEffect(() => {
    setFilter('')
  }, [issues])

  const types = Array.from(new Set(issues.map((issue) => issue.issue_type))).sort()
  const visible = filter ? issues.filter((issue) => issue.issue_type === filter) : issues

  if (issues.length === 0) {
    return <p className="mt-2 text-sm text-v2-ink-3">لا توجد مشكلات لهذا الاستيراد.</p>
  }

  return (
    <div className="mt-2">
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
            <thead className="bg-v2-page text-right dark:bg-v2-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">الصف</th>
                <th className="px-3 py-2 font-semibold">السكن</th>
                <th className="px-3 py-2 font-semibold">النوع</th>
                <th className="px-3 py-2 font-semibold">القيمة</th>
                <th className="px-3 py-2 font-semibold">الرسالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-v2-line dark:divide-v2-line">
              {visible.map((issue) => (
                <tr key={issue.id}>
                  <td className="px-3 py-2">{issue.row_number}</td>
                  <td className="px-3 py-2 font-mono">{issue.house_number ?? ''}</td>
                  <td className="px-3 py-2">{issueLabel(issue.issue_type)}</td>
                  <td className="max-w-xs truncate px-3 py-2 text-v2-ink-3">
                    {issue.value ?? ''}
                  </td>
                  <td className="px-3 py-2">{issueMessage(issue.issue_type, issue.message)}</td>
                </tr>
              ))}
              {visible.length === 0 ? (
                <tr>
                  <td className="px-3 py-4 text-v2-ink-3" colSpan={5}>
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
