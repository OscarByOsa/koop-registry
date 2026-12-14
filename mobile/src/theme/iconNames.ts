/**
 * Имена иконок — только данные, без единого импорта.
 *
 * Зачем отдельный файл: `lucide-react-native` подтягивает react-native, а
 * тесты идут в чистом Node. Если бы список имён лежал рядом с компонентами,
 * проверить его без устройства было бы нельзя. Здесь же — обычный массив,
 * который читается и тестами, и скриптами проверки.
 *
 * Соответствие «имя → компонент» живёт в `icons.ts`.
 */

export const ICON_NAMES = [
  /* Навигация */
  'catalog',
  'auto',
  'craft',
  'armor',
  'faction',
  'agents',
  'back',
  'forward',
  'up',
  'down',
  'left',
  'right',

  /* Действия */
  'plus',
  'minus',
  'close',
  'check',
  'edit',
  'delete',
  'search',
  'settings',
  'refresh',
  'reset',
  'logout',
  'lock',
  'unlock',

  /* Объекты */
  'box',
  'package',
  'packageSearch',
  'wallet',
  'book',
  'qr',
  'user',
  'handshake',
  'cart',
  'sparkles',
  'shieldCheck',
  'chart',
  'calendar',
  'trend',
  'info',

  /* Состояния */
  'online',
  'offline',
  'warning',
  'error',
  'success',

  /* Экспорт */
  'pdf',
  'png',
  'excel',
  'download',
] as const

export type IconName = (typeof ICON_NAMES)[number]
