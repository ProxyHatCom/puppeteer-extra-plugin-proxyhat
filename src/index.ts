import { ProxyHatPlugin } from "./plugin.js";

export {
  ProxyHatPlugin,
  PuppeteerExtraPluginProxyHat,
  type ProxyHatPluginOptions,
} from "./plugin.js";
export type { ConnectionTargeting } from "./plugin.js";
export type { CredentialOptions, ResolvedCredentials } from "./plugin.js";
export { resolveCredentials } from "./resolve.js";

/**
 * Default export is the plugin factory, matching puppeteer-extra's convention
 * (`puppeteer.use(require('puppeteer-extra-plugin-proxyhat')({ … }))`).
 */
export default ProxyHatPlugin;
