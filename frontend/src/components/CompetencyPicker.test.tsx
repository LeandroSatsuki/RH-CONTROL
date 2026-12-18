// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CompetencyPicker, DisplayedMonth, HeaderMonth } from "./CompetencyPicker";

let root: Root;
let host: HTMLDivElement;
const click = (selector: string) => act(() => host.querySelector<HTMLButtonElement>(selector)!.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Screen() {
  const [selected, setSelected] = useState("");
  const [month, setMonth] = useState("2026-12");
  return <DisplayedMonth.Provider value={setSelected}>
    <HeaderMonth selected={selected} />
    <CompetencyPicker value={month} onChange={setMonth} />
  </DisplayedMonth.Provider>;
}

it("navegar entre anos não muda a consulta até escolher um mês", () => {
  act(() => root.render(<Screen />));
  const dialog = host.querySelector("dialog")!;
  dialog.showModal = vi.fn();
  dialog.close = vi.fn();
  click(".month-trigger");
  expect(host.querySelectorAll(".month-grid button")).toHaveLength(12);
  click('[aria-label="Próximo ano"]');
  expect(host.querySelector(".header-month strong")?.textContent).toBe("Dezembro 2026");
  click(".month-grid button:nth-child(2)");
  expect(host.querySelector(".header-month strong")?.textContent).toBe("Fevereiro 2027");
  expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("Fevereiro");
  click(".month-today");
  expect(host.querySelector(".header-month strong")?.textContent).toBe("Dezembro 2026");
});

it("atualiza o mês do cabeçalho na virada do ano sem consulta ativa", () => {
  act(() => root.render(<HeaderMonth selected="" />));
  act(() => { vi.advanceTimersByTime(60000); });
  expect(host.querySelector("strong")?.textContent).toBe("Janeiro 2027");
});

it("mantém a origem separada da consulta e preserva o formato enviado", () => {
  const display = vi.fn();
  act(() => root.render(<DisplayedMonth.Provider value={display}><form>
    <CompetencyPicker name="competency" disabled value="2024-06" onChange={vi.fn()} unrestricted />
  </form></DisplayedMonth.Provider>));
  expect(display).not.toHaveBeenCalled();
  expect(host.querySelector("button")!.disabled).toBe(true);
  expect(new FormData(host.querySelector("form")!).get("competency")).toBe("2024-06");
});
