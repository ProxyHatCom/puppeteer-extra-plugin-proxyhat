import { PuppeteerExtraPlugin } from "puppeteer-extra-plugin";
import {
  buildProxyUsername,
  PROXYHAT_GATEWAY,
  PROXYHAT_PORT_HTTP,
  type ConnectionTargeting,
} from "proxyhat";
import type { LaunchOptions, Page } from "puppeteer";
import { assertCityHasRegion, resolveCredentials, type CredentialOptions } from "./resolve.js";

export type { ConnectionTargeting } from "proxyhat";
export type { CredentialOptions, ResolvedCredentials } from "./resolve.js";

/**
 * Options for {@link ProxyHatPlugin}. Credentials (`apiKey` / `username` /
 * `password` / `subUser` / `baseUrl`) plus flat geo-targeting fields
 * (`country` / `region` / `city` / `filter` / `sticky`).
 */
export interface ProxyHatPluginOptions extends CredentialOptions, ConnectionTargeting {}

interface GatewayAuth {
  /** Targeting-encoded gateway username (`<base>-country-…[-sid-…]`). */
  username: string;
  /** Sub-user gateway password. */
  password: string;
}

const PROXY_SERVER_ARG = `--proxy-server=${PROXYHAT_GATEWAY}:${PROXYHAT_PORT_HTTP}`;

/**
 * puppeteer-extra plugin that sends every page through the ProxyHat residential
 * gateway.
 *
 * Chromium takes **one** proxy per browser (`--proxy-server=…`), so this plugin:
 * - injects `--proxy-server=gate.proxyhat.com:8080` in {@link beforeLaunch}; and
 * - authenticates every page in {@link onPageCreated} via `page.authenticate`
 *   with a targeting-encoded gateway username and the sub-user password.
 *
 * Rotation is automatic: for a stable rotating username the gateway hands out a
 * fresh residential IP per connection. Pass `sticky` to pin one IP for the whole
 * browser (a single sid is minted once and reused across every page).
 */
export class PuppeteerExtraPluginProxyHat extends PuppeteerExtraPlugin {
  private _auth?: Promise<GatewayAuth>;

  constructor(opts: ProxyHatPluginOptions = {}) {
    super(opts);
  }

  get name(): string {
    return "proxyhat";
  }

  /** Injecting `--proxy-server` only works for locally launched browsers. */
  get requirements(): Set<"launch" | "headful" | "dataFromPlugins" | "runLast"> {
    return new Set(["launch"]);
  }

  private get options(): ProxyHatPluginOptions {
    return this.opts as ProxyHatPluginOptions;
  }

  /**
   * Resolve credentials and mint the gateway username **once**, then reuse it for
   * the whole browser lifetime. Minting once is what makes `sticky` pin a single
   * IP across pages (the random sid is fixed here); for rotating it just keeps a
   * stable username so the gateway rotates the IP per connection.
   */
  private auth(): Promise<GatewayAuth> {
    if (!this._auth) {
      this._auth = (async () => {
        const opts = this.options;
        const targeting: ConnectionTargeting = {
          country: opts.country,
          region: opts.region,
          city: opts.city,
          sticky: opts.sticky,
          filter: opts.filter,
        };
        assertCityHasRegion(targeting, "puppeteer-extra-plugin-proxyhat");
        const creds = await resolveCredentials(opts);
        return {
          username: buildProxyUsername(creds.username, targeting),
          password: creds.password,
        };
      })();
    }
    return this._auth;
  }

  /** Point Chromium at the ProxyHat gateway (and fail fast on bad credentials). */
  async beforeLaunch(options: LaunchOptions): Promise<void> {
    const args = (options.args = options.args || []);
    if (!args.some((a) => a.startsWith("--proxy-server="))) {
      args.push(PROXY_SERVER_ARG);
    }
    // Resolve now so a misconfiguration throws at launch, not on the first page.
    await this.auth();
  }

  /** Authenticate each new page to the gateway with the targeting username. */
  async onPageCreated(page: Page): Promise<void> {
    const { username, password } = await this.auth();
    await page.authenticate({ username, password });
  }
}

/**
 * Factory following puppeteer-extra's `(options) => plugin` convention.
 *
 * ```ts
 * import puppeteer from "puppeteer-extra";
 * import { ProxyHatPlugin } from "puppeteer-extra-plugin-proxyhat";
 *
 * puppeteer.use(ProxyHatPlugin({ apiKey: process.env.PROXYHAT_API_KEY, country: "us" }));
 * const browser = await puppeteer.launch();
 * ```
 */
export function ProxyHatPlugin(options: ProxyHatPluginOptions = {}): PuppeteerExtraPluginProxyHat {
  return new PuppeteerExtraPluginProxyHat(options);
}
