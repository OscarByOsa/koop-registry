/**
 * Карточка ресурса: цена, происхождение, риск, поставщик, история цены.
 *
 * Здесь же — правка в режиме редактирования и QR-метка для ящика. Реликвии
 * получают отдельный блок «проверено / не проверено» и доступны только тем,
 * у кого есть право их видеть.
 */

import { useMemo, useState } from 'react'
import { ScrollView, TextInput, View } from 'react-native'
import { useRoute, useNavigation, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import QRCode from 'react-native-qrcode-svg'
import { useStore, currentActor } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import { Banner, Btn, Chip, Panel, RiskBadge, ScreenHeader, Stat, Txt } from '../components/ui.tsx'
import { EditResourceButton } from './EditResourceScreen.tsx'
import { EditToggle } from '../components/EditToggle.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { priceText, fmt } from '../core/format.ts'
import { totalQtyAcross } from '../core/calc.ts'
import { can, canSeeRelics } from '../core/permissions.ts'
import { patchResource, setPrice } from '../core/registry.ts'
import { CATS, TIERS } from '../db/seed.ts'
import { tierColor } from '../theme/index.ts'
import { relicQr, resourceQr } from '../services/qr.ts'
import { ORIGIN_LORE, RISK_LORE } from '../lore/index.ts'
import type { Origin, Risk } from '../model.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

type Nav = NativeStackNavigationProp<RootStackParamList>
type R = RouteProp<RootStackParamList, 'ResourceCard' | 'RelicCard'>

export function ResourceCardScreen() {
  const theme = useTheme()
  const t = useT()
  const nav = useNavigation<Nav>()
  const route = useRoute<R>()
  const id = (route.params as { id: string }).id

  const registry = useStore((s) => s.registry)
  const settings = useStore((s) => s.settings)
  const apply = useStore((s) => s.apply)
  const banner = useStore((s) => s.banner)
  const setBanner = useStore((s) => s.setBanner)

  const resource = registry.resources.find((r) => r.id === id)
  const [priceInput, setPriceInput] = useState(resource ? String(resource.price) : '')
  const [saving, setSaving] = useState(false)

  const holders = useMemo(
    () =>
      registry.agents
        .map((a) => ({ name: a.name, qty: a.stock[id] ?? 0 }))
        .filter((h) => h.qty > 0)
        .sort((a, b) => b.qty - a.qty),
    [registry.agents, id]
  )

  if (!resource) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(4) }}>
        <Txt dim>Ресурс не найден в реестре</Txt>
      </View>
    )
  }

  const actor = currentActor()
  const editable = settings.editMode
  const relic = resource.risk === 'relic'
  const canSee = !relic || canSeeRelics(actor)
  const canEditPrice = can(actor.role, 'price.write', resource.risk)

  if (!canSee) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing(4) }}>
        <Txt dim>Реликвии учитывает только Хранитель реликвий</Txt>
      </View>
    )
  }

  const totalQty = totalQtyAcross([registry.faction, ...registry.agents.map((a) => a.stock)], id)
  const tier = TIERS.find((x) => x.id === resource.tier)

  const savePrice = async () => {
    const next = Number(priceInput.replace(/[^\d]/g, ''))
    setSaving(true)
    try {
      await apply(setPrice(registry, actor, id, next))
      setBanner({ text: 'Цена обновлена', tone: 'success' })
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось', tone: 'warn' })
    } finally {
      setSaving(false)
    }
  }

  const setRisk = async (risk: Risk) => {
    try {
      await apply(patchResource(registry, actor, id, { risk }))
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Нет прав', tone: 'warn' })
    }
  }

  const setOrigin = async (origin: Origin) => {
    try {
      await apply(patchResource(registry, actor, id, { origin }))
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Нет прав', tone: 'warn' })
    }
  }

  const toggleVerified = async () => {
    try {
      await apply(patchResource(registry, actor, id, { verified: !resource.verified }))
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Нет прав', tone: 'warn' })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader
        title={resource.name}
        subtitle={`${CATS[resource.cat as keyof typeof CATS] ?? '—'} · ${tier?.name ?? resource.tier}`}
        right={editable ? <EditResourceButton id={resource.id} /> : <EditToggle />}
      />
      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <ScrollView contentContainerStyle={{ padding: theme.spacing(4), gap: theme.spacing(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(3) }}>
          <ItemIcon id={resource.id} name={resource.name} size={72} />
          <View style={{ flex: 1 }}>
            <Txt size="xs" mute>
              {resource.id}
            </Txt>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
          <Stat label="Цена" value={priceText(resource)} hint={resource.unit} />
          <Stat label="На складах" value={fmt(totalQty)} hint="шт всего" />
        </View>

        <Panel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2) }}>
            <Chip label={ORIGIN_LORE[resource.origin]} color={resource.origin === 'eden' ? theme.colors.relic : undefined} />
            <RiskBadge risk={resource.risk} />
            {tier ? <Chip label={tier.name} color={tierColor(tier.id)} /> : null}
            {resource.out ? <Chip label="вне прайса" color={theme.colors.warn} /> : null}
            {relic ? (
              <Chip
                label={resource.verified ? 'проверено' : 'не проверено'}
                color={resource.verified ? theme.colors.good : theme.colors.warn}
                onPress={() => void toggleVerified()}
              />
            ) : null}
          </View>

          {resource.note ? (
            <Txt size="s" dim style={{ marginTop: theme.spacing(2) }}>
              {resource.note}
            </Txt>
          ) : null}
          {resource.supplier ? (
            <Txt size="s" mute style={{ marginTop: theme.spacing(1) }}>
              Поставщик: {resource.supplier}
            </Txt>
          ) : null}
        </Panel>

        {editable ? (
          <Panel>
            <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
              Правка карточки
            </Txt>

            {canEditPrice ? (
              <View style={{ flexDirection: 'row', gap: theme.spacing(2), alignItems: 'center', marginBottom: theme.spacing(3) }}>
                <TextInput
                  value={priceInput}
                  onChangeText={setPriceInput}
                  keyboardType="number-pad"
                  accessibilityLabel="Цена в гайках"
                  style={{
                    flex: 1,
                    minHeight: theme.touch.comfy,
                    backgroundColor: theme.colors.panelAlt,
                    borderRadius: theme.radius.s,
                    paddingHorizontal: theme.spacing(3),
                    color: theme.colors.text,
                    fontVariant: ['tabular-nums'],
                  }}
                />
                <Btn title={t('action.save')} tone="accent" busy={saving} onPress={() => void savePrice()} />
              </View>
            ) : (
              <Txt size="xs" mute style={{ marginBottom: theme.spacing(2) }}>
                Цену правит Офицер или Глава Кооперата
              </Txt>
            )}

            <Txt size="xs" mute style={{ marginBottom: theme.spacing(1) }}>
              Уровень риска
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(2), marginBottom: theme.spacing(3) }}>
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

            <Txt size="xs" mute style={{ marginBottom: theme.spacing(1) }}>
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
        ) : null}

        {/* QR-метка: ящик или реликвия */}
        <Panel style={{ alignItems: 'center' }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Метка для ящика
          </Txt>
          <View style={{ backgroundColor: '#fff', padding: theme.spacing(3), borderRadius: theme.radius.s }}>
            <QRCode
              value={relic ? relicQr(resource.id, resource.supplier) : resourceQr(resource.id)}
              size={160}
              backgroundColor="#ffffff"
              color="#10171b"
            />
          </View>
          <Txt size="xs" mute style={{ marginTop: theme.spacing(2), textAlign: 'center' }}>
            {relic ? relicQr(resource.id, resource.supplier) : resourceQr(resource.id)}
          </Txt>
        </Panel>

        {holders.length ? (
          <Panel>
            <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
              У кого искать
            </Txt>
            {holders.map((h) => (
              <View key={h.name} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                <Txt size="s" dim>
                  {h.name}
                </Txt>
                <Txt size="s" mono>
                  {h.qty} шт
                </Txt>
              </View>
            ))}
          </Panel>
        ) : null}

        <Btn
          title="Открыть историю изменений"
          tone="ghost"
          full
          onPress={() => nav.navigate('Audit')}
        />
      </ScrollView>
    </View>
  )
}
