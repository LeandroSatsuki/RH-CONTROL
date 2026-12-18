const paths: Record<string, string> = {
  calendar: "M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 17h2",
  download: "M12 3v12l-5-5 M12 15l5-5 M4 16v4h16v-4",
  save: "M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8",
  check: "M4 12l5 5L20 6",
  edit: "M4 16L16 4l4 4L8 20H4z M13 7l4 4",
  trash: "M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  plus: "M12 4v16 M4 12h16",
  filter: "M3 4h18l-7 9v6l-4 2v-8z",
  folder: "M3 19V5h7l2 3h9v11z M3 11h18",
  print: "M6 9V3h12v6 M6 17H3V9h18v8h-3 M6 14h12v7H6z",
  cancel: "M6 6l12 12 M6 18L18 6",
  dashboard: "M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z",
  employees: "M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 21v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2 M16 5a4 4 0 0 1 0 7 M17 15q5 0 5 6",
  vacations: "M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 15l3 3 5-5",
  movements: "M3 7h17l-4-4 M21 17H4l4 4",
  launches: "M4 3h16v18H4z M8 8h8 M8 12h4 M8 16h3 M16 13v5 M13.5 15.5h5",
  "mei-contracts": "M14 21H4V3h10l5 5v3 M14 3v6h5 M8 12h4 M8 16h2 M14 18l6-6 2 2-6 6-3 1z",
  benefits: "M3 8h18v4H3z M5 12v9h14v-9 M12 8v13 M12 8C1 8 7-3 12 8c5-11 11 0 0 0",
  payroll: "M3 6v14h18V6H3l14-3v3 M21 11h-6v5h6 M17 13.5h.3",
  indicators: "M3 3v18h18 M8 16v-4 M13 16V6 M18 16V9",
  "report-maker": "M3 6h5m4 0h9 M8 4h4v4H8z M3 17h11m4 0h3 M14 15h4v4h-4z",
  reports: "M4 3h16v18H4z M4 9h16 M4 15h16 M10 9v12",
  closing: "M6 10h12a2 2 0 0 1 2 2v9H4v-9a2 2 0 0 1 2-2 M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  alerts: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 2 4 0 M12 2v1",
  audit: "M3 10a9 9 0 1 1 1 7 M3 5v5h5 M12 7v6l4 2",
  settings: "M10 2h4l1 3 3 1 3 2-1 4 1 4-3 2-3 1-1 3h-4l-1-3-3-1-3-2 1-4-1-4 3-2 3-1z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  theme: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 3v18 M15 7v10 M18 10v4",
  logout: "M11 4H4v16h7 M9 12h12l-4-4 M21 12l-4 4",
  update: "M12 16V3L7 8 M12 3l5 5 M4 16v4h16v-4",
  refresh: "M20 9a8.5 8.5 0 1 0 0 6 M20 4v5h-5",
  chat: "M3 4h18v13H9l-6 4z M8 9h8 M8 12h5"
};

export function InterfaceIcon({ name }: { name: string }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
