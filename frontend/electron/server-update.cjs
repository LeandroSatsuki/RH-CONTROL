const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
const { createHash } = require("node:crypto");

const REPO = "LeandroSatsuki/RH-CONTROL";
const LOCAL = "http://127.0.0.1:8000";
const VERSION = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const LIMIT = 32 * 1024 * 1024;
const compare = (a, b) => a.split(".").map(Number).reduce((n, v, i) => n || v - Number(b.split(".")[i]), 0);

function localAddress(apiUrl, interfaces = os.networkInterfaces()) {
  try {
    const url = new URL(apiUrl);
    return url.protocol === "http:" && url.port === "8000" && url.pathname === "/api"
      && !url.username && !url.password && !url.search && !url.hash
      && (["localhost", "127.0.0.1"].includes(url.hostname)
        || Object.values(interfaces).flat().some(entry => entry?.family === "IPv4" && entry.address === url.hostname));
  } catch { return false; }
}

function selectUpdate(releases, installed) {
  if (!VERSION.test(installed) || !Array.isArray(releases)) return null;
  return releases.flatMap(release => {
    const version = String(release.tag_name ?? "").slice(1);
    if (release.draft !== false || release.prerelease !== false || !VERSION.test(version)
      || release.tag_name !== "v" + version || compare(version, installed) <= 0) return [];
    const name = "Nexo-Servidor-Atualizador-" + version + ".exe";
    const url = `https://github.com/${REPO}/releases/download/v${version}/${name}`;
    const asset = release.assets?.find(a => a.name === name && a.state === "uploaded"
      && a.browser_download_url === url && /^sha256:[a-f0-9]{64}$/.test(a.digest)
      && Number.isSafeInteger(a.size) && a.size > 0 && a.size <= LIMIT);
    return asset ? [{ version, name, url, digest: asset.digest.slice(7), size: asset.size }] : [];
  }).sort((a, b) => compare(b.version, a.version))[0] ?? null;
}

async function verifiedBytes(response, asset) {
  if (!response.ok || !response.body) throw Error("Não foi possível baixar o atualizador.");
  const final = new URL(response.url);
  if (final.protocol !== "https:" || !["github.com", "release-assets.githubusercontent.com"].includes(final.hostname))
    throw Error("Origem inesperada do atualizador.");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > asset.size) throw Error("Tamanho do atualizador não confere.");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  if (size !== asset.size || createHash("sha256").update(bytes).digest("hex") !== asset.digest)
    throw Error("Integridade do atualizador não confere.");
  return bytes;
}

function createServerUpdater({ request = fetch, confirm, open, platform = process.platform,
  interfaces = os.networkInterfaces, access = fs.access, temp = os.tmpdir() }) {
  let busy = false;
  const json = async (url, options = {}) => {
    const response = await request(url, { ...options, redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw Error("Não foi possível consultar a versão ou confirmar a sessão local.");
    return response.json();
  };
  const status = async (apiUrl, token) => {
    if (platform !== "win32" || !localAddress(apiUrl, interfaces())
      || typeof token !== "string" || !token || token.length > 4096) return null;
    try {
      await Promise.all([".env", "scripts/server-update.ps1", "backend/.venv/Scripts/python.exe"].map(
        name => access(path.win32.join("C:\\Nexo", name))
      ));
      const user = await json(LOCAL + "/api/auth/me", { headers: { Authorization: "Bearer " + token } });
      if (user.role !== "ADMIN") return null;
      const health = await json(LOCAL + "/health");
      return health.status === "ok" && VERSION.test(health.version) ? { version: health.version } : null;
    } catch { return null; }
  };
  return {
    status,
    async update(apiUrl, token) {
      if (busy) return { state: "busy" };
      busy = true;
      let folder;
      try {
        const installed = await status(apiUrl, token);
        if (!installed) throw Error("Atualize apenas no servidor local com uma sessão de administrador.");
        const releases = await json(`https://api.github.com/repos/${REPO}/releases?per_page=30`);
        const asset = selectUpdate(releases, installed.version);
        if (!asset) return { state: "current" };
        if (!await confirm(installed.version, asset.version)) return { state: "cancelled" };
        const bytes = await verifiedBytes(await request(asset.url, { signal: AbortSignal.timeout(120000) }), asset);
        const fresh = await status(apiUrl, token);
        if (!fresh || fresh.version !== installed.version) throw Error("A sessão ou a versão do servidor mudou. Consulte novamente.");
        folder = await fs.mkdtemp(path.join(temp, "nexo-server-update-"));
        const file = path.join(folder, "Nexo-Servidor-Atualizador.exe");
        await fs.writeFile(file, bytes, { flag: "wx", mode: 0o600 });
        await open(folder);
        const updated = await status(apiUrl, token);
        if (updated?.version !== asset.version)
          throw Error("A versão esperada não foi confirmada. Consulte o atualizador ou rode server-status.bat.");
        return { state: "updated", version: asset.version };
      } finally {
        busy = false;
        if (folder) await fs.rm(folder, { recursive: true, force: true }).catch(() => {});
      }
    }
  };
}

module.exports = { createServerUpdater, localAddress, selectUpdate, verifiedBytes };
