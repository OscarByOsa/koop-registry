/**
 * Рендер документа в HTML для печати/PDF.
 *
 * Вынесено из `services/export/index.ts` намеренно: сам HTML — чистая функция
 * от `ExportDoc`, поэтому его можно проверить тестом, а не глазами на телефоне.
 * `expo-print` получает уже готовую строку.
 *
 * Печать светлая всегда: тёмный документ на бумаге и в чужом PDF нечитаем.
 */

import type { ExportDoc } from '../export.ts'
import { footerNote } from '../export.ts'

/** Экранирование: в названиях ресурсов встречаются кавычки и амперсанды. */
export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;'
  )
}

/** Встроенные стили печати: A4, светлый лист, тёмная шапка таблицы. */
export const PRINT_CSS = `
  @page { size: A4; margin: 14mm 12mm 18mm 12mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
    color: #10171b; font-size: 10.5pt; margin: 0;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  h1 { font-size: 17pt; margin: 0 0 2mm; letter-spacing: .2px; }
  .sub { color: #5b6b72; font-size: 9pt; margin-bottom: 5mm; }
  .rule { border-top: 1.2pt solid #a8720a; margin-bottom: 5mm; }
  h2 { font-size: 11pt; color: #8a5a06; margin: 6mm 0 1.5mm; }
  .hint { color: #6b7a80; font-size: 8.5pt; margin-bottom: 2mm; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  thead th {
    background: #1b272e; color: #ffc465; text-align: left;
    padding: 1.6mm 2mm; font-size: 8.5pt; font-weight: 600;
  }
  tbody td { padding: 1.4mm 2mm; border-bottom: .3pt solid #dde5e4; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #f6f9f8; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  tfoot td { font-weight: 700; padding: 2mm; border-top: 1pt solid #1b272e; }
  .stats { display: flex; gap: 4mm; margin-bottom: 4mm; flex-wrap: wrap; }
  .stat { border: .4pt solid #cfdad8; border-radius: 2mm; padding: 2.5mm 3.5mm; min-width: 40mm; }
  .stat .label { color: #6b7a80; font-size: 8pt; text-transform: uppercase; letter-spacing: .4px; }
  .stat .value { font-size: 13pt; font-weight: 700; margin-top: 1mm; }
  .stat .hint { font-size: 8pt; margin: 0; }
  .footer { margin-top: 8mm; color: #7b8f95; font-size: 8pt; border-top: .3pt solid #dde5e4; padding-top: 2mm; }
  .seal { position: fixed; right: 10mm; bottom: 8mm; width: 22mm; opacity: .45; }
`

/** Рендер одной секции. */
export function renderSection(section: ExportDoc['sections'][number]): string {
  if (section.kind === 'stats') {
    const items = section.items
      .map(
        (i) =>
          `<div class="stat"><div class="label">${esc(i.label)}</div>` +
          `<div class="value">${esc(i.value)}</div>` +
          `${i.hint ? `<div class="hint">${esc(i.hint)}</div>` : ''}</div>`
      )
      .join('')
    return `<h2>${esc(section.title)}</h2><div class="stats">${items}</div>`
  }

  const cellClass = (i: number): string => (section.columns[i]?.numeric ? 'num' : '')

  const head = section.columns
    .map((c) => `<th class="${c.numeric ? 'num' : ''}">${esc(c.title)}</th>`)
    .join('')

  const body = section.rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, i) => `<td class="${cellClass(i)}">${esc(String(cell ?? ''))}</td>`)
          .join('')}</tr>`
    )
    .join('')

  const foot = section.footer
    ? `<tfoot><tr>${section.footer
        .map((cell, i) => `<td class="${cellClass(i)}">${esc(String(cell ?? ''))}</td>`)
        .join('')}</tr></tfoot>`
    : ''

  return (
    `<h2>${esc(section.title)}</h2>` +
    `${section.subtitle ? `<div class="hint">${esc(section.subtitle)}</div>` : ''}` +
    `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table>`
  )
}

/**
 * Полный HTML документа.
 * `sealDataUri` — растрированная печать Кооперата (PNG data-URI) или null.
 */
export function docToHtml(doc: ExportDoc, sealDataUri: string | null = null): string {
  const sections = doc.sections.map(renderSection).join('')
  const seal = doc.seal && sealDataUri ? `<img class="seal" src="${sealDataUri}" alt="" />` : ''
  return (
    `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8" />` +
    `<title>${esc(doc.title)}</title><style>${PRINT_CSS}</style></head>` +
    `<body>` +
    `<h1>${esc(doc.title)}</h1>` +
    `<div class="sub">${esc(doc.subtitle)}</div>` +
    `<div class="rule"></div>` +
    `${sections}` +
    `<div class="footer">${esc(footerNote())}</div>` +
    `${seal}` +
    `</body></html>`
  )
}
