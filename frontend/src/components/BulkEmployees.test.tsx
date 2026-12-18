// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { api } from "../api";
import { BulkEmployees, ratePayload } from "./BulkEmployees";
import { dailyTotal } from "../pages/BenefitsPage";
import { DemoEmployee } from "../mocks/demoTypes";
vi.mock("../api", () => ({ api: vi.fn() }));

it("calcula adicionais em centavos sem multiplicar o fixo", () => {
  expect(dailyTotal({ daysWorked: 20, valuePerDay: 10.25, dailyExtra: 1.25, totalExtra: 5 })).toBe(235);
  expect(dailyTotal({ daysWorked: 0, valuePerDay: 10.25, dailyExtra: 1.25, totalExtra: 5 })).toBe(5);
  expect(ratePayload({ transport_daily: "", meal_daily: "12.35" }, ["Vale transporte", "Alimentação"])).toEqual({ transport_daily: null, meal_daily: 12.35 });
});

it("usa o primeiro selecionado e envia apenas campos marcados após revisão", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const rows = [3, 1].map(id => ({ id, company_id: 1, employee: { full_name: "Pessoa " + id },
    employment_type: { name: "CLT" }, result_center: { code: "CR" }, job_title: "Cargo " + id,
    supervisor_name: "Supervisor " + id, benefits: ["Cesta básica"] })) as DemoEmployee[];
  const div = document.createElement("div");
  document.body.append(div);
  const root = createRoot(div);
  try {
    await act(async () => root.render(<BulkEmployees rows={rows} token="token" close={vi.fn()} titles={[]} supervisors={[]} />));
    expect(div.querySelector<HTMLInputElement>("input:disabled")!.value).toBe("Pessoa 3");
    await act(async () => div.querySelector<HTMLInputElement>(".bulk-fields input")!.click());
    await act(async () => div.querySelector<HTMLButtonElement>(".primary")!.click());
    expect(api).not.toHaveBeenCalled();
    await act(async () => div.querySelector<HTMLButtonElement>(".primary")!.click());
    expect(JSON.parse(String(vi.mocked(api).mock.calls[0][1]?.body))).toEqual({ ids: [3, 1], job_title: "Cargo 3", benefits: {} });
  } finally {
    await act(async () => root.unmount());
    div.remove();
  }
});
