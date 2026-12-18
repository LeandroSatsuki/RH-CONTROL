// @vitest-environment jsdom
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../api";
import { ReportMakerPage } from "./ReportMakerPage";

vi.mock("../api", () => ({ api: vi.fn() }));
vi.mock("../context/DemoScope", () => ({ useDemoScope: () => ({ selectedCompany: { id: 1, name: "Teste" } }) }));

let root: Root;
let host: HTMLDivElement;
const find = (selector: string) => host.querySelector<HTMLElement>(selector)!;
async function click(selector: string) {
  await act(async () => find(selector).click());
}
async function select(selector: string, value: string) {
  await act(async () => {
    const input = find(selector) as HTMLSelectElement;
    input.value = value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
const center = { id: 1, code: "ADM", name: "Administração" };
beforeEach(async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  vi.mocked(api).mockImplementation(async (path, options = {}) => {
    if (options.method === "PUT") return JSON.parse(String(options.body));
    if (path.startsWith("/demo/payroll")) return ["Ana", "Bia"].map(employee_name => ({ employee_name, result_center: center, grand_total: 10 }));
    if (path.startsWith("/demo/benefit-distributions")) return [{ employee_name: "Bia", result_center: center, benefit_name: "Alimentação", state: "SP", amount: 20 }];
    if (path === "/result-centers") return [center];
    return [];
  });
  await act(async () => root.render(<ReportMakerPage token="test" user={{ id: 1, username: "teste", full_name: "Teste", role: "ADMIN", active: true }} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

it("agrupa sem duplicar a coluna fixa e mostra contagem sem moeda", async () => {
  expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
  await select(".maker-source label:nth-child(3) select", "payroll_center");
  expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(host.querySelectorAll("thead th")).toHaveLength(6);
  await click(".maker-line:nth-child(2) button");
  expect(find("thead th:nth-child(2)").textContent).toContain("Total de proventos");
  await select('[aria-label="Agregação de Total geral"]', "count");
  expect(find("tbody td:last-child").textContent).toBe("2");
});

it("mantém filtros visíveis quando recolhidos e limpa critérios incompatíveis", async () => {
  await click(".maker-source > button");
  expect(host.querySelectorAll(".maker-criteria label")).toHaveLength(3);
  await select(".maker-source select", "Benefícios");
  await select(".maker-criteria label:last-child select", "Alimentação");
  await click(".maker-source > button");
  expect(find(".maker-applied").textContent).toContain("Alimentação");
  await select(".maker-source select", "Custo / Folha");
  expect(host.querySelector(".maker-applied")).toBeNull();
  expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
});

it("salva e reabre o modelo com filtros e colunas, sem substituir o agrupamento", async () => {
  await click(".maker-source > button");
  await select(".maker-criteria select", "ADM");
  await click(".maker-line .maker-remove");
  await click(".page-title .primary");
  await click(".maker-save .primary");
  await click(".page-title .actions button");
  await click(".page-title [aria-expanded]");
  await click(".report-template-item .secondary");
  expect(find(".maker-applied").textContent).toContain("ADM");
  expect(host.querySelectorAll("thead th")).toHaveLength(5);
  await select(".maker-source select", "Benefícios");
  expect(find("thead th").textContent).toContain("Colaborador");
  expect(host.querySelector(".maker-applied")).toBeNull();
});
