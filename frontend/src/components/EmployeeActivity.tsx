import { useEffect, useState } from "react";
import { api } from "../api";
import { attendance } from "../attendance";
import { currentCompetency } from "../competencies";
import { DemoEmployee, DemoMovement, DemoSettings } from "../mocks/demoTypes";
import { CompetencyPicker } from "./CompetencyPicker";
import { InterfaceIcon } from "./InterfaceIcon";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const date = (value: string) => value.split("-").reverse().join("/");

export function EmployeeActivity({ employee, token }: { employee: DemoEmployee; token: string }) {
  const [month, setMonth] = useState(currentCompetency);
  const [data, setData] = useState<{ links: DemoEmployee[]; events: DemoMovement[]; settings: DemoSettings }>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener("focus", refresh);
    const scope = "company_id=" + employee.company_id;
    setError(false);
    Promise.all([
      api<DemoEmployee[]>("/employees/" + employee.id + "/history?" + scope, {}, token),
      api<DemoMovement[]>("/demo/movements?employment_id=" + employee.id + "&" + scope, {}, token),
      api<DemoSettings>("/demo/settings?" + scope, {}, token)
    ]).then(([history, movements, settings]) => {
      if (!active) return;
      const links = history.filter(link => link.company_id === employee.company_id);
      const ids = new Set(links.map(link => link.id));
      const events = movements.filter(row => row.company_id === employee.company_id && ids.has(row.employee_id));
      setData({ links, events, settings });
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [employee, token, revision]);

  if (error) return <p role="alert">Não foi possível atualizar o histórico. <button className="secondary" onClick={() => setRevision(value => value + 1)}>Tentar novamente</button></p>;
  if (!data) return <p role="status">Consultando movimentações…</p>;
  const { links, events, settings } = data;
  const summary = attendance(links, events, month, settings);
  return <section className="drawer-section employee-activity">
    <div className="attendance-head">
      <div><h3>Assiduidade</h3><strong>{summary.rate === null ? "Sem jornada prevista" : percent.format(summary.rate)}</strong></div>
      <CompetencyPicker value={month} onChange={setMonth} unrestricted />
    </div>
    <p>{decimal.format(summary.planned)} h previstas · {summary.days} {summary.days === 1 ? "dia" : "dias"} com falta · {decimal.format(summary.missing)} h de falta</p>
    <p>Atestados: {decimal.format(summary.medical)} h · Afastamentos: {decimal.format(summary.leave)} h</p>
    <small>Estimativa pelas faltas lançadas, sem registro de ponto. Férias, atestados e afastamentos ficam fora da jornada prevista.</small>
    <div className="attendance-head">
      <h3>Histórico de movimentos · {events.length}</h3>
      <button type="button" className="secondary" onClick={() => setRevision(value => value + 1)}><InterfaceIcon name="refresh" />Atualizar</button>
    </div>
    <div className="employee-events">
      {events.map(row => <article key={row.id}>
        <time>{date(row.start_date)}{row.end_date && row.end_date !== row.start_date && " a " + date(row.end_date)}</time>
        <div><strong>{row.type}</strong> · {row.status}{row.hour_impact > 0 && " · " + decimal.format(row.hour_impact) + " h"}
          <div>{row.observation}</div></div>
      </article>)}
      {!events.length && <p>Nenhuma movimentação registrada.</p>}
    </div>
    <h3>Histórico de vínculos</h3>
    {links.map(link => <p key={link.id}>{link.employment_type.name} · {date(link.admission_date)} até {link.termination_date ? date(link.termination_date) : "atual"} · {link.employee_code} · {link.result_center.code}</p>)}
  </section>;
}
