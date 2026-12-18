import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { currentCompetency } from "../competencies";
import { InterfaceIcon } from "./InterfaceIcon";

const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export function monthLabel(value: string) {
  const [year, month] = value.split("-");
  return months[Number(month) - 1] ? months[Number(month) - 1] + " " + year : value;
}

export const DisplayedMonth = createContext<(value: string) => void>(() => {});

export function HeaderMonth({ selected }: { selected: string }) {
  const [today, setToday] = useState(currentCompetency);
  useEffect(() => {
    const sync = () => setToday(currentCompetency());
    const timer = window.setInterval(sync, 60000);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, []);
  return <div className="header-month">
    <small>{selected && selected !== today ? "Competência em tela" : "Competência atual"}</small>
    <strong>{monthLabel(selected || today)}</strong>
  </div>;
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  unrestricted?: boolean;
  name?: string;
  label?: string;
};

export function CompetencyPicker({ value, onChange, disabled, unrestricted, name, label = "Competência" }: Props) {
  const display = useContext(DisplayedMonth);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const current = currentCompetency();
  const base = Number(current.slice(0, 4));
  const min = unrestricted ? 1 : Math.min(base - 1, Number(value.slice(0, 4)));
  const max = unrestricted ? 9999 : Math.max(base + 1, Number(value.slice(0, 4)));
  useLayoutEffect(() => {
    if (name) return;
    display(value);
    return () => display("");
  }, [display, name, value]);

  function choose(next: string) {
    dialog.current?.close();
    if (next !== value && !disabled) onChange(next);
  }

  return <div className="month-picker">
    <span>{label}</span>
    {name && <input type="hidden" name={name} value={value} />}
    <button type="button" className="month-trigger" disabled={disabled} aria-haspopup="dialog"
      aria-label={label + ": " + monthLabel(value)} onClick={() => {
        setYear(Number(value.slice(0, 4)));
        dialog.current?.showModal();
        requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus());
      }}>
      <InterfaceIcon name="calendar" /><strong>{monthLabel(value)}</strong><span aria-hidden="true">⌄</span>
    </button>
    <dialog ref={dialog} aria-labelledby={title} className="month-dialog" onClick={event => {
      if (event.target === event.currentTarget) dialog.current?.close();
    }}>
      <div className="month-body">
        <div className="month-heading"><h2 id={title}>{label}</h2>
          <button type="button" aria-label="Fechar calendário" onClick={() => dialog.current?.close()}><InterfaceIcon name="cancel" /></button>
        </div>
        <div className="month-year">
          <button type="button" disabled={year <= min} onClick={() => setYear(year - 1)} aria-label="Ano anterior">‹</button>
          <strong aria-live="polite">{year}</strong>
          <button type="button" disabled={year >= max} onClick={() => setYear(year + 1)} aria-label="Próximo ano">›</button>
        </div>
        <div className="month-grid">
          {months.map((month, index) => {
            const id = String(year).padStart(4, "0") + "-" + String(index + 1).padStart(2, "0");
            return <button type="button" key={month} aria-pressed={id === value} aria-current={id === current ? "date" : undefined}
              onClick={() => choose(id)}>{month}</button>;
          })}
        </div>
        <button type="button" className="month-today" onClick={() => choose(current)}>Mês atual · {monthLabel(current)}</button>
      </div>
    </dialog>
  </div>;
}
