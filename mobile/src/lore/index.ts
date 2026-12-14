/**
 * Лор-словарь: термины, названия ролей, подписи статусов.
 *
 * Вынесено из экранов, чтобы формулировки были едиными и чтобы их можно было
 * проверить тестом: интерфейс Кооперата говорит на своём языке, а не на языке
 * абстрактного «CRM».
 */

/** Названия вкладок — как в веб-версии, с поправкой на лор. */
export const TABS = [
  { key: 'catalog', title: 'Каталог', icon: 'list' },
  { key: 'auto', title: 'Крафт авто', icon: 'tool' },
  { key: 'craft', title: 'Рецепты', icon: 'grid' },
  { key: 'armor', title: 'Броня тир-5', icon: 'shield' },
  { key: 'faction', title: 'Склад фракции', icon: 'warehouse' },
  { key: 'agents', title: 'Склады агентов', icon: 'users' },
] as const

export type TabKey = (typeof TABS)[number]['key']

/** Экран, доступный из настроек/меню, но не из таб-бара. */
export const EXTRA_SCREENS = [
  { key: 'relics', title: 'Реестр реликвий' },
  { key: 'audit', title: 'История изменений' },
  { key: 'settings', title: 'Настройки' },
  { key: 'deficit', title: 'Дефицит' },
  { key: 'shadow', title: 'Теневой журнал' },
] as const

/** Статусы сети — язык Пустошей. */
export const NETWORK_LORE = {
  online: 'связь с Эдемом',
  offline: 'тишина в эфире',
  syncing: 'караван в пути',
  error: 'помехи в эфире',
} as const

/** Подписи доверия к агенту. */
export const TRUST_LORE = {
  trusted: 'доверенный агент',
  neutral: 'без отметки',
  watched: 'под наблюдением',
} as const

/** Уровни риска сделки. */
export const RISK_LORE = {
  normal: 'обычная сделка',
  gray: 'серая сделка',
  relic: 'реликвия',
} as const

/** Происхождение товара. */
export const ORIGIN_LORE = {
  wasteland: 'Пустоши',
  eden: 'Эдем',
  unknown: 'неизвестно',
} as const

/** Типы операций в аудите. */
export const AUDIT_LORE = {
  price: 'цена',
  stock: 'склад',
  resource: 'ресурс',
  agent: 'агент',
  check: 'отметка',
  import: 'импорт',
  reset: 'сброс прайса',
  role: 'роль',
} as const

/** Предупреждения, которые обязан показать интерфейс. */
export const WARNINGS = {
  lowStock: 'Запас на исходе',
  deficit: 'Дефицит по Кооперату',
  grayDeal: 'Серая сделка: нужна отметка в журнале',
  relicDeal: 'Реликвия: отдельный учёт и проверка',
  noConnection: 'Связи нет — правки уйдут караваном позже',
  syncFailed: 'Часть правок не ушла. Повторим, когда эфир очистится',
  agentSilent: 'Молчание агента',
  priceJump: 'Цена изменилась резко',
} as const

/** Пустые состояния — вместо «No data». */
export const EMPTY = {
  catalog: 'Прайс пуст. Добавьте ресурс или импортируйте резервную копию',
  stock: 'Склад пуст',
  agents: 'Агентов пока нет',
  audit: 'Журнал пуст',
  relics: 'Реликвий на складах нет',
  search: 'Ничего не найдено. Измените запрос или фильтры',
  deficit: 'Дефицита нет — склады закрывают потребность',
} as const

/** Подписи действий. */
export const ACTIONS = {
  save: 'Сохранить',
  cancel: 'Отмена',
  delete: 'Удалить',
  add: 'Добавить',
  edit: 'Изменить',
  close: 'Закрыть',
  confirm: 'Подтвердить',
  importJson: 'Импорт JSON',
  exportJson: 'Экспорт JSON',
  exportPdf: 'PDF',
  exportPng: 'PNG',
  exportExcel: 'Excel',
  resetPrices: 'Сброс к прайсу',
  editMode: 'Режим редактирования',
  scanQr: 'Сканировать QR',
  share: 'Отправить',
} as const

/** Единицы, которые реально встречаются в прайсе. */
export const UNITS = ['шт', 'кг', 'л', 'м'] as const

/** Футер приложения — как на сайте. */
export const FOOTER = 'Кооперат · валюта: гайка · данные хранятся локально · экспорт с печатью Кооперата'

/** Короткие тексты онбординга. */
export const ONBOARDING = {
  title: 'Реестр Кооперата',
  subtitle: 'Контроль торговли в Пустошах',
  stepRole: 'Кто вы в Кооперате?',
  stepSync: 'Связь с Эдемом',
  stepSyncHint: 'Без сети приложение работает полностью. Синхронизация — когда появится эфир.',
  stepBiometry: 'Вход по отпечатку',
  stepBiometryHint: 'Быстрее, чем пароль, и не нужно снимать перчатки',
} as const
