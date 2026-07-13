/**
 * Minimal puppeteer-extra + ProxyHat example.
 *
 *   PROXYHAT_API_KEY=ph_xxx npx tsx examples/basic.ts
 *
 * Every page in the browser exits from a US residential IP. The gateway rotates
 * a fresh IP per connection; pass `sticky: true` to pin one IP for the browser.
 */
import puppeteer from "puppeteer-extra";
import { ProxyHatPlugin } from "puppeteer-extra-plugin-proxyhat";

puppeteer.use(
  ProxyHatPlugin({
    apiKey: process.env.PROXYHAT_API_KEY,
    country: "us",
  }),
);

const browser = await puppeteer.launch({ headless: true });
const page = await browser.newPage();
await page.goto("https://httpbin.org/ip", { waitUntil: "domcontentloaded" });
console.log(await page.evaluate(() => document.body.innerText));
await browser.close();
