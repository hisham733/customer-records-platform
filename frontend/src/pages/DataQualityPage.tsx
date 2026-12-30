import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import HouseNumber from '../components/HouseNumber'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { errorMessage } from '../lib/errorMessages'
import { CUSTOMER_MERGING_ENABLED } from '../lib/features'
import { formatDateTime, formatNumber } from '../lib/format'
import {
  getDataQualitySummary,
  getDuplicateGroups,
  getInvalidHouses,
  getMissingBlock,
  type DataQualitySummary,
  type DuplicatePage,
  type InvalidHousePage,
  type MissingBlockPage,
} from '../lib/dataQuality'
import { pageLabel } from '../lib/strings'

const EMPTY_DUPLICATES: DuplicatePage = { items: [], page: 1, page_size: 25, total: 0, pages: 0 }
const EMPTY_MISSING: MissingBlockPage = { items: [], page: 1, page_size: 50, total: 0, pages: 0 }
const EMPTY_INVALID: InvalidHousePage = { items: [], page: 1, page_size: 50, total: 0, pages: 0 }

export default function DataQualityPage() {
  const [summary, setSummary] = useState<DataQualitySummary | null>(null)
  const [duplicates, setDuplicates] = useState<DuplicatePage>(EMPTY_DUPLICATES)
  const [missing, setMissing] = useState<MissingBlockPage>(EMPTY_MISSING)
  const [invalid, setInvalid] = useState<InvalidHousePage>(EMPTY_INVALID)
  const [groupPage, setGroupPage] = useState(1)
  const [missingPage, setMissingPage] = useState(1)
  const [invalidPage, setInvalidPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.allSettled([
      getDataQualitySummary(),
      getDuplicateGroups(groupPage),
      getMissingBlock(missingPage),
      getInvalidHouses(invalidPage),
    ]).then(([summaryResult, duplicatesResult, missingResult, invalidResult]) => {
      if (!active) return
      if (summaryResult.status === 'fulfilled') setSummary(summaryResult.value)
      else setError(errorMessage(summaryResult.reason, 'تعذر تحميل ملخص جودة البيانات.'))
      if (duplicatesResult.status === 'fulfilled') setDuplicates(duplicatesResult.value)
      else setError(errorMessage(duplicatesResult.reason, 'تعذر تحميل مجموعات التكرار.'))
      if (missingResult.status === 'fulfilled') setMissing(missingResult.value)
      else setError(errorMessage(missingResult.reason, 'تعذر تحميل العملاء بلا بلوك.'))
      if (invalidResult.status === 'fulfilled') setInvalid(invalidResult.value)
      else setError(errorMessage(invalidResult.reason, 'تعذر تحميل أرقام المنزل غير الصحيحة.'))
      setLoading(false)
    })
    return () => { active = false }
  }, [groupPage, missingPage, invalidPage])

  const duplicatePages = Math.max(duplicates.pages, 1)
  const missingPages = Math.max(missing.pages, 1)
  const invalidPages = Math.max(invalid.pages, 1)

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">
          جودة البيانات
        </h1>
        <p className="text-sm text-v2-ink-2">
          راجع العملاء المحتمل تكرارهم والسجلات التي ينقصها البلوك والأسماء غير المعروفة.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="py-8 text-center text-sm text-v2-ink-3">جارٍ تحميل جودة البيانات...</p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Card className="p-4">
              <p className="text-xs text-v2-ink-3">إجمالي العملاء</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(summary?.total_customers ?? 0)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-v2-ink-3">مجموعات التكرار المحتمل</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(summary?.duplicate_groups ?? 0)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-v2-ink-3">عملاء في مجموعات التكرار</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(summary?.duplicate_customers ?? 0)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-v2-ink-3">عملاء بلا بلوك</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(summary?.missing_block_customers ?? 0)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-v2-ink-3">أرقام منزل غير صحيحة</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(summary?.invalid_house_customers ?? 0)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-v2-ink-3">عملاء باسم «غير معروف»</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(summary?.unknown_name_customers ?? 0)}</p>
            </Card>
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold">مرشحو التكرار</h2>
              <span className="text-xs text-v2-ink-3">
                اقتراحات للمراجعة وليست تكراراً مؤكداً.
              </span>
            </div>
            {duplicates.items.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-v2-line p-4 text-sm text-v2-ink-3 dark:border-v2-line dark:text-v2-ink-3">
                لا توجد مجموعات تكرار محتملة.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {duplicates.items.map((group) => {
                  const source = group.members[1] ?? group.members[0]
                  return (
                    <li key={group.group_key}>
                      <Card className="p-4">
                        <p className="font-medium">{group.name} · البلوك {group.block}</p>
                        <p className="text-xs text-v2-ink-3">
                          {group.member_count} عملاء
                        </p>
                        <ul className="mt-2 divide-y divide-v2-line dark:divide-v2-line">
                          {group.members.map((member) => {
                            const other = group.members.find((item) => item.id !== member.id) ?? source
                            return (
                              <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                                <Link className="text-brand underline-offset-2 hover:underline" to={`/customers/${member.id}`}>
                                  <HouseNumber value={member.canonical_house_number} /> · {member.full_name}
                                </Link>
                                <span className="text-xs text-v2-ink-3">
                                  {formatNumber(member.attachment_count)} مستندات · {formatDateTime(member.updated_at)}
                                </span>
                                {CUSTOMER_MERGING_ENABLED ? (
                                  <Link
                                    className="rounded-lg border border-v2-line px-2 py-1 text-xs font-medium text-brand dark:border-v2-line"
                                    to={`/customers/${member.id}?mergeSource=${other.id}`}
                                  >
                                    اجعله الهدف
                                  </Link>
                                ) : null}
                              </li>
                            )
                          })}
                        </ul>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="mt-3 flex items-center justify-between text-sm text-v2-ink-3">
              <span>{pageLabel(duplicates.page, duplicatePages)}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={groupPage <= 1} onClick={() => setGroupPage((value) => Math.max(1, value - 1))}>السابق</Button>
                <Button variant="secondary" size="sm" disabled={groupPage >= duplicatePages} onClick={() => setGroupPage((value) => value + 1)}>التالي</Button>
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-serif text-xl font-bold">عملاء بلا بلوك</h2>
            <p className="text-xs text-v2-ink-3">البلوك اختياري؛ هذه قائمة للمراجعة فقط.</p>
            {missing.items.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-v2-line p-4 text-sm text-v2-ink-3 dark:border-v2-line dark:text-v2-ink-3">
                لا يوجد عملاء بلا بلوك.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {missing.items.map((item) => (
                  <li key={item.id}>
                    <Card className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <Link className="text-brand underline-offset-2 hover:underline" to={`/customers/${item.id}`}>
                        <HouseNumber value={item.canonical_house_number} /> · {item.full_name}
                      </Link>
                      <span className="text-xs text-v2-ink-3">
                        {formatNumber(item.attachment_count)} مستندات
                      </span>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex items-center justify-between text-sm text-v2-ink-3">
              <span>{pageLabel(missing.page, missingPages)}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={missingPage <= 1} onClick={() => setMissingPage((value) => Math.max(1, value - 1))}>السابق</Button>
                <Button variant="secondary" size="sm" disabled={missingPage >= missingPages} onClick={() => setMissingPage((value) => value + 1)}>التالي</Button>
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-serif text-xl font-bold">أرقام منزل غير صحيحة</h2>
            <p className="text-xs text-v2-ink-3">
              أرقام تحتوي حروفاً أو رموزاً. رقم المنزل يجب أن يكون أرقاماً وشرطات فقط.
            </p>
            {invalid.items.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-v2-line p-4 text-sm text-v2-ink-3 dark:border-v2-line dark:text-v2-ink-3">
                لا توجد أرقام منزل غير صحيحة.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {invalid.items.map((item) => (
                  <li key={item.id}>
                    <Card className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <Link className="text-brand underline-offset-2 hover:underline" to={`/customers/${item.id}`}>
                        <HouseNumber value={item.canonical_house_number} /> · {item.full_name}
                      </Link>
                      <span className="text-xs text-v2-ink-3">
                        البلوك {item.block} · {formatNumber(item.attachment_count)} مستندات
                      </span>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex items-center justify-between text-sm text-v2-ink-3">
              <span>{pageLabel(invalid.page, invalidPages)}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={invalidPage <= 1} onClick={() => setInvalidPage((value) => Math.max(1, value - 1))}>السابق</Button>
                <Button variant="secondary" size="sm" disabled={invalidPage >= invalidPages} onClick={() => setInvalidPage((value) => value + 1)}>التالي</Button>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
