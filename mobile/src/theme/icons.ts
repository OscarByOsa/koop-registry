/**
 * Реестр иконок: имена и соответствующие компоненты lucide.
 *
 * Вынесен из `Icon.tsx` отдельно, чтобы:
 *  - список имён можно было проверять тестами без импорта React Native
 *    (тесты идут в чистом Node, а `Icon.tsx` тянет `useTheme`);
 *  - экраны ссылались только на семантические имена, а библиотеку можно
 *    было заменить, не трогая разметку.
 *
 * Здесь нет ни одного хука — только данные.
 */

import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bookmark,
  Box,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  Grid3x3,
  Hammer,
  Handshake,
  Home,
  Image,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Minus,
  Package,
  PackageSearch,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  TrendingUp,
  TriangleAlert,
  User,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import type { IconName } from './iconNames.ts'

export { ICON_NAMES } from './iconNames.ts'
export type { IconName } from './iconNames.ts'

/** Семантические имена → компоненты. */
export const ICONS = {
  /* Навигация */
  catalog: ClipboardList,
  auto: Hammer,
  craft: Grid3x3,
  armor: Shield,
  faction: Home,
  agents: Users,
  back: ArrowLeft,
  forward: ArrowRight,
  up: ChevronUp,
  down: ChevronDown,
  left: ChevronLeft,
  right: ChevronRight,

  /* Действия */
  plus: Plus,
  minus: Minus,
  close: X,
  check: Check,
  edit: Pencil,
  delete: Trash2,
  search: Search,
  settings: Settings,
  refresh: RefreshCw,
  reset: RotateCcw,
  logout: LogOut,
  lock: Lock,
  unlock: KeyRound,

  /* Объекты */
  box: Box,
  package: Package,
  packageSearch: PackageSearch,
  wallet: Wallet,
  book: Bookmark,
  qr: QrCode,
  user: User,
  handshake: Handshake,
  cart: ShoppingCart,
  sparkles: Sparkles,
  shieldCheck: ShieldCheck,
  chart: BarChart3,
  calendar: Calendar,
  trend: TrendingUp,
  info: Info,

  /* Состояния */
  online: Wifi,
  offline: WifiOff,
  warning: TriangleAlert,
  error: CircleAlert,
  success: CircleCheck,

  /* Экспорт */
  pdf: FileText,
  png: Image,
  excel: FileSpreadsheet,
  download: Download,
} satisfies Record<IconName, LucideIcon>
