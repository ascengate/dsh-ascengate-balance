// Pure helpers for GET /v1/balance: URL building and exact decimal handling.
// Amounts arrive as decimal strings and must never go through float.

const SCALE = 12

/**
 * Balance endpoint for a client BASE_URL, which may or may not end in `/v1`.
 * @param {string} baseURL
 * @returns {string}
 */
export function balanceUrl(baseURL) {
  const root = String(baseURL).trim().replace(/\/+$/, '').replace(/\/v1$/, '')
  return `${root}/v1/balance`
}

/**
 * Parse a decimal string (`"20.00"`, `"-0.0031"`) into a BigInt scaled by 10^12.
 * @param {unknown} value
 * @returns {bigint | undefined} undefined when the value is not a plain decimal string.
 */
export function parseDecimal(value) {
  if (typeof value !== 'string') return undefined
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (match === null) return undefined
  const scaled = BigInt(match[2] + (match[3] ?? '').slice(0, SCALE).padEnd(SCALE, '0'))
  return match[1] === '-' ? -scaled : scaled
}

/**
 * Reduce a 200 body to what the UI shows. `effective` is the smaller of the
 * account's available amount and this key's remaining limit.
 * @param {unknown} body
 * @returns {{ available: string, balance: string | null, pending: string | null,
 *   keyRemaining: string | null, effective: string, limitedByKey: boolean } | undefined}
 *   undefined when the body lacks a usable `available_usd`, or carries an unusable `key_remaining_usd`.
 */
export function normalizeBalance(body) {
  if (typeof body !== 'object' || body === null) return undefined
  const available = parseDecimal(body.available_usd)
  if (available === undefined) return undefined
  const keyRaw = body.key_remaining_usd ?? null
  const keyRemaining = keyRaw === null ? undefined : parseDecimal(keyRaw)
  if (keyRaw !== null && keyRemaining === undefined) return undefined
  const limitedByKey = keyRemaining !== undefined && keyRemaining < available
  return {
    available: body.available_usd,
    balance: parseDecimal(body.balance_usd) === undefined ? null : body.balance_usd,
    pending: parseDecimal(body.pending_usd) === undefined ? null : body.pending_usd,
    keyRemaining: keyRaw,
    effective: limitedByKey ? keyRaw : body.available_usd,
    limitedByKey,
  }
}

/**
 * Failure reason for a non-200 status.
 * @param {number} status
 * @returns {'unauthorized' | 'forbidden' | 'http'}
 */
export function reasonForStatus(status) {
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  return 'http'
}
