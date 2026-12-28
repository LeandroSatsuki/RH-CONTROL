import { useEffect, useState } from "react";
import { API_URL, isLocalDataMode } from "../api";
import { InterfaceIcon } from "./InterfaceIcon";

export function ServerUpdateCard({ token }: { token: string }) {
  const updater = !isLocalDataMode() ? window.nexoServerUpdater : undefined;
  const [version, setVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!updater) return;
    let active = true;
    updater.status(API_URL, token).then(status => {
      if (active) setVersion(status?.version ?? "");
    }).catch(() => {});
    return () => { active = false; };
  }, [updater, token]);

  if (!updater || !version) return null;

  async function update() {
    if (!updater || busy) return;
    setBusy(true);
    setError(false);
    setMessage("");
    try {
      const status = await updater.run(API_URL, token);
      switch (status.state) {
        case "updated":
          setMessage(`Servidor atualizado. A API confirmou a versão ${status.version}.`);
          break;
        case "current":
          setMessage("Nenhum pacote oficial de servidor mais recente disponível.");
          break;
        case "busy":
          setMessage("Já existe uma consulta ou um download em andamento.");
          break;
        case "error":
          setError(true);
          setMessage(status.message ?? "Não foi possível abrir o atualizador.");
          break;
      }
    } catch {
      setError(true);
      setMessage("Não foi possível abrir o atualizador.");
    } finally {
      try {
        const status = await updater.status(API_URL, token);
        if (status) setVersion(status.version);
      } catch { /* Keep the last known version while the API restarts. */ }
      setBusy(false);
    }
  }

  return <section className="panel settings-section">
    <h2>Servidor local</h2>
    <p>Versão instalada: <strong>{version}</strong></p>
    <p>O Windows solicitará permissão de administrador. O atualizador faz o backup antes de reiniciar a API.</p>
    <button type="button" className="secondary" disabled={busy} onClick={() => void update()}>
      <InterfaceIcon name="update" />{busy ? "Atualização em andamento…" : "Atualizar servidor"}
    </button>
    {busy && <p role="status">Se o instalador abrir, acompanhe o backup e a instalação na janela do Windows.</p>}
    {message && <p role={error ? "alert" : "status"}>{message}</p>}
  </section>;
}
