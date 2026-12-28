import { businessDates, monthDates } from "./competencyCalculations";
import { DemoEmployee, DemoMovement, DemoSettings } from "./mocks/demoTypes";

export function attendance(links: DemoEmployee[], movements: DemoMovement[], month: string, settings: DemoSettings) {
  const { start, end } = monthDates(month);
  let planned = 0, missing = 0, medical = 0, leave = 0, days = 0;
  for (const link of links) {
    const events = movements.filter(row => row.employee_id === link.id && String(row.status).toLowerCase() !== "cancelada");
    const last = [end, link.termination_date || end, ...events.filter(row => row.type === "desligamento").map(row => row.start_date)].sort()[0];
    const first = link.admission_date > start ? link.admission_date : start;
    const hours = Number(link.daily_hours);
    if (!(hours > 0) || last < first) continue;
    const scheduled = businessDates(first, last, settings);
    const covers = (row: DemoMovement, day: string) => row.start_date <= day && day <= (row.end_date || row.start_date);
    const losses = new Map<string, number>();
    for (const row of events.filter(row => row.type === "falta")) {
      const dates = businessDates(row.start_date, row.end_date || row.start_date, settings);
      if (!dates.length) continue;
      const share = Number(row.hour_impact) / dates.length;
      for (const day of scheduled.filter(day => covers(row, day))) {
        losses.set(day, Math.min(hours, (losses.get(day) ?? 0) + Math.max(0, share)));
      }
    }
    for (const day of scheduled) {
      if (events.some(row => row.type === "férias" && covers(row, day))) continue;
      if (events.some(row => row.type === "afastamento" && covers(row, day))) {
        leave += hours;
        continue;
      }
      if (events.some(row => row.type === "atestado" && covers(row, day))) {
        medical += hours;
        continue;
      }
      planned += hours;
      const lost = losses.get(day) ?? 0;
      if (lost > 0) days++;
      missing += lost;
    }
  }
  return { planned, missing, days, medical, leave, rate: planned ? (planned - missing) / planned : null };
}
