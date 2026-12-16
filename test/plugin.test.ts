import { describe, expect, it, vi } from "vitest";

// Keep the real connection helpers (buildProxyUsername, gateway constants) but
// stub the management client so an API key resolves without hitting the network.
const listMock = vi.fn();
vi.mock("proxyhat", async (importOriginal) => {
  const actual = await importOriginal<typeof import("proxyhat")>();
  return {
    ...actual,
    ProxyHat: class {
      sub_users = { list: listMock };
    },
  };
});

const { ProxyHatPlugin, PuppeteerExtraPluginProxyHat } = await import("../src/index.js");
const indexDefault = (await import("../src/index.js")).default;

/** Minimal puppeteer `Page` stand-in that records `authenticate` calls. */
function fakePage() {
  return { authenticate: vi.fn(async () => {}), url: () => "about:blank" };
}

describe("ProxyHatPlugin", () => {
  it("is the default export and a `(options) => plugin` factory", () => {
    expect(indexDefault).toBe(ProxyHatPlugin);
    const plugin = ProxyHatPlugin({ username: "u", password: "p" });
    expect(plugin).toBeInstanceOf(PuppeteerExtraPluginProxyHat);
    expect(plugin.name).toBe("proxyhat");
  });

  it("injects --proxy-server for the gateway into launch args", async () => {
    const plugin = ProxyHatPlugin({ username: "user", password: "pass", country: "us" });
    const options: { args: string[] } = { args: [] };
    await plugin.beforeLaunch(options as never);
    expect(options.args).toContain("--proxy-server=gate.proxyhat.com:8080");
  });

  it("does not duplicate an existing --proxy-server arg", async () => {
    const plugin = ProxyHatPlugin({ username: "user", password: "pass" });
    const options = { args: ["--proxy-server=example.com:1234"] };
    await plugin.beforeLaunch(options as never);
    expect(options.args.filter((a) => a.startsWith("--proxy-server="))).toHaveLength(1);
  });

  it("authenticates each page with the targeting username and sub-user password", async () => {
    const plugin = ProxyHatPlugin({ username: "user", password: "pass", country: "us" });
    const page = fakePage();
    await plugin.onPageCreated(page as never);
    expect(page.authenticate).toHaveBeenCalledOnce();
    const creds = page.authenticate.mock.calls[0][0] as { username: string; password: string };
    expect(creds.username).toContain("user-country-us");
    expect(creds.password).toBe("pass");
    expect(creds.username).not.toContain("-sid-"); // rotating, no sticky id
  });

  it("reflects geo targeting (region / city / filter) in the username", async () => {
    const plugin = ProxyHatPlugin({
      username: "user",
      password: "pass",
      country: "us",
      region: "california",
      city: "los_angeles",
      filter: "high",
    });
    const page = fakePage();
    await plugin.onPageCreated(page as never);
    const { username } = page.authenticate.mock.calls[0][0] as { username: string };
    expect(username).toContain("country-us");
    expect(username).toContain("region-california");
    expect(username).toContain("city-los_angeles");
    expect(username).toContain("filter-high");
  });

  it("pins one sticky IP across every page of the browser", async () => {
    const plugin = ProxyHatPlugin({ username: "user", password: "pass", country: "de", sticky: true });
    const p1 = fakePage();
    const p2 = fakePage();
    await plugin.onPageCreated(p1 as never);
    await plugin.onPageCreated(p2 as never);
    const u1 = (p1.authenticate.mock.calls[0][0] as { username: string }).username;
    const u2 = (p2.authenticate.mock.calls[0][0] as { username: string }).username;
    expect(u1).toContain("-sid-");
    expect(u1).toContain("-ttl-30m");
    expect(u1).toBe(u2); // same browser -> same pinned IP
  });

  it("mints a distinct sticky session per plugin instance (per browser)", async () => {
    const opts = { username: "user", password: "pass", sticky: true } as const;
    const a = fakePage();
    const b = fakePage();
    await ProxyHatPlugin({ ...opts }).onPageCreated(a as never);
    await ProxyHatPlugin({ ...opts }).onPageCreated(b as never);
    const ua = (a.authenticate.mock.calls[0][0] as { username: string }).username;
    const ub = (b.authenticate.mock.calls[0][0] as { username: string }).username;
    expect(ua).not.toBe(ub);
  });

  it("resolves an API key to an active sub-user for the auth password", async () => {
    listMock.mockResolvedValue([
      { uuid: "1", name: "live", suspended_at: null, traffic_limit: 0, used_traffic: 0, proxy_username: "gwu", proxy_password: "gwp" },
    ]);
    const plugin = ProxyHatPlugin({ apiKey: "ph_key", country: "gb" });
    const page = fakePage();
    await plugin.onPageCreated(page as never);
    const creds = page.authenticate.mock.calls[0][0] as { username: string; password: string };
    expect(creds.username).toContain("gwu-country-gb");
    expect(creds.password).toBe("gwp");
  });
});

describe("city requires region", () => {
  it("rejects a city without a region", async () => {
    const plugin = ProxyHatPlugin({ username: "user", password: "pass", country: "us", city: "los_angeles" });
    await expect(plugin.onPageCreated(fakePage() as never)).rejects.toThrow(/requires `region`/);
  });
});
