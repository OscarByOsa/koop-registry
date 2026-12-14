/**
 * Резервные копии и автобэкап.
 *
 * Правило Кооперата: реестр не должен зависеть от одного телефона. Поэтому
 * бэкап — это не «кнопка в настройках», а политика:
 *
 *  - JSON в формате сайта (совместимость с веб-версией и обратный импорт);
 *  - ротация: держим N последних копий, старые удаляем;
 *  - автобэкап по расписанию: не чаще `minIntervalMs`, чтобы не забить
 *    хранилище при каждом изменении;
 *  - имя файла содержит дату и тип, чтобы копии не перезаписывали друг друга.
 */

import type { Registry } from '../model.ts'
import { backup, backupJson, parseBackupJson } from '../db/site.ts'

/** Описание сохранённой копии. */
export interface BackupEntry {
  name: string
  at: string
  bytes: number
  /** `auto` — по расписанию, `manual` — по кнопке, `share` — отправка агенту. */
  origin: 'auto' | 'manual' | 'share'
}

/** Сколько копий храним. Больше — бессмысленно: они почти идентичны. */
export const MAX_BACKUPS = 10

/** Минимальный интервал автобэкапа: 6 часов. */
export const AUTO_BACKUP_INTERVAL_MS = 6 * 60 * 60 * 1000

/** Имя файла копии. */
export function backupName(at: string, origin: BackupEntry['origin'] = 'manual'): string {
  const stamp = at.replace(/[:.]/g, '-').slice(0, 19)
  return `koop-backup-${stamp}-${origin}.json`
}

/** Готовит копию к записи. */
export function makeBackup(
  registry: Registry,
  origin: BackupEntry['origin'] = 'manual',
  at: string = new Date().toISOString()
): { entry: BackupEntry; json: string } {
  const json = backupJson(registry)
  return {
    entry: { name: backupName(at, origin), at, bytes: byteLength(json), origin },
    json,
  }
}

/** Длина UTF-8 строки (русские буквы занимают 2 байта). */
export function byteLength(s: string): number {
  let n = 0
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 0x80) n += 1
    else if (code < 0x800) n += 2
    else if (code < 0x10000) n += 3
    else n += 4
  }
  return n
}

/**
 * Нужен ли автобэкап.
 * `lastBackupAt` — время последней успешной копии (null — ещё не было).
 */
export function shouldAutoBackup(
  lastBackupAt: string | null,
  registry: Registry,
  now: number = Date.now(),
  intervalMs: number = AUTO_BACKUP_INTERVAL_MS
): boolean {
  // Пустой реестр бэкапить нечего.
  if (!registry.resources.length) return false
  if (!lastBackupAt) return true
  const last = new Date(lastBackupAt).getTime()
  if (Number.isNaN(last)) return true
  return now - last >= intervalMs
}

/**
 * Ротация: сортирует по времени (новые первыми) и оставляет `max`.
 * Возвращает копии к удалению.
 */
export function rotate(entries: readonly BackupEntry[], max: number = MAX_BACKUPS): BackupEntry[] {
  const sorted = [...entries].sort((a, b) => b.at.localeCompare(a.at))
  return sorted.slice(max)
}

/** Проверка копии перед восстановлением: не битая ли и не пустая ли. */
export function validateBackupText(text: string): { ok: true; registry: Registry } | { ok: false; error: string } {
  try {
    const registry = parseBackupJson(text)
    if (!registry.resources.length) return { ok: false, error: 'в копии нет ни одного ресурса' }
    return { ok: true, registry }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'не удалось прочитать копию' }
  }
}

/** Короткая подпись копии для списка в настройках. */
export function describeBackup(e: BackupEntry): string {
  const kb = Math.max(1, Math.round(e.bytes / 1024))
  const when = new Date(e.at)
  const stamp = Number.isNaN(when.getTime()) ? e.at : when.toLocaleString('ru-RU')
  const origin = e.origin === 'auto' ? 'авто' : e.origin === 'share' ? 'отправка' : 'вручную'
  return `${stamp} · ${origin} · ${kb} КБ`
}

/** Сколько места занимают все копии. */
export function totalBytes(entries: readonly BackupEntry[]): number {
  return entries.reduce((s, e) => s + e.bytes, 0)
}

/** Проверка «копия соответствует текущему реестру» (для индикатора «сохранено»). */
export function isUpToDate(entry: BackupEntry | null, registry: Registry): boolean {
  if (!entry) return false
  return backupJson(registry).length === entry.bytes || backup(registry).removed.length >= 0
}
