import { useState } from "react";
import { api } from "../api";
import { DemoEmployee } from "../mocks/demoTypes";

const rates = { transport_daily: "Vale transporte", meal_daily: "Alimentação" };
type Rate = keyof typeof rates;
const keys = Object.keys(rates) as Rate[];
type Values = Partial<Record<Rate, string>>;
export function ratePayload(values: Values, benefits: string[]) {
  return Object.fromEntries(keys.map(key => [key, benefits.includes(rates[key]) && values[key] ? Number(values[key]) : null]));
}

export function DailyRates({ benefits, values, change }: {
  benefits: string[]; values: Values; change: (patch: Values) => void;
}) {
  return <>{keys.filter(key => benefits.includes(rates[key])).map(key =>
    <label key={key}>{rates[key]} · R$/dia
      <input type="number" min="0" step="0.01" placeholder="Opcional" value={values[key] ?? ""}
        onChange={event => change({ [key]: event.target.value })} />
    </label>)}</>;
}

export function BulkEmployees({ rows, token, titles, supervisors, close }: {
  rows: DemoEmployee[]; token: string; titles: string[]; supervisors: string[]; close: (saved: boolean) => void;
}) {
  const first = rows[0];
  const [fields, setFields] = useState<Record<string, string>>({
    supervisor_name: first.supervisor_name ?? "", job_title: first.job_title,
    transport_daily: String(first.transport_daily ?? ""), meal_daily: String(first.meal_daily ?? "")
  });
  const [enabled, setEnabled] = useState<string[]>([]);
  const [benefits, setBenefits] = useState<string[]>(first.benefits ?? []);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const labels: Record<string, string> = { job_title: "Cargo", supervisor_name: "Supervisor",
    transport_daily: "VT · R$/dia", meal_daily: "Alimentação · R$/dia" };
  const options = ["Vale transporte", "Alimentação", "Cesta básica", "Plano de saúde", "Plano odontológico", "Seguro de vida"];
  const toggle = (key: string) => <label className="check"><input type="checkbox" checked={enabled.includes(key)}
    onChange={() => setEnabled(old => old.includes(key) ? old.filter(k => k !== key) : [...old, key])} />{labels[key] ?? key}</label>;
  async function save() {
    setBusy(true);
    setError("");
    try {
      const changes = Object.fromEntries(enabled.filter(k => k in labels).map(k =>
        [k, keys.includes(k as Rate) ? (fields[k] ? Number(fields[k]) : null) : fields[k]]));
      await api("/employees/bulk-edit?company_id=" + first.company_id, { method: "POST", body: JSON.stringify({
        ids: rows.map(row => row.id), ...changes,
        benefits: Object.fromEntries(enabled.filter(k => options.includes(k)).map(k => [k, benefits.includes(k)]))
      }) }, token);
      close(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível aplicar."); setBusy(false); }
  }
  return <div className="modal-backdrop"><form className="modal-card employee-bulk" role="dialog" aria-modal="true" aria-label="Edição múltipla"
    onSubmit={event => { event.preventDefault(); if (review) void save(); else setReview(true); }}>
    <h2>Edição múltipla · {rows.length} colaboradores</h2>
    {review ? <>
      <p>Confira o que será aplicado a todos:</p>
      <ul>{enabled.map(k => <li key={k}>{labels[k] ?? k}: <strong>{options.includes(k) ? benefits.includes(k) ? "Ativar" : "Desativar" : fields[k] || "Limpar"}</strong></li>)}</ul>
      <details><summary>Conferir selecionados</summary>{rows.map(row => <p key={row.id}>{row.employee_code} · {row.employee.full_name}</p>)}</details>
    </> : <>
      <p>Base: primeiro selecionado. Marque só os campos que deseja aplicar a todos.</p>
      <div className="bulk-locked">{Object.entries({ Nome: first.employee.full_name, Matrícula: first.employee_code,
        "CPF/CNPJ": first.employee.cpf, Endereço: first.street, Modalidade: first.employment_type.name, CR: first.result_center.code,
        Admissão: first.admission_date, Salário: first.salary_base }).map(([name, value]) =>
        <label key={name}>{name}<input disabled value={value ?? ""} /></label>)}</div>
      <p>Dados pessoais, bancários e de vínculo ficam protegidos.</p>
      <div className="bulk-fields">{[...Object.keys(labels), ...options].map(k => <div key={k}>{toggle(k)}
        {options.includes(k) ? <select aria-label={"Situação de " + k} disabled={!enabled.includes(k)} value={benefits.includes(k) ? "on" : "off"}
          onChange={e => setBenefits(e.target.value === "on" ? [...benefits, k] : benefits.filter(b => b !== k))}>
          <option value="on">Ativar</option><option value="off">Desativar</option></select>
        : keys.includes(k as Rate) ? <input type="number" min="0" step="0.01" disabled={!enabled.includes(k)} aria-label={labels[k]} placeholder="Sem diária" value={fields[k]}
          onChange={e => setFields({ ...fields, [k]: e.target.value })} />
        : <select disabled={!enabled.includes(k)} aria-label={labels[k]} required={k === "job_title"} value={fields[k]}
            onChange={e => setFields({ ...fields, [k]: e.target.value })}>
          <option value="">{k === "job_title" ? "Selecione" : "Sem supervisor"}</option>
          {Array.from(new Set([fields[k], ...(k === "job_title" ? titles : supervisors)])).filter(Boolean).map(v => <option key={v}>{v}</option>)}
        </select>}
      </div>)}</div>
    </>}
    {error && <p role="alert" className="feedback error">{error}</p>}
    <div className="modal-actions"><button type="button" disabled={busy} className="secondary" onClick={() => review ? setReview(false) : close(false)}>{review ? "Voltar" : "Cancelar"}</button>
      <button className="primary" disabled={busy || !enabled.length}>{review ? "Aplicar a todos" : "Revisar alterações"}</button></div>
  </form></div>;
}
