import test from 'node:test'
import assert from 'node:assert/strict'
import { can, canEditStock, canSeeRelics, needsJustification, ROLE_LABEL } from '../src/core/permissions.ts'
import type { Actor, Role } from '../src/model.ts'

const actor = (role: Role, agentId?: string): Actor => ({ id: 'u1', role, ...(agentId ? { agentId } : {}) })

test('chief may do everything, observer may only read', () => {
  assert.ok(can('chief', 'prices.reset'))
  assert.ok(can('chief', 'resource.delete'))
  assert.ok(can('chief', 'shadow.read'))
  assert.ok(can('observer', 'catalog.read'))
  for (const action of ['price.write', 'stock.faction.write', 'resource.create', 'audit.read'] as const) {
    assert.equal(can('observer', action), false, action)
  }
})

test('officer manages stock and prices but cannot delete or reset', () => {
  assert.ok(can('officer', 'price.write'))
  assert.ok(can('officer', 'stock.faction.write'))
  assert.ok(can('officer', 'stock.agent.write'))
  assert.equal(can('officer', 'resource.delete'), false)
  assert.equal(can('officer', 'prices.reset'), false)
  assert.equal(can('officer', 'shadow.read'), false)
})

test('agent never touches prices or the faction warehouse', () => {
  assert.ok(can('agent', 'stock.own.write'))
  assert.equal(can('agent', 'price.write'), false)
  assert.equal(can('agent', 'stock.faction.write'), false)
  assert.equal(can('agent', 'relic.read'), false)
})

test('relics are gated even for roles that may edit prices', () => {
  assert.equal(can('officer', 'price.write', 'relic'), false)
  assert.ok(can('chief', 'price.write', 'relic'))
  assert.ok(can('keeper', 'price.write', 'relic'))
  // A keeper cannot touch normal catalog prices at all — that is the officer's job.
  assert.equal(can('keeper', 'price.write', 'normal'), false)
  // «Теневой журнал» covers gray deals too, not only relics (lore §6.1).
  assert.ok(can('keeper', 'stock.faction.write', 'gray'))
  // An officer runs the normal market but has no relic access at all.
  assert.equal(can('officer', 'stock.faction.write', 'gray'), false)
})

test('only the keeper and the chief see relics', () => {
  assert.equal(canSeeRelics(actor('keeper')), true)
  assert.equal(canSeeRelics(actor('chief')), true)
  assert.equal(canSeeRelics(actor('officer')), false)
  assert.equal(canSeeRelics(actor('agent')), false)
})

test('an agent edits only their own warehouse', () => {
  const a = actor('agent', 'oscar')
  assert.equal(canEditStock(a, 'oscar'), true)
  assert.equal(canEditStock(a, 'clanzlo'), false)
  assert.equal(canEditStock(a, 'faction'), false)
  // An officer may edit any warehouse, including someone else's.
  assert.equal(canEditStock(actor('officer'), 'clanzlo'), true)
  assert.equal(canEditStock(actor('officer'), 'faction'), true)
  assert.equal(canEditStock(actor('observer'), 'faction'), false)
})

test('risky deals require a written justification', () => {
  assert.equal(needsJustification('normal'), false)
  assert.equal(needsJustification('gray'), true)
  assert.equal(needsJustification('relic'), true)
})

test('every role has a human label', () => {
  const roles: Role[] = ['chief', 'officer', 'agent', 'observer', 'keeper']
  for (const r of roles) assert.ok(ROLE_LABEL[r].length > 0, r)
})
