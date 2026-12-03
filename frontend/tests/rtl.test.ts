import { describe, expect, it } from 'vitest'

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import indexHtml from '../index.html?raw'

const indexCss = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

describe('Arabic RTL foundation', () => {
  it('declares Arabic RTL at the document level', () => {
    expect(indexHtml).toContain('lang="ar"')
    expect(indexHtml).toContain('dir="rtl"')
    expect(indexHtml).toContain('<title>سجل العملاء</title>')
    expect(indexHtml).toContain('apple-mobile-web-app-title')
    expect(indexHtml).toContain('سجل العملاء')
  })

  it('self-hosts the Arabic fonts', () => {
    expect(indexCss).toContain("font-family: 'Amiri'")
    expect(indexCss).toContain("font-family: 'IBM Plex Sans Arabic'")
    expect(indexCss).toContain('/fonts/amiri-400-arabic.woff2')
    expect(indexCss).toContain('/fonts/ibm-plex-sans-arabic-400-arabic.woff2')
  })
})
