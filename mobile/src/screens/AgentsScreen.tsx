/**
 * Склады агентов: список агентов, их склады, доверие, добавление агента.
 *
 * Права: агент видит только свой склад; офицер и глава — все. Это не только
 * «удобство», но и требование лора: чужой склад — чужая репутация.
 */

import { useMemo, useState } from 'react'
import { FlatList, Pressable, TextInput, View } from 'react-native'
import { useRoute, type RouteProp } from '@react-navigation/native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useStore } from '../store/useStore.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { useT } from '../i18n/I18nProvider.tsx'
import {
  Banner,
  Btn,
  Empty,
  Panel,
  ScreenHeader,
  SearchBox,
  Stat,
  Stepper,
  SwipeRow,
  Txt,
} from '../components/ui.tsx'
import { EditToggle } from '../components/EditToggle.tsx'
import { ItemIcon } from '../components/ItemIcon.tsx'
import { indexById, stockValue, relicShare } from '../core/calc.ts'
import { fmt, percent } from '../core/format.ts'
import { allStocksDoc } from '../services/export.ts'
import { useExport } from '../hooks/useExport.ts'
import { addAgent, removeStockLine, setStock, setTrust } from '../core/registry.ts'
import { canEditStock } from '../core/permissions.ts'
import { filterAgentBlocks } from '../core/search.ts'
import { currentActor } from '../store/useStore.ts'
import { TRUST_LORE, EMPTY } from '../lore/index.ts'
import { haptic } from '../services/native.ts'
import type { Agent, TrustLevel } from '../model.ts'
import type { RootStackParamList } from '../navigation/RootNavigator.tsx'

export function AgentsScreen() {
  const theme = useTheme()
  const t = useT()
  const route = useRoute<RouteProp<RootStackParamList, 'AgentStock'>>()
  const registry = useStore((s) => s.registry)
  const settings = useStore((s) => s.settings)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)
  const banner = useStore((s) => s.banner)
  const { run, busy } = useExport()

  const [query, setQuery] = useState('')
  // Экран открывается и как вкладка, и как «склад агента» по QR/ссылке.
  // В режиме одного агента показываем только его и сразу разворачиваем.
  const focusAgentId = (route.params as { agentId?: string } | undefined)?.agentId
  const [expanded, setExpanded] = useState<string | null>(focusAgentId ?? null)
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState('Агент Кооперата')

  const index = useMemo(() => indexById(registry.resources), [registry.resources])

  // Агент видит только свой склад.
  const visibleAgents = useMemo(() => {
    let list = registry.agents
    // Открыто по QR/ссылке на конкретный склад — показываем только его.
    if (focusAgentId) list = list.filter((a) => a.id === focusAgentId)
    if (settings.role === 'agent') {
      list = list.filter((a) => a.id === settings.agentId)
    }
    return list
  }, [registry.agents, settings.role, settings.agentId, focusAgentId])

  const agents = useMemo(
    () => filterAgentBlocks(visibleAgents, query, (id) => index.get(id)?.name ?? id),
    [visibleAgents, query, index]
  )

  const doc = useMemo(() => allStocksDoc(registry), [registry])

  const createAgent = async () => {
    try {
      await apply(addAgent(registry, currentActor(), newName, newRole))
      haptic.success()
      setAdding(false)
      setNewName('')
      setBanner({ text: 'Агент добавлен в реестр', tone: 'success' })
    } catch (e) {
      haptic.warn()
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось добавить', tone: 'warn' })
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScreenHeader
        title={focusAgentId ? 'Склад агента' : "Склады агентов"}
        subtitle={`${agents.length} агентов · свой склад у каждого`}
        right={
          <View style={{ flexDirection: 'row', gap: theme.spacing(2), alignItems: 'center' }}>
            <EditToggle />
            {!focusAgentId && settings.role !== 'observer' && settings.role !== 'agent' ? (
              <Btn title="+ Агент" size="s" tone="accent" onPress={() => setAdding((v) => !v)} />
            ) : null}
          </View>
        }
      />

      {banner ? <Banner text={banner.text} tone={banner.tone} onClose={() => setBanner(null)} /> : null}

      <SearchBox value={query} onChange={setQuery} placeholder="Поиск по агенту или ресурсу…" />

      <View style={{ flexDirection: 'row', gap: theme.spacing(2), paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(2) }}>
        <Btn title="PDF" size="s" tone="danger" busy={busy === 'pdf'} onPress={() => run('pdf', doc, 'stocks')} />
        <Btn title="PNG" size="s" busy={busy === 'png'} onPress={() => run('png', doc, 'stocks')} />
        <Btn title="Excel" size="s" tone="good" busy={busy === 'xlsx'} onPress={() => run('xlsx', doc, 'stocks')} />
      </View>

      {adding ? (
        <Panel style={{ marginHorizontal: theme.spacing(4), marginBottom: theme.spacing(2) }}>
          <Txt size="s" bold style={{ marginBottom: theme.spacing(2) }}>
            Новый агент Кооперата
          </Txt>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Ник"
            placeholderTextColor={theme.colors.textMute}
            style={{
              minHeight: theme.touch.comfy,
              backgroundColor: theme.colors.panelAlt,
              borderRadius: theme.radius.s,
              paddingHorizontal: theme.spacing(3),
              color: theme.colors.text,
              marginBottom: theme.spacing(2),
            }}
          />
          <TextInput
            value={newRole}
            onChangeText={setNewRole}
            placeholder="Роль"
            placeholderTextColor={theme.colors.textMute}
            style={{
              minHeight: theme.touch.comfy,
              backgroundColor: theme.colors.panelAlt,
              borderRadius: theme.radius.s,
              paddingHorizontal: theme.spacing(3),
              color: theme.colors.text,
              marginBottom: theme.spacing(2),
            }}
          />
          <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
            <Btn title={t('action.add')} tone="accent" onPress={() => void createAgent()} />
            <Btn title={t('action.cancel')} tone="ghost" onPress={() => setAdding(false)} />
          </View>
        </Panel>
      ) : null}

      {agents.length === 0 ? (
        <Empty text={query ? t('empty.search') : EMPTY.agents} icon="agents" />
      ) : (
        <FlatList
          data={agents}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ paddingHorizontal: theme.spacing(4), paddingBottom: theme.spacing(8) }}
          renderItem={({ item }) => (
            <AgentBlock
              agent={item}
              expanded={expanded === item.id}
              onToggle={() => setExpanded(expanded === item.id ? null : item.id)}
            />
          )}
        />
      )}
    </View>
  )
}

