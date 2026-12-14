/**
 * i18n: RU (по умолчанию) и EN.
 *
 * Заложено архитектурно: все строки интерфейса идут через `t()`, поэтому
 * добавление языка — это добавление словаря, а не правка экранов. Лор-термины
 * («гайка», «Эдем») не переводятся буквально: в EN они остаются именами
 * собственными (Gayka, Eden), иначе мир перестаёт быть собой.
 */

export type Lang = 'ru' | 'en'

/** Словарь: плоские ключи, чтобы не тащить вложенность. */
export type Dict = Record<string, string>

const ru: Dict = {
  'app.title': 'Реестр Кооперата',
  'app.subtitle': 'Контроль торговли в Пустошах',

  // Короткие подписи для таб-бара: шесть вкладок на узком экране.
  // Полные названия экранов заданы в заголовках (ScreenHeader).
  'tab.catalog': 'Каталог',
  'tab.auto': 'Авто',
  'tab.craft': 'Рецепты',
  'tab.armor': 'Броня',
  'tab.faction': 'Фракция',
  'tab.agents': 'Агенты',

  'screen.relics': 'Реестр реликвий',
  'screen.audit': 'История изменений',
  'screen.settings': 'Настройки',
  'screen.deficit': 'Дефицит',
  'screen.shadow': 'Теневой журнал',

  'net.online': 'связь с Эдемом',
  'net.offline': 'тишина в эфире',
  'net.syncing': 'караван в пути',
  'net.error': 'помехи в эфире',

  'risk.normal': 'обычная сделка',
  'risk.gray': 'серая сделка',
  'risk.relic': 'реликвия',
  'origin.wasteland': 'Пустоши',
  'origin.eden': 'Эдем',
  'origin.unknown': 'неизвестно',

  'trust.trusted': 'доверенный агент',
  'trust.neutral': 'без отметки',
  'trust.watched': 'под наблюдением',

  'role.chief': 'Глава Кооперата',
  'role.officer': 'Офицер',
  'role.agent': 'Агент',
  'role.observer': 'Наблюдатель',
  'role.keeper': 'Хранитель реликвий',

  'action.save': 'Сохранить',
  'action.cancel': 'Отмена',
  'action.delete': 'Удалить',
  'action.add': 'Добавить',
  'action.edit': 'Изменить',
  'action.confirm': 'Подтвердить',
  'action.import': 'Импорт JSON',
  'action.export': 'Экспорт JSON',
  'action.pdf': 'PDF',
  'action.png': 'PNG',
  'action.excel': 'Excel',
  'action.resetPrices': 'Сброс к прайсу',
  'action.editMode': 'Режим редактирования',
  'action.scan': 'Сканировать QR',
  'action.share': 'Отправить',

  'empty.catalog': 'Прайс пуст. Добавьте ресурс или импортируйте резервную копию',
  'empty.stock': 'Склад пуст',
  'empty.agents': 'Агентов пока нет',
  'empty.audit': 'Журнал пуст',
  'empty.relics': 'Реликвий на складах нет',
  'empty.search': 'Ничего не найдено. Измените запрос или фильтры',

  'warn.gray': 'Серая сделка: нужна отметка в журнале',
  'warn.relic': 'Реликвия: отдельный учёт и проверка',
  'warn.offline': 'Связи нет — правки уйдут караваном позже',

  'field.name': 'Название',
  'field.price': 'Цена в гайках',
  'field.qty': 'Количество',
  'field.type': 'Тип',
  'field.tier': 'Редкость',
  'field.origin': 'Происхождение',
  'field.risk': 'Уровень риска',
  'field.supplier': 'Поставщик',
  'field.note': 'Комментарий',
  'field.agent': 'Агент',
  'field.role': 'Роль',
  'field.search': 'Поиск по названию, ID или типу…',

  'stats.total': 'Стоимость',
  'stats.positions': 'Позиций',
  'stats.relicShare': 'Доля реликвий',
  'stats.covered': 'Есть на складе',

  'settings.theme': 'Тема',
  'settings.theme.dark': 'Тёмная',
  'settings.theme.light': 'Светлая',
  'settings.accent': 'Акцент',
  'settings.lang': 'Язык',
  'settings.fontScale': 'Размер шрифта',
  'settings.role': 'Роль в Кооперате',
  'settings.sync': 'Синхронизация',
  'settings.backup': 'Резервные копии',
  'settings.logout': 'Выйти',

  'sync.pending': 'в очереди',
  'sync.lastSync': 'Последняя синхронизация',
  'sync.never': 'ещё не было',
  'sync.now': 'Синхронизировать',

  'onboarding.title': 'Реестр Кооперата',
  'onboarding.role': 'Кто вы в Кооперате?',
  'onboarding.sync': 'Связь с Эдемом',
  'onboarding.syncHint': 'Без сети приложение работает полностью. Синхронизация — когда появится эфир.',
  'onboarding.biometry': 'Вход по отпечатку',
  'onboarding.biometryHint': 'Быстрее, чем пароль, и не нужно снимать перчатки',

  'footer.note': 'Кооперат · валюта: гайка · данные хранятся локально · экспорт с печатью Кооперата',
}

