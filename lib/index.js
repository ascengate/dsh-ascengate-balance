// Host half: serves GET /api/ascengate-balance on Connection's authenticated
// fetch channel (Host/Origin trust fence, signed browser or API credential,
// owner Peer only). The desktop shell forwards its pages' /api requests to the
// same Host HTTP server with its cookie, so one route covers web and desktop.
// The API key is resolved through the credentials seam on every upstream call
// and never leaves this process; the page only ever sees the normalized amounts.

import Schema from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { balanceUrl, normalizeBalance, reasonForStatus } from './balance.js'

export const name = '@ascengate/dsh-ascengate-balance'
export const inject = ['connection', 'credentials']

export const ROUTE = '/api/ascengate-balance'

export const Config = Schema.object({
  baseURL: Schema.string().default('https://ascengate.me/v1')
    .description('Gateway BASE_URL as the model client uses it; a trailing /v1 is fine.'),
  credential: Schema.string().default('ASCENGATE_API_KEY')
    .description('Credential name holding the API key (environment variable or credential store).'),
  timeoutMs: Schema.number().min(1000).default(8000)
    .description('Upstream request timeout.'),
  cacheTtlMs: Schema.number().min(0).default(30000)
    .description('How long a successful balance is served without asking the gateway again.'),
  minRefreshMs: Schema.number().min(0).default(3000)
    .description('Smallest gap between upstream calls, also for forced refreshes after a model reply.'),
})

const NO_STORE = { 'cache-control': 'no-store' }

export function apply(ctx, config) {
  const keyRef = credentialRef(config.credential)
  const url = balanceUrl(config.baseURL)
  /** @type {{ at: number, value: object } | undefined} */
  let cache
  /** @type {Promise<object> | undefined} */
  let inflight

  /** One upstream call. Failures become reason codes; nothing here echoes the key or upstream text. */
  async function fetchBalance() {
    const hit = await ctx.credentials.resolve(keyRef)
    if (hit === undefined || hit.value === '') return { ok: false, reason: 'no-key' }
    let response
    try {
      response = await fetch(url, {
        headers: { 'x-api-key': hit.value },
        signal: AbortSignal.timeout(config.timeoutMs),
        redirect: 'error',
      })
    } catch (error) {
      return { ok: false, reason: error?.name === 'TimeoutError' ? 'timeout' : 'network' }
    }
    if (response.status !== 200) return { ok: false, reason: reasonForStatus(response.status) }
    let body
    try {
      body = await response.json()
    } catch {
      return { ok: false, reason: 'bad-response' }
    }
    const view = normalizeBalance(body)
    return view === undefined ? { ok: false, reason: 'bad-response' } : { ok: true, ...view }
  }

  function servable(force) {
    if (cache === undefined) return false
    const age = Date.now() - cache.at
    if (force || !cache.value.ok) return age < config.minRefreshMs
    return age < config.cacheTtlMs
  }

  function load(force) {
    if (servable(force)) return Promise.resolve(cache.value)
    inflight ??= fetchBalance().then((value) => {
      cache = { at: Date.now(), value }
      return value
    }).finally(() => { inflight = undefined })
    return inflight
  }

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const force = new URL(request.url).searchParams.get('refresh') === '1'
      return Response.json(await load(force), { headers: NO_STORE })
    },
  }), 'dsh-ascengate-balance: route')
}
