/**
 * Правка ресурса: цена, название, тип, редкость, риск, происхождение.
 *
 * Доступна только в режиме редактирования и только ролям с правами.
 * Каждое изменение проходит через мутацию `patchResource`/`setPrice`,
 * поэтому попадает в аудит и очередь синхронизации — «тихих» правок нет.
 *
 * Удаление требует подтверждения и доступно только Главе: на сайте удаление
 * необратимо, и в поле это слишком опасное действие для одного тапа.
 */

import { useState } from 'react'
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useStore, currentActor } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { Banner, Btn, Chip, Panel, ScreenHeader, Txt } from '../components/ui.tsx'
import { Icon } from '../components/Icon.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { can } from '../core/permissions.ts'
import { deleteResource, patchResource, setPrice as setPriceMutation } from '../core/registry.ts'
import { CATS, TIERS } from '../db/seed.ts'
import { tierColor } from '../theme/index.ts'
import { ORIGIN_LORE, RISK_LORE } from '../lore/index.ts'
import { haptic } from '../services/native.ts'
import type { Origin, Risk } from '../model.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>

export function EditResourceScreen() {
  const theme = useTheme()
  const nav = useNavigation<Nav>()
  const route = useRoute<RouteProp<RootStackParamList, 'EditResource'>>()
  const id = route.params.id

  const registry = useStore((s) => s.registry)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)
  const banner = useStore((s) => s.banner)

  const resource = registry.resources.find((r) => r.id === id)
  const actor = currentActor()

  const [name, setName] = useState(resource?.name ?? '')
  const [priceInput, setPriceInput] = useState(String(resource?.price ?? 0))
  const [supplier, setSupplier] = useState(resource?.supplier ?? '')
  const [note, setNote] = useState(resource?.note ?? '')
  const [busy, setBusy] = useState(false)

  if (!resource) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(4) }}>
        <Txt dim>Ресурс не найден</Txt>
      </View>
    )
  }

  const canEditCatalog = can(actor.role, 'catalog.write')
  const canEditPrice = can(actor.role, 'price.write', resource.risk)
  const canDelete = can(actor.role, 'resource.delete')

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
      haptic.success()
      setBanner({ text: label, tone: 'success' })
    } catch (e) {
      haptic.warn()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось сохранить', tone: 'warn' })
    } finally {
      setBusy(false)
    }
  }

  const savePrice = () =>
    run('Цена обновлена', async () => {
      const next = Number(priceInput.replace(/[^\d]/g, ''))
      await apply(setPriceMutation(registry, actor, id, next))
    })

  const saveFields = () =>
    run('Карточка обновлена', async () => {
      await apply(
        patchResource(registry, actor, id, {
          name: name.trim() || resource.name,
          supplier: supplier.trim(),
          note: note.trim() || null,
        })
      )
    })

  const setRisk = (risk: Risk) =>
    run('Уровень риска обновлён', async () => {
      await apply(patchResource(registry, actor, id, { risk }))
    })

  const setOrigin = (origin: Origin) =>
    run('Происхождение обновлено', async () => {
      await apply(patchResource(registry, actor, id, { origin }))
    })

  const setTier = (tier: string) =>
    run('Редкость обновлена', async () => {
      await apply(patchResource(registry, actor, id, { tier }))
    })

  const setCat = (cat: string) =>
    run('Тип обновлён', async () => {
      await apply(patchResource(registry, actor, id, { cat }))
    })

  const toggleHidden = () =>
    run(resource.hidden ? 'Ресурс показан в каталоге' : 'Ресурс скрыт из каталога', async () => {
      await apply(patchResource(registry, actor, id, { hidden: !resource.hidden }))
    })

  const confirmDelete = () => {
    Alert.alert(
      'Удалить ресурс?',
      `«${resource.name}» исчезнет из каталога и со всех складов. Действие попадёт в аудит.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () =>
            void run('Ресурс удалён', async () => {
              await apply(deleteResource(registry, actor, id))
              nav.goBack()
            }),
        },
      ]
    )
  }

  const field = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    opts: { keyboard?: 'default' | 'number-pad'; placeholder?: string } = {}
  ) => (
    <View style={{ gap: theme.spacing(1), marginBottom: theme.spacing(3) }}>
      <Txt size="xs" mute>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={opts.keyboard ?? 'default'}
        placeholder={opts.placeholder}
        placeholderTextColor={theme.colors.textMute}
        editable={canEditCatalog}
        style={{
          minHeight: theme.touch.comfy,
          backgroundColor: theme.colors.panelAlt,
          borderRadius: theme.radius.s,
          paddingHorizontal: theme.spacing(3),
          color: theme.colors.text,
          fontSize: theme.font.sizes.m,
          fontVariant: ['tabular-nums'],
          borderWidth: 1,
          borderColor: theme.colors.borderSoft,
        }}
      />
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader title="Правка ресурса" subtitle={resource.name} />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <ScrollView contentContainerStyle={{ padding: theme.spacing(4) }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing(3),
            marginBottom: theme.spacing(4),
          }}
        >
          <ItemIcon id={resource.id} name={resource.name} size={64} />
          <View style={{ flex: 1 }}>
            <Txt size="l" bold numberOfLines={2}>
              {resource.name}
            </Txt>
            <Txt size="xs" mute>
              {resource.id}
            </Txt>
          </View>
        </View>

        {/* Цена */}
        <Panel style={{ marginBottom: theme.spacing(3) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Цена
          </Txt>
          {canEditPrice ? (
            <View style={{ flexDirection: 'row', gap: theme.spacing(2), alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                {field('Цена за 1 шт. (гайки)', priceInput, setPriceInput, { keyboard: 'number-pad' })}
              </View>
              <View style={{ marginBottom: theme.spacing(3) }}>
                <Btn title="Сохранить" tone="accent" busy={busy} onPress={() => void savePrice()} />
              </View>
            </View>
          ) : (
            <Txt size="xs" mute>
              Цену правит Офицер, Глава или Хранитель (для реликвий)
            </Txt>
          )}
        </Panel>

        {/* Основные поля */}
        <Panel style={{ marginBottom: theme.spacing(3) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Карточка
          </Txt>
          {field('Название', name, setName)}
          {field('Поставщик', supplier, setSupplier, { placeholder: 'например, караван Эдема' })}
          {field('Комментарий', note, setNote, { placeholder: 'опт, уточнение цены' })}
          <Btn title="Сохранить карточку" tone="accent" busy={busy} onPress={() => void saveFields()} />
        </Panel>

        {/* Редкость */}
        <Panel style={{ marginBottom: theme.spacing(3) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Редкость
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            {TIERS.map((tier) => (
              <Chip
                key={tier.id}
                label={tier.name}
                color={tierColor(tier.id)}
                active={resource.tier === tier.id}
                onPress={() => void setTier(tier.id)}
              />
            ))}
          </View>
        </Panel>

        {/* Тип */}
        <Panel style={{ marginBottom: theme.spacing(3) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Тип
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            {Object.entries(CATS).map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                active={resource.cat === key}
                onPress={() => void setCat(key)}
              />
            ))}
          </View>
        </Panel>

        {/* Риск */}
        <Panel style={{ marginBottom: theme.spacing(3) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Уровень риска
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            {(['normal', 'gray', 'relic'] as Risk[]).map((r) => (
              <Chip
                key={r}
                label={RISK_LORE[r]}
                active={resource.risk === r}
                color={r === 'relic' ? theme.colors.relic : undefined}
                onPress={() => void setRisk(r)}
              />
            ))}
          </View>
        </Panel>

        {/* Происхождение */}
        <Panel style={{ marginBottom: theme.spacing(3) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Происхождение
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            {(['wasteland', 'eden', 'unknown'] as Origin[]).map((o) => (
              <Chip
                key={o}
                label={ORIGIN_LORE[o]}
                active={resource.origin === o}
                color={o === 'eden' ? theme.colors.relic : undefined}
                onPress={() => void setOrigin(o)}
              />
            ))}
          </View>
        </Panel>

        {/* Видимость и удаление */}
        <Panel style={{ marginBottom: theme.spacing(6) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Видимость
          </Txt>
          <Btn
            title={resource.hidden ? 'Показать в каталоге' : 'Скрыть из каталога'}
            tone="ghost"
            onPress={() => void toggleHidden()}
          />
          <Txt size="xs" mute style={{ marginTop: theme.spacing(2) }}>
            Скрытый ресурс остаётся на складах, но не мешает в прайсе.
          </Txt>

          {canDelete ? (
            <View style={{ marginTop: theme.spacing(4) }}>
              <Btn title="Удалить ресурс" tone="danger" onPress={confirmDelete} />
            </View>
          ) : null}
        </Panel>
      </ScrollView>
    </View>
  )
}

/** Кнопка «Править» для карточки ресурса. */
export function EditResourceButton({ id }: { id: string }) {
  const theme = useTheme()
  const nav = useNavigation<Nav>()
  return (
    <Pressable
      onPress={() => nav.navigate('EditResource', { id })}
      accessibilityRole="button"
      accessibilityLabel="Редактировать ресурс"
      style={({ pressed }) => ({
        minHeight: theme.touch.min,
        paddingHorizontal: theme.spacing(3),
        borderRadius: theme.radius.m,
        backgroundColor: theme.colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: theme.spacing(2),
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name="edit" size={15} color={theme.colors.onAccent} />
      <Txt size="s" bold color={theme.colors.onAccent}>
        Править
      </Txt>
    </Pressable>
  )
}
