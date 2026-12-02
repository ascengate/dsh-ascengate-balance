// Client half: one pill in the composer dock showing the Ascengate balance.
// It talks only to the Host route; the API key never reaches the browser.

window.__ModuleLoader__.load({
  id: '@ascengate/dsh-ascengate-balance',
  factory(require) {
    const react = require('react')
    const h = react.createElement

    const NS = 'ascengate-balance'
    /** Document-relative, so prefix mounts and the desktop `dsh-app://app/` page resolve it against their own base. */
    const ROUTE = 'api/ascengate-balance'
    /** Poll period while the page is visible; the gateway asks for no more than one call per 30 s. */
    const POLL_MS = 30_000
    /** Smallest gap between a forced refresh and the previous request. */
    const FORCE_GAP_MS = 5_000
    /** Pause after model activity so the charge has landed before we ask. */
    const SETTLE_MS = 1_500

    //#region dictionaries
    const en = {
      'label.error': 'Balance unavailable',
      'label.keyLimit': 'key limit',
      'title': 'Ascengate balance',
      'row.available': 'Available',
      'row.keyRemaining': 'Key limit left',
      'row.balance': 'Account balance',
      'row.pending': 'Pending charges',
      'note.empty': 'No funds left: requests are blocked.',
      'note.keyLimit': 'This key runs out before the account balance.',
      'error.unauthorized': 'The API key is invalid or revoked.',
      'error.forbidden': 'The account is blocked.',
      'error.timeout': 'The balance request timed out.',
      'error.network': 'The balance service is unreachable.',
      'error.http': 'The balance request failed.',
      'error.bad-response': 'The balance service sent an unexpected response.',
    }
    const ru = {
      'label.error': 'Баланс недоступен',
      'label.keyLimit': 'лимит ключа',
      'title': 'Баланс Ascengate',
      'row.available': 'Доступно',
      'row.keyRemaining': 'Остаток лимита ключа',
      'row.balance': 'Баланс аккаунта',
      'row.pending': 'Отложенные списания',
      'note.empty': 'Средства закончились: запросы блокируются.',
      'note.keyLimit': 'Лимит этого ключа закончится раньше баланса аккаунта.',
      'error.unauthorized': 'Ключ API неверный или отозван.',
      'error.forbidden': 'Аккаунт заблокирован.',
      'error.timeout': 'Запрос баланса не уложился в таймаут.',
      'error.network': 'Сервис баланса недоступен.',
      'error.http': 'Запрос баланса не удался.',
      'error.bad-response': 'Сервис баланса прислал неожиданный ответ.',
    }
    // The object form requires both baseline locales; zh reuses English copy.
    const dictionaries = { en, zh: en, ru }
    //#endregion

    //#region shared balance store (one request stream for every mounted dock)
    const store = { value: null, startedAt: 0, inflight: null, listeners: new Set() }

    function load(force) {
      if (store.inflight !== null) return store.inflight
      const gap = force ? FORCE_GAP_MS : POLL_MS - 1_000
      if (store.value !== null && Date.now() - store.startedAt < gap) return Promise.resolve()
      store.startedAt = Date.now()
      const target = new URL(force ? `${ROUTE}?refresh=1` : ROUTE, document.baseURI)
      store.inflight = fetch(target, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
        .then((response) => (response.ok ? response.json() : { ok: false, reason: 'http' }))
        .catch(() => ({ ok: false, reason: 'network' }))
        .then((value) => {
          store.value = value
          for (const listener of store.listeners) listener(value)
        })
        .finally(() => { store.inflight = null })
      return store.inflight
    }

    /** Subscribe to the shared store; `activity` changes after every model step and trigger a refresh. */
    function useBalance(activity) {
      const [value, setValue] = react.useState(store.value)
      react.useEffect(() => {
        store.listeners.add(setValue)
        load(false)
        const timer = setInterval(() => { if (!document.hidden) load(false) }, POLL_MS)
        return () => { store.listeners.delete(setValue); clearInterval(timer) }
      }, [])
      const mounted = react.useRef(false)
      react.useEffect(() => {
        if (!mounted.current) { mounted.current = true; return undefined }
        const wait = Math.max(SETTLE_MS, store.startedAt + FORCE_GAP_MS - Date.now())
        const timer = setTimeout(() => { load(true) }, wait)
        return () => clearTimeout(timer)
      }, [activity])
      return value
    }
    //#endregion

    //#region formatting
    /** Display amount: cents normally, four decimals while under one cent, never negative. */
    function money(value) {
      const n = Number(value)
      if (!Number.isFinite(n) || n <= 0) return '$0.00'
      return `$${n < 0.01 ? n.toFixed(4) : n.toFixed(2)}`
    }
    /** Exact amount for the tooltip, sign in front of the dollar sign. */
    function exact(value) {
      return String(value).startsWith('-') ? `-$${String(value).slice(1)}` : `$${value}`
    }
    //#endregion

    //#region component
    const CSS = `
.dsh-ascg-anchor{display:inline-flex;min-width:0;font-size:calc(var(--dsh-content-font-size-secondary, 13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary, 0px))}
.dsh-ascg-pill{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;padding:1px 8px;border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:default}
.dsh-ascg-pill svg{width:14px;height:14px;flex:none}
.dsh-ascg-pill[data-tone='empty']{color:var(--dsw-alias-state-error-primary)}
.dsh-ascg-pill[data-tone='error']{color:var(--dsw-alias-state-warn-primary)}
.dsh-ascg-label{min-width:0;overflow:hidden;text-overflow:ellipsis}
.dsh-ascg-sep{color:var(--dsw-alias-separator-primary);margin:0 6px}
`
    const icon = h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
      h('path', { d: 'M3 7a2 2 0 0 1 2-2h13v4' }),
      h('path', { d: 'M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z' }),
      h('circle', { cx: 16.5, cy: 14.5, r: 1, fill: 'currentColor' }))

    function Pill({ tone, label, text }) {
      return h('span', { className: 'dsh-ascg-anchor', 'data-composer-stat': NS },
        h('style', null, CSS),
        h('span', { className: 'dsh-ascg-pill', 'data-tone': tone, title: text, 'aria-label': text }, icon, h('span', { className: 'dsh-ascg-label' }, label)))
    }

    const BalancePill = react.memo(function BalancePill({ useProjection, t }) {
      const usage = useProjection('tokenUsage')
      const activity = usage === undefined ? 0
        : usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens + usage.outputTokens
      const state = useBalance(activity)

      if (state === null) return null
      if (!state.ok) {
        // Not configured for this gateway: stay out of the way.
        if (state.reason === 'no-key') return null
        const reason = t(`error.${state.reason}`)
        return h(Pill, { tone: 'error', label: t('label.error'), text: `${t('title')}\n${reason}` })
      }

      const empty = Number(state.effective) <= 0
      const rows = [`${t('row.available')}: ${exact(state.available)}`]
      if (state.keyRemaining !== null) rows.push(`${t('row.keyRemaining')}: ${exact(state.keyRemaining)}`)
      if (state.balance !== null) rows.push(`${t('row.balance')}: ${exact(state.balance)}`)
      if (state.pending !== null) rows.push(`${t('row.pending')}: ${exact(state.pending)}`)
      if (empty) rows.push(t('note.empty'))
      else if (state.limitedByKey) rows.push(t('note.keyLimit'))
      const label = state.limitedByKey
        ? h(react.Fragment, null, money(state.effective), h('span', { className: 'dsh-ascg-sep', 'aria-hidden': true }, '·'), t('label.keyLimit'))
        : money(state.effective)
      return h(Pill, { tone: empty ? 'empty' : 'ok', label, text: `${t('title')}\n${rows.join('\n')}` })
    })
    //#endregion

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-ascengate-balance: dictionaries')
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: NS, order: 2, locale: NS,
        }, BalancePill))
      },
    }
  },
})
