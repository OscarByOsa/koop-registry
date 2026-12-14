/**
 * Переключатель режима редактирования.
 *
 * На сайте это кнопка в шапке с паролем. В приложении роль уже определяет
 * права, поэтому пароль не нужен — но нужна ЯВНАЯ кнопка, иначе агент не
 * понимает, почему поля не редактируются.
 *
 * Состояния:
 *  - роль без прав (Наблюдатель) — кнопки нет;
 *  - правки выключены — «Правка» с иконкой замка;
 *  - правки включены — акцентная кнопка «Правка вкл.» и подсказка в баннере.
 */

import { Pressable } from 'react-native'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useStore } from '../store/useStore.ts'
import { can } from '../core/permissions.ts'
import { Txt } from './ui.tsx'
import { Icon } from './Icon.tsx'
import { haptic } from '../services/native.ts'

/** Есть ли у текущей роли право вообще что-то менять. */
export function useCanEdit(): boolean {
  const role = useStore((s) => s.settings.role)
  return (
    can(role, 'price.write') ||
    can(role, 'stock.faction.write') ||
    can(role, 'stock.own.write') ||
    can(role, 'relic.write') ||
    can(role, 'catalog.write')
  )
}

export function EditToggle() {
  const theme = useTheme()
  const editMode = useStore((s) => s.settings.editMode)
  const setSettings = useStore((s) => s.setSettings)
  const setBanner = useStore((s) => s.setBanner)
  const allowed = useCanEdit()

  if (!allowed) return null

  const toggle = async () => {
    const next = !editMode
    await setSettings({ editMode: next })
    haptic.commit()
    setBanner({
      text: next
        ? 'Правки включены: меняйте цены и количества'
        : 'Правки выключены: реестр только для чтения',
      tone: next ? 'success' : 'info',
    })
  }

  return (
    <Pressable
      onPress={() => void toggle()}
      accessibilityRole="switch"
      accessibilityState={{ checked: editMode }}
      accessibilityLabel={editMode ? 'Выключить режим редактирования' : 'Включить режим редактирования'}
      style={({ pressed }) => ({
        minHeight: theme.touch.min,
        paddingHorizontal: theme.spacing(3),
        borderRadius: theme.radius.m,
        backgroundColor: editMode ? theme.colors.accent : theme.colors.panel,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing(2),
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon
        name={editMode ? 'unlock' : 'lock'}
        size={16}
        color={editMode ? theme.colors.onAccent : theme.colors.textDim}
      />
      <Txt size="s" bold color={editMode ? theme.colors.onAccent : theme.colors.textDim}>
        {editMode ? 'Правка вкл.' : 'Правка'}
      </Txt>
    </Pressable>
  )
}
