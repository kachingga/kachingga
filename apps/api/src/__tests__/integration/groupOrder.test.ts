// The order of my list of groups (root CLAUDE.md → "Grupos"): personal, and new groups go first.
import { describe, expect, test } from 'bun:test'
import { setupTestApi } from './setup'

const { caller, anonymous } = await setupTestApi()

let n = 0
async function groups(...names: string[]) {
  n += 1
  const ana = caller(`ana-order-${n}`)
  const created: { id: string; inviteCode: string }[] = []
  for (const name of names) created.push(await ana.groups.create({ name, baseCurrency: 'ARS', myName: 'Ana' }))
  return { ana, beto: caller(`beto-order-${n}`), created, ids: created.map((g) => g.id) }
}
const names = async (who: ReturnType<typeof caller>, includeArchived = false) =>
  (await who.groups.list({ includeArchived })).map((g) => g.name)

describe('groups.reorder', () => {
  test('requires login', async () => {
    const { ids } = await groups('A')
    await expect(anonymous.groups.reorder({ groupIds: ids })).rejects.toThrow('UNAUTHORIZED')
  })

  test('newest first until I order them; then in my order, with new groups on top', async () => {
    const { ana, ids } = await groups('A', 'B', 'C')
    const [a, b, c] = ids as [string, string, string]
    expect(await names(ana)).toEqual(['C', 'B', 'A'])
    await ana.groups.reorder({ groupIds: [b, a, c] })
    expect(await names(ana)).toEqual(['B', 'A', 'C'])

    await ana.groups.create({ name: 'D', baseCurrency: 'ARS', myName: 'Ana' })
    await ana.groups.create({ name: 'E', baseCurrency: 'ARS', myName: 'Ana' })
    expect(await names(ana)).toEqual(['E', 'D', 'B', 'A', 'C'])
  })

  test("it's only mine: the others keep their order", async () => {
    const { ana, beto, created, ids } = await groups('A', 'B')
    for (const g of created) await beto.groups.join({ inviteCode: g.inviteCode, name: 'Beto' })
    await ana.groups.reorder({ groupIds: ids })
    expect(await names(ana)).toEqual(['A', 'B'])
    expect(await names(beto)).toEqual(['B', 'A'])
  })

  test("with a group that isn't mine, nothing changes", async () => {
    const { ana, ids } = await groups('A', 'B')
    const other = await caller(`other-order-${n}`).groups.create({ name: 'Ajeno', baseCurrency: 'ARS', myName: 'X' })
    await expect(ana.groups.reorder({ groupIds: [...ids, other.id] })).rejects.toThrow('Grupo no encontrado')
    await expect(ana.groups.reorder({ groupIds: [...ids, 'nope'] })).rejects.toThrow('Grupo no encontrado')
    expect(await names(ana)).toEqual(['B', 'A'])
  })

  test('repeated, empty or too many ids are rejected', async () => {
    const { ana, ids } = await groups('A')
    await expect(ana.groups.reorder({ groupIds: [ids[0]!, ids[0]!] })).rejects.toThrow('Hay grupos repetidos')
    await expect(ana.groups.reorder({ groupIds: [] })).rejects.toThrow()
    await expect(ana.groups.reorder({ groupIds: Array.from({ length: 501 }, (_, i) => `g${i}`) })).rejects.toThrow()
  })

  test('works with archived groups (it is personal), and the order survives archiving', async () => {
    const { ana, ids } = await groups('A', 'B')
    await ana.groups.reorder({ groupIds: ids })
    await ana.groups.setArchived({ groupId: ids[0]!, archived: true })
    expect(await names(ana)).toEqual(['B'])
    expect(await names(ana, true)).toEqual(['A', 'B'])
    await ana.groups.reorder({ groupIds: [ids[1]!, ids[0]!] })
    expect(await names(ana, true)).toEqual(['B', 'A'])
  })
})