function AgentBlock({ agent, expanded, onToggle }: { agent: Agent; expanded: boolean; onToggle: () => void }) {
  const theme = useTheme()
  const t = useT()
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const registry = useStore((s) => s.registry)
  const settings = useStore((s) => s.settings)
  const apply = useStore((s) => s.apply)
  const setBanner = useStore((s) => s.setBanner)
  const [saving, setSaving] = useState<string | null>(null)

  const index = useMemo(() => indexById(registry.resources), [registry.resources])
  const total = useMemo(() => stockValue(index, agent.stock), [index, agent.stock])
  const relics = useMemo(() => relicShare(index, agent.stock), [index, agent.stock])
  const editable = settings.editMode && canEditStock(currentActor(), agent.id)

  const ids = Object.keys(agent.stock).filter((id) => (agent.stock[id] ?? 0) > 0)

  const changeQty = async (id: string, qty: number) => {
    setSaving(id)
    try {
      await apply(setStock(registry, currentActor(), agent.id, id, qty))
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось изменить', tone: 'warn' })
    } finally {
      setSaving(null)
    }
  }

  const remove = async (id: string) => {
    try {
      await apply(removeStockLine(registry, currentActor(), agent.id, id))
      haptic.commit()
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Не удалось убрать', tone: 'warn' })
    }
  }

  const cycleTrust = async () => {
    const order: TrustLevel[] = ['neutral', 'trusted', 'watched']
    const next = order[(order.indexOf(agent.trustLevel) + 1) % order.length]
    try {
      await apply(setTrust(registry, currentActor(), agent.id, next))
      haptic.tap()
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Нет прав на отметку', tone: 'warn' })
    }
  }

  const trustColor =
    agent.trustLevel === 'trusted'
      ? theme.colors.good
      : agent.trustLevel === 'watched'
        ? theme.colors.danger
        : theme.colors.textMute

  return (
    <Panel style={{ marginBottom: theme.spacing(2) }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${agent.name}, ${TRUST_LORE[agent.trustLevel]}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2), minHeight: theme.touch.min }}
      >
        <View style={{ flex: 1 }}>
          <Txt size="m" bold numberOfLines={1}>
            {agent.name}
          </Txt>
          <Txt size="xs" mute numberOfLines={1}>
            {agent.role} · {ids.length} поз.
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt size="m" bold mono color={theme.colors.accent}>
            {fmt(total)}
          </Txt>
          <Txt size="xs" color={trustColor}>
            {TRUST_LORE[agent.trustLevel]}
          </Txt>
        </View>
      </Pressable>

      {expanded ? (
        <View style={{ marginTop: theme.spacing(2), gap: theme.spacing(2) }}>
          {editable ? (
            <Btn
              title="+ Добавить ресурс"
              size="s"
              tone="accent"
              full
              onPress={() => nav.navigate('PickResource', { owner: agent.id })}
            />
          ) : null}
          <View style={{ flexDirection: 'row', gap: theme.spacing(2) }}>
            <Stat label="Стоимость" value={fmt(total)} hint="гаек" />
            <Stat
              label={t('stats.relicShare')}
              value={percent(relics.value, relics.total)}
              tone={relics.value > 0 ? theme.colors.relic : undefined}
            />
          </View>

          {settings.role !== 'agent' && settings.role !== 'observer' ? (
            <Btn
              title={`Отметка: ${TRUST_LORE[agent.trustLevel]}`}
              size="s"
              tone="ghost"
              onPress={() => void cycleTrust()}
            />
          ) : null}

          {ids.length === 0 ? (
            <Txt size="s" mute>
              {EMPTY.stock}
            </Txt>
          ) : (
            ids.map((id) => {
              const res = index.get(id)
              const row = (
                <View
                  key={id}
                  style={{
                    paddingVertical: theme.spacing(2),
                    borderTopWidth: 1,
                    borderTopColor: theme.colors.borderSoft,
                    gap: theme.spacing(2),
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing(2) }}>
                    <ItemIcon id={id} name={res?.name ?? id} size={36} />
                    <Txt size="s" style={{ flex: 1 }} numberOfLines={1}>
                      {res?.name ?? id}
                    </Txt>
                    <Txt size="s" mono dim>
                      {fmt((res?.price ?? 0) * agent.stock[id])}
                    </Txt>
                  </View>
                  {editable ? (
                    <Stepper
                      value={agent.stock[id]}
                      onChange={(n) => void changeQty(id, n)}
                      disabled={saving === id}
                      unit="шт"
                    />
                  ) : (
                    <Txt size="xs" mute>
                      {agent.stock[id]} шт
                    </Txt>
                  )}
                </View>
              )
              return editable ? (
                <SwipeRow key={id} onDelete={() => void remove(id)} deleteLabel="Убрать">
                  {row}
                </SwipeRow>
              ) : (
                row
              )
            })
          )}
        </View>
      ) : null}
    </Panel>
  )
}
