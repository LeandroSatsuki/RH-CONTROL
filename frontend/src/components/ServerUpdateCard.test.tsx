// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ServerUpdateCard } from "./ServerUpdateCard";

vi.mock("../api", () => ({ API_URL: "http://127.0.0.1:8000/api", isLocalDataMode: () => false }));

it("hides the button without verified eligibility and reports results on the local machine", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const panel = document.createElement("div");
  const root = createRoot(panel);
  const status = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ version: "1.3.2" }).mockResolvedValue({ version: "1.3.3" });
  const run = vi.fn().mockResolvedValue({ state: "updated", version: "1.3.3" });
  window.nexoServerUpdater = { status, run };
  try {
    await act(async () => root.render(<ServerUpdateCard key="remote" token="one" />));
    expect(panel.querySelector("button")).toBeNull();
    await act(async () => root.render(<ServerUpdateCard key="local" token="two" />));
    expect(panel.textContent).toContain("1.3.2");
    await act(async () => panel.querySelector("button")?.click());
    expect(run).toHaveBeenCalledWith("http://127.0.0.1:8000/api", "two");
    expect(panel.querySelector('[role="status"]')?.textContent).toContain("API confirmou a versão 1.3.3");
  } finally {
    await act(async () => root.unmount());
    delete window.nexoServerUpdater;
    vi.unstubAllGlobals();
  }
});
