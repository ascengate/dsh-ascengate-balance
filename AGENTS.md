# AGENTS.md

DeepSeek Harness (DSH) plugin: shows the Ascengate balance (`GET {BASE_URL}/v1/balance`) as a pill in the composer dock. Plain JS, no build step.

## Layout

| Path | Role |
|---|---|
| `package.json` | Manifest. `dsh.bundle.patch` mounts the plugin; `dsh.client` + `exports["./client"]` declare the browser half. |
| `cordis.patch.yml` | Bundle layer: inserts row `ascengate-balance` -> `@ascengate/dsh-ascengate-balance`. |
| `lib/index.js` | Host half. Registers `GET /api/ascengate-balance` via `ctx.connection.fetch.register`; resolves the key via `ctx.credentials`; caches and de-duplicates upstream calls. |
| `lib/balance.js` | Pure helpers: `balanceUrl`, `parseDecimal` (BigInt, never float), `normalizeBalance`, `reasonForStatus`. Only file with unit tests. |
| `lib/client.js` | Browser half. Hand-written `window.__ModuleLoader__.load` module; registers the pill in slot `conversation.composer.dock`. |
| `locale/{en,ru}.json` | Plugin-manager metadata (`meta.title`, `meta.description`) only, not UI strings. |
| `test/balance.test.js` | `node --test`. |

UI strings live in the `dictionaries` object in `lib/client.js` (`en`, `ru`; `zh` reuses `en` because `ctx.locale.register` requires both baselines).

## Commands

```sh
pnpm test                                                        # node --test "test/*.test.js"
dsh plugin --profile web add link:$PWD                           # mount locally; restart dsh web after
dsh --profile web --dump-config | grep -A2 ascengate-balance    # layer is present
```

`dsh --profile desktop ...` and `dsh plugin --profile desktop ...` are refused by the CLI (managed by the Electron app); install into the desktop profile from the app's Plugins page.

## Invariants

- **The API key never reaches the browser.** The Host reads `ASCENGATE_API_KEY` through the credentials seam on each upstream call; responses carry amounts and reason codes only, never upstream text or the key. Do not log it.
- **The route stays on `ctx.connection.fetch`.** That puts it behind Connection's Host/Origin check and the signed-cookie/owner-Peer fence. A `ctx.webServer.register` route bypasses the fence (an unauthenticated `curl` returned 200). `ctx.connection.rpc.handle` is not an alternative: it registers a `webServer` prefix route and needs `webServer` in `inject`.
- **Amounts are decimal strings.** Compare with `parseDecimal` (BigInt). `Number(...)` is for display only. Values may be negative.
- **Show `available_usd`, or `key_remaining_usd` when it is smaller.** `null` means no key limit. `balance_usd` and `pending_usd` are tooltip-only.
- **Client URL is document-relative** (`api/ascengate-balance`, no leading slash) so `--public-url` prefix mounts and the desktop `dsh-app://app/` page resolve it against their own base. A non-2xx reply (401/403 from the fence) maps to reason `http`; every translated reason key must exist in both dictionaries.
- **Failures never break the UI.** 401/403, network error, timeout, bad body: the pill shows "Balance unavailable"; no key configured: no pill.
- **Client rules (from the harness docs):** no side effects in the module factory; resources go through `ctx.effect`; theme via `--dsw-alias-*` tokens only; do not `require` other Harness client packages; do not touch the DOM outside the component.
- Config is a Schemastery `Config` export; a patch replaces the whole `config` row, it does not merge.

## Polling contract

Server: successful result cached `cacheTtlMs` (30 s), failures and forced refreshes limited by `minRefreshMs` (3 s), concurrent calls share one in-flight request. Client: poll every 30 s while the page is visible; after model token usage changes, refresh once after 1.5 s, at most every 5 s.

## Verification history and gaps

Checked on `dsh --profile web` against a throwaway mock gateway (isolated `DSH_HOME`, never `~/.dsh`): 401 with no token, 403 for foreign `Host`/`Origin`, pill states (normal, key limit, empty, error), error path after the gateway disappears. Not checked against the real Ascengate gateway.

**Desktop app: confirmed working by the maintainer** (not reproducible in CI or from the CLI). Mechanism: `dsh-app://app/*` non-static requests are forwarded to the Host HTTP server with its cookie, so the relative `fetch` reaches the same fenced route.

When testing the UI: use a temp `DSH_HOME` and copy a profile with `cp -R`, then re-point `node_modules/@ascengate/dsh-ascengate-balance` to an absolute path (pnpm links are relative and break after the copy). A fresh home shows a first-run modal; dismiss it before typing.

## Gotchas

- `lib/client.js` is not transpiled or type-checked: run `node --check lib/client.js` after edits.
- CI (`.github/workflows/ci.yml`, Node 22.19 and 24) runs `npm test`, `node --check` on `lib/*.js`, and `npm run check:package` (manifest paths exist, locale meta parses, everything ships in the tarball). Run the same three locally before pushing. Green on GitHub for both Node versions.
- Release: bump `version` in `package.json`, commit to `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`. `.github/workflows/release.yml` checks the tag equals `v<version>` and is on `main`, reruns the checks, and runs `npm publish` through npm trusted publishing (OIDC, no token). It needs the trusted publisher configured on npmjs.com (package settings: owner `ascengate`, repo `dsh-ascengate-balance`, workflow `release.yml`); it has not run yet. A version can never be republished.
- The agent shell keeps `export`ed variables between calls. After a test run with a temp home, `unset DSH_HOME ASCENGATE_API_KEY`, or `--dump-config` and `dsh plugin` silently act on the empty temp home (the plugin layer then looks missing).
- Installing from GitHub fetches sources only; this package needs no build, so no `allowBuilds` entry is required.
- The reference plugin `nailing10086-zx/dsh-custom-ui` was read, not run. It registers its routes with `ctx.webServer.register` and shadows the built-in `stats` dock entry; this plugin deliberately does neither (see Invariants).