const en: Dict = {
  'app.title': 'Cooperative Registry',
  'app.subtitle': 'Trade control in the Wastelands',

  'tab.catalog': 'Catalog',
  'tab.auto': 'Auto craft',
  'tab.craft': 'Recipes',
  'tab.armor': 'Tier-5 armor',
  'tab.faction': 'Faction stock',
  'tab.agents': 'Agent stock',

  'screen.relics': 'Relic registry',
  'screen.audit': 'Change history',
  'screen.settings': 'Settings',
  'screen.deficit': 'Deficit',
  'screen.shadow': 'Shadow ledger',

  'net.online': 'Eden link',
  'net.offline': 'silence in the ether',
  'net.syncing': 'caravan en route',
  'net.error': 'interference',

  'risk.normal': 'ordinary deal',
  'risk.gray': 'grey deal',
  'risk.relic': 'relic',
  'origin.wasteland': 'Wastelands',
  'origin.eden': 'Eden',
  'origin.unknown': 'unknown',

  'trust.trusted': 'trusted agent',
  'trust.neutral': 'unmarked',
  'trust.watched': 'under watch',

  'role.chief': 'Head of the Cooperative',
  'role.officer': 'Officer',
  'role.agent': 'Agent',
  'role.observer': 'Observer',
  'role.keeper': 'Relic keeper',

  'action.save': 'Save',
  'action.cancel': 'Cancel',
  'action.delete': 'Delete',
  'action.add': 'Add',
  'action.edit': 'Edit',
  'action.confirm': 'Confirm',
  'action.import': 'Import JSON',
  'action.export': 'Export JSON',
  'action.pdf': 'PDF',
  'action.png': 'PNG',
  'action.excel': 'Excel',
  'action.resetPrices': 'Reset to price list',
  'action.editMode': 'Edit mode',
  'action.scan': 'Scan QR',
  'action.share': 'Share',

  'empty.catalog': 'Price list is empty. Add a resource or import a backup',
  'empty.stock': 'Warehouse is empty',
  'empty.agents': 'No agents yet',
  'empty.audit': 'Ledger is empty',
  'empty.relics': 'No relics in stock',
  'empty.search': 'Nothing found. Change the query or filters',

  'warn.gray': 'Grey deal: a ledger note is required',
  'warn.relic': 'Relic: separate accounting and verification',
  'warn.offline': 'No link — edits will travel with the next caravan',

  'field.name': 'Name',
  'field.price': 'Price in gayka',
  'field.qty': 'Quantity',
  'field.type': 'Type',
  'field.tier': 'Rarity',
  'field.origin': 'Origin',
  'field.risk': 'Risk level',
  'field.supplier': 'Supplier',
  'field.note': 'Comment',
  'field.agent': 'Agent',
  'field.role': 'Role',
  'field.search': 'Search by name, ID or type…',

  'stats.total': 'Value',
  'stats.positions': 'Positions',
  'stats.relicShare': 'Relic share',
  'stats.covered': 'In stock',

  'settings.theme': 'Theme',
  'settings.theme.dark': 'Dark',
  'settings.theme.light': 'Light',
  'settings.accent': 'Accent',
  'settings.lang': 'Language',
  'settings.fontScale': 'Font size',
  'settings.role': 'Role in the Cooperative',
  'settings.sync': 'Sync',
  'settings.backup': 'Backups',
  'settings.logout': 'Sign out',

  'sync.pending': 'queued',
  'sync.lastSync': 'Last sync',
  'sync.never': 'never',
  'sync.now': 'Sync now',

  'onboarding.title': 'Cooperative Registry',
  'onboarding.role': 'Who are you in the Cooperative?',
  'onboarding.sync': 'Eden link',
  'onboarding.syncHint': 'The app works fully offline. Sync happens when the ether returns.',
  'onboarding.biometry': 'Fingerprint sign-in',
  'onboarding.biometryHint': 'Faster than a password, and no need to remove gloves',

  'footer.note': 'Cooperative · currency: gayka · data stored locally · export carries the seal',
}

const DICTS: Record<Lang, Dict> = { ru, en }

/** Перевод с fallback на ключ: непереведённая строка видна, а не исчезает. */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const dict = DICTS[lang] ?? ru
  let s = dict[key] ?? DICTS.ru[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
  }
  return s
}

/** Создаёт функцию `t` для текущего языка. */
export function makeT(lang: Lang) {
  return (key: string, vars?: Record<string, string | number>): string => translate(lang, key, vars)
}

export type T = ReturnType<typeof makeT>

/** Все ключи, которые обязаны существовать в каждом словаре. */
export function keysOf(lang: Lang): string[] {
  return Object.keys(DICTS[lang] ?? {})
}

export const LANGS: readonly Lang[] = ['ru', 'en']
