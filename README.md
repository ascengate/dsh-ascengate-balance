# dsh-ascengate-balance

Ascengate balance pill for DeepSeek Harness. It sits in the row under the message composer, next to the built-in activity and usage pills.

- Shows `available_usd` from `GET {BASE_URL}/v1/balance`, or the key's remaining limit when that is smaller (the pill then adds "key limit").
- Tooltip lists available, key limit left, account balance and pending charges.
- Turns red when nothing is left (requests are blocked); shows "Balance unavailable" on 401/403, network errors and timeouts; stays hidden when no key is configured.
- Refreshes every 30 s while the page is visible, and 1.5 s after each model step (at most once per 5 s).

## Install

```sh
dsh plugin --profile web add github:ascengate/dsh-ascengate-balance
# local checkout:
dsh plugin --profile web add link:/path/to/dsh-ascengate-balance
```

Restart `dsh web` afterwards. The package ships plain JS, so a git install needs no build permission.

## Key

The plugin reads `ASCENGATE_API_KEY` through the Host credentials seam (environment variable or credential store), the same key the `ascengate` provider uses. It is sent only to the gateway, from the Host process; the browser calls the Host route `GET /api/ascengate-balance` and receives amounts only.

The route is registered on Connection's authenticated fetch channel (`ctx.connection.fetch`), like the built-in `/api/*` routes: it needs the signed browser or API credential, passes the Host/Origin check, and answers owner Peers only. A request without credentials gets 401, a foreign `Host`/`Origin` gets 403, and neither reaches the gateway.

## Profiles

Verified: the `web` profile (`dsh --profile web`) against a mock gateway: 401 without a token, 403 for a foreign `Host`/`Origin`, the pill with a valid session, and the pill turning to "Balance unavailable" when the gateway goes away.

**Not run: the Electron desktop app.** Read from the installed app's code, not observed: the desktop shell serves its page from `dsh-app://app/` and forwards every non-static request on that origin, with the Host cookie, to the Host's HTTP server. The client's document-relative `fetch('api/ascengate-balance')` should therefore reach the same fenced route. The CLI refuses to compose the `desktop` profile, so this was not exercised.

## Config

Override by id in the profile's `cordis.patch.yml` (a patch replaces the whole `config`, so restate what you change):

```yaml
- id: ascengate-balance
  name: dsh-ascengate-balance
  config:
    baseURL: https://ascengate.me/v1   # a trailing /v1 is stripped, never doubled
    credential: ASCENGATE_API_KEY
    timeoutMs: 8000
    cacheTtlMs: 30000
    minRefreshMs: 3000
```

## Develop

```sh
pnpm test          # pure helpers: URL building, exact decimals, key-limit choice
```

## License

MIT, see [LICENSE](LICENSE).
