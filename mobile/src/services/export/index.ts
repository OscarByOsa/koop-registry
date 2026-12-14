/**
 * Экспорт: PDF, PNG, Excel, JSON — с нативным share sheet.
 *
 * Каждый формат собирается из одного `ExportDoc` (`src/services/export.ts`),
 * поэтому колонки PDF и Excel совпадают по определению.
 *
 *  PDF   — expo-print: печатаем HTML в A4, печать Кооперата — картинкой.
 *  PNG   — react-native-view-shot: снимаем отрисованный документ.
 *  Excel — SheetJS: книга с листом на каждую таблицу.
 *  JSON  — резервная копия в формате сайта.
 *
 * Файловый API — новый (SDK 54): `File` / `Paths` вместо `cacheDirectory` и
 * `EncodingType`. Старый API помечен deprecated и в типах уже отсутствует.
 *
 * Все файлы пишутся в кэш приложения и отдаются в share sheet: агент сам
 * решает, уйдёт это в Telegram, Discord или на флешку курьера.
 */

import * as Print from 'expo-print'
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { captureRef } from 'react-native-view-shot'
import * as XLSX from 'xlsx'
import type { RefObject } from 'react'
import type { View } from 'react-native'
import type { ExportDoc } from '../export.ts'
import { exportFilename, toSheets } from '../export.ts'
import { backupJson } from '../../db/site.ts'
import type { Registry } from '../../model.ts'
import { docToHtml } from './html.ts'

export { docToHtml, esc, PRINT_CSS } from './html.ts'

/* ==========================================================================
   ФАЙЛЫ
   ========================================================================== */

/**
 * Каталог экспорта внутри кэша.
 * Отдельная папка, чтобы ротация файлов не мешала другим данным приложения.
 */
function exportDir(): Directory {
  const dir = new Directory(Paths.cache, 'exports')
  if (!dir.exists) dir.create({ intermediates: true })
  return dir
}

/**
 * Заменяет файл, если он уже есть.
 * `File.write`/`create` падают на существующем файле, а имя у нас датировано —
 * повторная выгрузка в тот же день должна просто перезаписать.
 */
function replaceFile(name: string): File {
  const file = new File(exportDir(), name)
  if (file.exists) file.delete()
  file.create()
  return file
}

/* ==========================================================================
   ПЕЧАТЬ КООПЕРАТА
   ========================================================================== */

/**
 * Печать в PNG data-URI.
 * SVG нельзя вставить в PDF напрямую, поэтому на устройстве он растеризуется
 * через react-native-svg; здесь — контракт, который реализует экран.
 */
export async function loadSealDataUri(loader: () => Promise<string | null>): Promise<string | null> {
  try {
    return await loader()
  } catch {
    // Без печати документ всё равно валиден — это не повод его не отдавать.
    return null
  }
}

/* ==========================================================================
   ОТПРАВКА
   ========================================================================== */

/** Открывает нативный share sheet. */
export async function shareFile(uri: string, mimeType: string, dialogTitle: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false
  await Sharing.shareAsync(uri, { mimeType, dialogTitle, UTI: mimeType })
  return true
}

/* ==========================================================================
   ФОРМАТЫ
   ========================================================================== */

/** PDF из документа. Возвращает путь к файлу. */
export async function exportPdf(
  doc: ExportDoc,
  sealLoader: () => Promise<string | null>,
  kind: string
): Promise<string> {
  const seal = doc.seal ? await loadSealDataUri(sealLoader) : null
  const { uri } = await Print.printToFileAsync({
    html: docToHtml(doc, seal),
    width: 595,
    height: 842,
    margins: { left: 34, right: 34, top: 40, bottom: 48 },
  })

  // expo-print пишет во временный файл — переносим под осмысленным именем.
  const target = replaceFile(exportFilename(kind, 'pdf', doc.generatedAt))
  const printed = new File(uri)
  printed.move(target)
  return target.uri
}

/** PNG с отрисованного представления документа. */
export async function exportPng(viewRef: RefObject<View | null>, doc: ExportDoc, kind: string): Promise<string> {
  if (!viewRef.current) throw new Error('документ не отрисован')
  const tmp = await captureRef(viewRef, {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
  })
  const target = replaceFile(exportFilename(kind, 'png', doc.generatedAt))
  const captured = new File(tmp)
  captured.move(target)
  return target.uri
}

/** Excel: лист на каждую таблицу документа. */
export async function exportExcel(doc: ExportDoc, kind: string): Promise<string> {
  const sheets = toSheets(doc)
  if (!sheets.length) throw new Error('в документе нет таблиц для Excel')

  const wb = XLSX.utils.book_new()
  for (const sheet of sheets) {
    const aoa: (string | number)[][] = [sheet.header, ...sheet.rows]
    if (sheet.footer) aoa.push(sheet.footer)
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = sheet.cols
    XLSX.utils.book_append_sheet(wb, ws, sheet.name)
  }

  // SheetJS отдаёт base64 — пишем байтами, чтобы не зависеть от кодировок.
  const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string
  const target = replaceFile(exportFilename(kind, 'xlsx', doc.generatedAt))
  target.write(base64ToBytes(base64))
  return target.uri
}

/** JSON-копия реестра в формате сайта. */
export async function exportRegistryJson(registry: Registry, kind = 'backup'): Promise<string> {
  const target = replaceFile(exportFilename(kind, 'json', new Date().toISOString()))
  target.write(backupJson(registry))
  return target.uri
}

/** base64 → байты. Hermes не имеет `Buffer`, поэтому декодируем вручную. */
export function base64ToBytes(base64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '')
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let buffer = 0
  let bits = 0
  let pos = 0
  for (const ch of clean) {
    const value = alphabet.indexOf(ch)
    if (value === -1) continue
    buffer = (buffer << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out[pos++] = (buffer >> bits) & 0xff
    }
  }
  return out.subarray(0, pos)
}

/** MIME по расширению — для share sheet. */
export function mimeFor(ext: string): string {
  switch (ext) {
    case 'pdf':
      return 'application/pdf'
    case 'png':
      return 'image/png'
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    case 'json':
      return 'application/json'
    default:
      return 'application/octet-stream'
  }
}

/** Универсальный запуск экспорта + отправка. */
export async function exportAndShare(
  format: 'pdf' | 'png' | 'xlsx',
  doc: ExportDoc,
  kind: string,
  opts: {
    sealLoader: () => Promise<string | null>
    viewRef?: RefObject<View | null>
  }
): Promise<{ shared: boolean; uri: string }> {
  let uri: string
  if (format === 'pdf') uri = await exportPdf(doc, opts.sealLoader, kind)
  else if (format === 'xlsx') uri = await exportExcel(doc, kind)
  else {
    if (!opts.viewRef) throw new Error('для PNG нужно отрисованное представление')
    uri = await exportPng(opts.viewRef, doc, kind)
  }
  const shared = await shareFile(uri, mimeFor(format === 'xlsx' ? 'xlsx' : format), doc.title)
  return { shared, uri }
}
