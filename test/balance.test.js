import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balanceUrl, normalizeBalance, parseDecimal, reasonForStatus } from '../lib/balance.js'

test('balanceUrl never duplicates /v1', () => {
  for (const base of ['https://ascengate.me', 'https://ascengate.me/', 'https://ascengate.me/v1', 'https://ascengate.me/v1/']) {
    assert.equal(balanceUrl(base), 'https://ascengate.me/v1/balance')
  }
})

test('parseDecimal is exact and rejects non-decimal input', () => {
  assert.equal(parseDecimal('0.0057'), 5_700_000_000n)
  assert.equal(parseDecimal('-0.0031'), -3_100_000_000n)
  assert.equal(parseDecimal('19.9943'), 19_994_300_000_000n)
  for (const bad of ['', '1e3', '$1', '1.', '.5', 12, null, undefined]) assert.equal(parseDecimal(bad), undefined)
})

test('normalizeBalance shows available when the key has no limit', () => {
  const view = normalizeBalance({ balance_usd: '20.00', pending_usd: '0.0057', available_usd: '19.9943', key_remaining_usd: null })
  assert.equal(view.effective, '19.9943')
  assert.equal(view.limitedByKey, false)
  assert.equal(view.keyRemaining, null)
})

test('normalizeBalance shows the smaller of available and key limit', () => {
  const limited = normalizeBalance({ balance_usd: '20.00', pending_usd: '0', available_usd: '19.99', key_remaining_usd: '5.50' })
  assert.equal(limited.effective, '5.50')
  assert.equal(limited.limitedByKey, true)
  const roomy = normalizeBalance({ balance_usd: '20.00', pending_usd: '0', available_usd: '19.99', key_remaining_usd: '100' })
  assert.equal(roomy.effective, '19.99')
  assert.equal(roomy.limitedByKey, false)
})

test('normalizeBalance keeps negative amounts and ignores unknown fields', () => {
  const view = normalizeBalance({ balance_usd: '0.00', pending_usd: '0.0031', available_usd: '-0.0031', key_remaining_usd: null, future: 1 })
  assert.equal(view.effective, '-0.0031')
})

test('normalizeBalance rejects bodies without a usable available_usd or key limit', () => {
  assert.equal(normalizeBalance(null), undefined)
  assert.equal(normalizeBalance({}), undefined)
  assert.equal(normalizeBalance({ available_usd: 19.99 }), undefined)
  assert.equal(normalizeBalance({ available_usd: '1.00', key_remaining_usd: 'abc' }), undefined)
})

test('reasonForStatus', () => {
  assert.equal(reasonForStatus(401), 'unauthorized')
  assert.equal(reasonForStatus(403), 'forbidden')
  assert.equal(reasonForStatus(500), 'http')
})
