import { expect, it } from "vitest";
import { attendance } from "./attendance";
import { DemoEmployee, DemoMovement, DemoSettings } from "./mocks/demoTypes";

const link = { id: 1, daily_hours: "8", admission_date: "2026-06-29" } as DemoEmployee;
const settings = { holidays: [] } as unknown as DemoSettings;
const absence = { employee_id: 1, type: "falta", start_date: "2026-06-30", hour_impact: 4 } as DemoMovement;

it("recalcula a presença após criar, editar e excluir uma falta parcial", () => {
  const compute = (events: DemoMovement[]) => attendance([link], events, "2026-06", settings);
  expect(compute([absence])).toMatchObject({ planned: 16, missing: 4, days: 1, rate: 0.75 });
  expect(compute([{ ...absence, hour_impact: 8 }]).rate).toBe(0.5);
  expect(compute([]).rate).toBe(1);
  expect(attendance([link], [], "2026-05", settings).rate).toBeNull();
});

it("divide a falta entre competências e limita a perda à jornada", () => {
  const event = { ...absence, end_date: "2026-07-01", hour_impact: 16 };
  expect(attendance([link], [event, absence], "2026-06", settings).missing).toBe(8);
  expect(attendance([link], [event], "2026-07", settings).missing).toBe(8);
});

it("conta apenas dias de vínculo e separa afastamentos de faltas", () => {
  const links = [{ ...link, termination_date: "2026-06-29" }, { ...link, id: 2, daily_hours: "6", admission_date: "2026-06-30" }];
  const leave = { ...absence, type: "afastamento" as const, employee_id: 2 };
  expect(attendance(links, [leave, absence], "2026-06", settings)).toMatchObject({ planned: 8, leave: 6, medical: 0, missing: 0, rate: 1 });
  expect(attendance(links, [{ ...leave, type: "atestado" }], "2026-06", settings)).toMatchObject({ planned: 8, medical: 6, leave: 0, rate: 1 });
  expect(attendance(links, [], "2026-06", settings).planned).toBe(14);
});
