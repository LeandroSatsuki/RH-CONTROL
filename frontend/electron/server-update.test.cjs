const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { createServerUpdater, selectUpdate } = require("./server-update.cjs");

const local = "http://192.168.0.78:8000/api";
const bytes = Buffer.from("fake package: never executed");
function release(version, options = {}) {
  const name = "Nexo-Servidor-Atualizador-" + version + ".exe";
  return {
    tag_name: "v" + version, draft: false, prerelease: false,
    assets: [{ name, state: "uploaded", size: bytes.length,
      digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
      browser_download_url: `https://github.com/LeandroSatsuki/RH-CONTROL/releases/download/v${version}/${name}` }],
    ...options
  };
}

test("selects only newer stable server packages with verified metadata", () => {
  const forged = release("3.0.0");
  forged.assets[0].browser_download_url = "https://example.com/a.exe";
  assert.equal(selectUpdate([
    release("1.2.0"), release("9.0.0", { draft: true }), release("8.0.0", { prerelease: true }),
    release("4.0.0", { assets: [] }), forged, release("1.3.9"), release("1.3.10")
  ], "1.3.2")?.version, "1.3.10");
  assert.equal(selectUpdate([release("1.3.2")], "1.3.2"), null);
});

function setup(options = {}) {
  let version = "1.3.2", role = options.role || "ADMIN", calls = [], launches = 0;
  const updater = createServerUpdater({
    platform: "win32", interfaces: () => ({ lan: [{ family: "IPv4", address: "192.168.0.78" }] }),
    access: async () => { if (options.missing) throw Error("not installed"); },
    request: async (url, init) => {
      calls.push(url);
      if (url.endsWith("/auth/me")) {
        assert.equal(init.headers.Authorization, "Bearer token");
        assert.equal(init.redirect, "error");
        return { ok: true, json: async () => ({ role }) };
      }
      if (url.endsWith("/health")) return { ok: true, json: async () => ({ status: "ok", version }) };
      assert.equal(init.headers, undefined);
      if (url.startsWith("https://api.github.com")) return { ok: true, json: async () => [release("1.3.3")] };
      if (options.expire) role = "CONSULTANT";
      return { ok: true, url: "https://release-assets.githubusercontent.com/example", body: [options.corrupt ? Buffer.alloc(bytes.length) : bytes] };
    },
    confirm: options.confirm || (async () => true),
    open: async folder => {
      launches++;
      assert.deepEqual(await fs.readFile(path.join(folder, "Nexo-Servidor-Atualizador.exe")), bytes);
      if (options.failure) throw Error("backup failed");
      if (!options.stale) version = "1.3.3";
    }
  });
  return { updater, calls, launches: () => launches };
}

test("remote machines and machines without an installation do not contact any API", async () => {
  for (const [options, url] of [[{}, "http://192.168.0.77:8000/api"], [{ missing: true }, local]]) {
    const { updater, calls } = setup(options);
    assert.equal(await updater.status(url, "token"), null);
    assert.deepEqual(calls, []);
  }
});

test("only a confirmed local administrator can enter the update flow", async () => {
  const { updater, calls } = setup({ role: "CONSULTANT" });
  await assert.rejects(updater.update(local, "token"), /administrador/);
  assert.deepEqual(calls, ["http://127.0.0.1:8000/api/auth/me"]);
});

test("cancellation does not download the executable", async () => {
  const { updater, calls, launches } = setup({ confirm: async () => false });
  assert.deepEqual(await updater.update(local, "token"), { state: "cancelled" });
  assert.equal(launches(), 0);
  assert.equal(calls.some(url => url.endsWith(".exe")), false);
});

test("corruption and an expired session block execution after download", async () => {
  for (const [opts, error] of [[{ corrupt: true }, /Integridade/], [{ expire: true }, /sessão/]]) {
    const { updater, launches } = setup(opts);
    await assert.rejects(updater.update(local, "token"), error);
    assert.equal(launches(), 0);
  }
});

test("waits for the updater and checks the installed API version", async () => {
  assert.deepEqual(await setup().updater.update(local, "token"), { state: "updated", version: "1.3.3" });
  await assert.rejects(setup({ failure: true }).updater.update(local, "token"), /backup failed/);
  await assert.rejects(setup({ stale: true }).updater.update(local, "token"), /não foi confirmada/);
});

test("blocks concurrent updates in the same process", async () => {
  let finish;
  const { updater } = setup({ confirm: () => new Promise(resolve => { finish = resolve; }) });
  const first = updater.update(local, "token");
  assert.deepEqual(await updater.update(local, "token"), { state: "busy" });
  await new Promise(resolve => setImmediate(resolve));
  finish(false);
  await first;
});
