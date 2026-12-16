# puppeteer-extra-plugin-proxyhat

Route every [puppeteer-extra](https://github.com/berstend/puppeteer-extra) page through [ProxyHat](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=puppeteer-extra) residential proxies — rotating IPs, geo-targeting, and sticky sessions, with gateway auth handled automatically via `page.authenticate`.

[![CI](https://github.com/ProxyHatCom/puppeteer-extra-plugin-proxyhat/actions/workflows/ci.yml/badge.svg)](https://github.com/ProxyHatCom/puppeteer-extra-plugin-proxyhat/actions/workflows/ci.yml)
[![Compatible with puppeteer-extra latest](https://github.com/ProxyHatCom/puppeteer-extra-plugin-proxyhat/actions/workflows/compat.yml/badge.svg)](https://github.com/ProxyHatCom/puppeteer-extra-plugin-proxyhat/actions/workflows/compat.yml)
[![npm](https://img.shields.io/npm/v/puppeteer-extra-plugin-proxyhat)](https://www.npmjs.com/package/puppeteer-extra-plugin-proxyhat)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> [!TIP]
> **Recommended proxies — [ProxyHat](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=puppeteer-extra&utm_content=callout) residential IPs.** Every feature in this package is tested end-to-end against ProxyHat and works great. First-class integration; also works with any proxy, or none.


## Why

Automating a real Chromium from a datacenter IP gets you blocked, CAPTCHA-walled, and rate-limited. This plugin plugs ProxyHat's residential IPs (50M+ across 195+ countries) into any puppeteer-extra browser through the same `puppeteer.use()` API you already use for stealth — a fresh residential IP per connection by default, one pinned IP for the whole browser when you ask for it, and gateway authentication wired up for every page automatically. It composes cleanly alongside `puppeteer-extra-plugin-stealth`.

## Install

```bash
npm install puppeteer-extra-plugin-proxyhat
```

`puppeteer-extra` and `puppeteer` are peer dependencies — bring your own versions (`puppeteer >=20 <27`, `puppeteer-extra >=3 <4`).

## Quick start

```ts
import puppeteer from "puppeteer-extra";
import { ProxyHatPlugin } from "puppeteer-extra-plugin-proxyhat";

// An API key auto-selects an active residential sub-user:
puppeteer.use(ProxyHatPlugin({ apiKey: process.env.PROXYHAT_API_KEY, country: "us" }));

const browser = await puppeteer.launch({ headless: true });
const page = await browser.newPage();
await page.goto("https://httpbin.org/ip"); // exits from a US residential IP
console.log(await page.evaluate(() => document.body.innerText));
await browser.close();
```

Get an API key at [proxyhat.com](https://proxyhat.com?utm_source=github&utm_medium=readme&utm_campaign=puppeteer-extra).

## Credentials

Pass them explicitly or via environment variables — options win over env:

| Option | Env var | Notes |
|---|---|---|
| `apiKey` | `PROXYHAT_API_KEY` | Auto-selects an active sub-user with remaining traffic |
| `subUser` | `PROXYHAT_SUBUSER` | Pick a specific sub-user by uuid or name (with an API key) |
| `username` | `PROXYHAT_USERNAME` | Explicit gateway `proxy_username` (skips the API) |
| `password` | `PROXYHAT_PASSWORD` | Explicit gateway `proxy_password` |

Credentials resolve **lazily** on first `browser.launch()`, so the factory stays
synchronous (the puppeteer-extra convention — no `await` around `puppeteer.use`).
A misconfiguration throws at launch, not on the first page.

## Targeting

Geo and session options are flat on the plugin config:

```ts
puppeteer.use(
  ProxyHatPlugin({
    apiKey: process.env.PROXYHAT_API_KEY,
    country: "us",          // ISO code or "any" (default)
    region: "california",
    city: "los_angeles",
    filter: "high",         // AI IP-quality tier
    sticky: true,           // pin ONE residential IP for the whole browser ("30m" default; pass "12h" for a custom TTL)
  }),
);
```

### Rotating vs sticky

Chromium takes **one** proxy per browser, so targeting applies to the whole
browser (every page shares it):

- **Rotating (default):** a stable gateway username means the ProxyHat gateway
  hands out a fresh residential IP on every new connection.
- **Sticky (`sticky: true`):** one sticky session id is minted once and reused
  across every page, so the entire browser exits from a single pinned IP for the
  TTL. Launch a **new browser** to rotate to a different sticky IP.

## Parallel use

One session id per worker. With `sticky` set, the plugin mints one session id for the whole browser. A single sid saturates at roughly 4-5 parallel tunnels, so run one browser (one plugin instance) per parallel worker, or leave `sticky` off (the default, rotating) for scraping and search at volume.

## How it works

`ProxyHatPlugin(options)` returns a `PuppeteerExtraPlugin`. On the first launch it
resolves your gateway credentials once (via the official [`proxyhat`](https://www.npmjs.com/package/proxyhat) SDK)
and builds the targeting-encoded gateway username with `buildProxyUsername`. Then:

- **`beforeLaunch`** injects `--proxy-server=gate.proxyhat.com:8080` into the
  Chromium args (unless you already set one).
- **`onPageCreated`** calls `page.authenticate({ username, password })` on every
  page, where `username` carries the geo/sticky targeting and `password` is the
  sub-user's gateway password. This is how Chromium authenticates to an
  authenticated HTTP proxy — one proxy per browser, auth per page.

## Advanced: a distinct proxy per page

Chromium is limited to one `--proxy-server` per browser, so this plugin keeps a
single upstream (lightweight, no extra processes). If you genuinely need a
**different exit IP per page in the same browser**, front the gateway with a
local [`proxy-chain`](https://github.com/apify/proxy-chain) forwarder per context
and point `--proxy-server` at `127.0.0.1:<port>`. That's intentionally left out
of core — most workloads want either rotating-per-connection or one browser per
identity (launch a fresh browser to get a fresh IP), both of which this plugin
covers out of the box.

## More

- Connection grammar and gateway reference: <https://docs.proxyhat.com/connecting>
- Agent-oriented notes for this package: [AGENTS.md](./AGENTS.md)

## License

MIT © [ProxyHat](https://proxyhat.com)
