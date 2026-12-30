import { describe, expect, it } from 'vitest'

import { ApiError } from '../src/lib/api'
import { errorMessage } from '../src/lib/errorMessages'

describe('errorMessage', () => {
  it('names the existing customer for a duplicate house number', () => {
    const error = new ApiError(409, 'duplicate_house_number', 'dup', {
      existing_customer_name: 'أحمد علي',
    })
    expect(errorMessage(error)).toBe('رقم المنزل مسجل مسبقاً باسم أحمد علي.')
  })

  it('explains forbidden access and falls back to Arabic', () => {
    expect(errorMessage(new ApiError(403, 'forbidden', 'nope'))).toBe(
      'لا تملك الصلاحية المطلوبة لهذا الإجراء.',
    )
    expect(errorMessage(new Error('boom'))).toBe('تعذر إكمال العملية. حاول مرة أخرى.')
  })
})
