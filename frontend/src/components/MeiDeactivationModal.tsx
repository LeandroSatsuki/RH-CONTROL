import { useEffect, useState } from "react";

export type DeactivationContract = { id: number; start_date: string; end_date: string };
export type MeiDeactivationDecision = {
  mei_contract_action: "keep" | "terminate";
  mei_contract_ids: number[];
  mei_terminated_on?: string;
  mei_attachment_name?: string;
  mei_attachment_data_url?: string;
};

export function MeiDeactivationModal({ name, contracts, busy, error, onCancel, onConfirm }: {
  name: string; contracts: DeactivationContract[]; busy: boolean; error: string;
  onCancel: () => void; onConfirm: (decision: MeiDeactivationDecision) => void;
}) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [date, setDate] = useState(today);
  const [attachment, setAttachment] = useState({ name: "", data: "" });
  const [fileError, setFileError] = useState("");
  const [reading, setReading] = useState(false);
  const minDate = contracts.map(item => item.start_date).sort().at(-1)!;
  const maxDate = [today, ...contracts.map(item => item.end_date)].sort()[0];
  const disabled = busy || reading;
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !disabled) onCancel(); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [disabled, onCancel]);

  async function readAttachment(file?: File) {
    setAttachment({ name: "", data: "" }); setFileError("");
    if (!file) return;
    if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setFileError("Selecione PDF, PNG ou JPEG de até 10 MB."); return;
    }
    setReading(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Não foi possível ler o arquivo.")); reader.readAsDataURL(file);
      });
      setAttachment({ name: file.name, data });
    } catch { setFileError("Não foi possível ler o arquivo. Selecione-o novamente."); }
    finally { setReading(false); }
  }

  function confirm(action: "keep" | "terminate") {
    onConfirm({ mei_contract_action: action, mei_contract_ids: contracts.map(item => item.id),
      ...(action === "terminate" ? { mei_terminated_on: date, mei_attachment_name: attachment.name, mei_attachment_data_url: attachment.data } : {}) });
  }

  return <div className="presentation-modal movement-modal-backdrop" onClick={() => !disabled && onCancel()}>
    <section className="presentation-modal-panel movement-modal quick-modal" role="dialog" aria-modal="true" aria-labelledby="mei-deactivation-title" onClick={event => event.stopPropagation()}>
      <div className="presentation-modal-header movement-modal-header">
        <div><h2 id="mei-deactivation-title">MEI com contrato vigente</h2><p><strong>{name}</strong></p></div>
        <button type="button" className="icon-button" aria-label="Fechar" onClick={onCancel} disabled={disabled}>×</button>
      </div>
      <div className="presentation-modal-body movement-modal-body">
        <p>Ao inativar este MEI, deseja também rescindir o contrato?</p>
        <ul>{contracts.map(item => <li key={item.id}>Contrato #{item.id}: {item.start_date.split("-").reverse().join("/")} a {item.end_date.split("-").reverse().join("/")}</li>)}</ul>
        <p className="note">A rescisão será registrada como distrato. O contrato, os documentos e os custos anteriores serão preservados. Reativar o cadastro não reativa o contrato.</p>
        <label>Data da rescisão<input type="date" value={date} min={minDate} max={maxDate} onChange={event => setDate(event.target.value)} disabled={disabled} /></label>
        <label>Documento de distrato (obrigatório para rescindir)<input type="file" accept="application/pdf,image/png,image/jpeg" disabled={disabled} onChange={event => void readAttachment(event.target.files?.[0])} /></label>
        {reading && <p>Lendo documento…</p>}
        {(error || fileError) && <p role="alert" className="field-feedback error">{error || fileError}</p>}
        <div className="actions movement-modal-actions">
          <button autoFocus type="button" className="secondary" onClick={onCancel} disabled={disabled}>Voltar</button>
          <button type="button" className="secondary" onClick={() => confirm("keep")} disabled={disabled}>Inativar e manter contrato</button>
          <button type="button" className="danger" onClick={() => confirm("terminate")} disabled={disabled || !attachment.data || !date || date < minDate || date > maxDate}>Inativar e rescindir</button>
        </div>
      </div>
    </section>
  </div>;
}
