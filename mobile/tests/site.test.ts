import test from 'node:test'
import assert from 'node:assert/strict'
import {seed, auto, autoFor, crafts, armor, parseBackup, backup} from '../src/db/site.ts'

test('offline default matches the website, including populated player stock',()=>{
  assert.equal(seed.agents[0].stock.radiator_alyum,10)
  assert.equal(seed.agents.length,3)
  assert.equal(seed.resources.find(r=>r.id==='moneta_sssr')?.price,2)
  assert.equal(Object.keys(auto.need).length,13)
  assert.equal(armor[0].need.tkan_kevlar,61)
  assert.equal(crafts.length,6)
  assert.equal(crafts[1].grid?.[1][0],null)
  assert.equal(crafts[1].need.shlak_metall,3)
  for(const r of [auto,...armor,...crafts]) for(const id of Object.keys(r.need)) assert.ok(seed.resources.some(item=>item.id===id),id)
})
test('site edits, removals, custom rows, aliases, overrides and mobile metadata survive JSON',()=>{
  const data=parseBackup({edits:{moneta_sssr:{price:5}},removed:['diod_most'],custom:[{id:'a',name:'А',price:3}],players:[],faction:[{id:'btr_belt',qty:2},{id:'btr_belt_762',qty:4}],autoNeed:{radiator_alyum:0}})
  assert.equal(data.faction.btr_belt_762,6)
  assert.equal(data.resources.find(r=>r.id==='moneta_sssr')?.price,5)
  assert.ok(!data.resources.some(r=>r.id==='diod_most'))
  assert.equal(autoFor(data).need.radiator_alyum,0)
  data.resources.find(r=>r.id==='a')!.tags=['новое']
  data.checked=['a']
  assert.deepEqual(parseBackup(JSON.parse(JSON.stringify(backup(data)))),data)
  assert.deepEqual(parseBackup(backup(seed)),seed)
})
test('invalid imports fail before replacement',()=>{
  for(const value of [null,{}, {players:42},{faction:[{id:'a',qty:-1}]},{custom:[{id:'__proto__',name:'X'}]}]) assert.throws(()=>parseBackup(value))
})
