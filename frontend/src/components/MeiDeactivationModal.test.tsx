// @vitest-environment jsdom
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MeiDeactivationModal } from "./MeiDeactivationModal";

let root: Root;
let element: HTMLDivElement;
const confirm = vi.fn();
const cancel = vi.fn();
async function mount(busy = false) {
  await act(async () => root.render(<MeiDeactivationModal name="Pessoa MEI"
    contracts={[{ id: 7, start_date: "2026-01-01", end_date: "2099-01-01" }]}
    busy={busy} error="" onCancel={cancel} onConfirm={confirm} />));
}
const button = (text: string) => [...element.querySelectorAll("button")].find(item => item.textContent === text)!;

describe("inativação de MEI com contrato", () => {
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    element = document.createElement("div"); document.body.append(element); root = createRoot(element);
  });
  afterEach(async () => { await act(async () => root.unmount()); element.remove(); vi.unstubAllGlobals(); });

  it("avisa sobre a vigência e permite desistir sem alterar dados", async () => {
    await mount();
    expect(element.querySelector('[role="dialog"]')?.textContent).toContain("Contrato #7");
    expect(button("Inativar e rescindir").disabled).toBe(true);
    await act(async () => button("Voltar").click());
    expect(cancel).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("permite manter o contrato sem exigir documento", async () => {
    await mount();
    await act(async () => button("Inativar e manter contrato").click());
    expect(confirm).toHaveBeenCalledWith({ mei_contract_action: "keep", mei_contract_ids: [7] });
  });

  it("envia rescisão e anexo somente após confirmação explícita", async () => {
    vi.stubGlobal("FileReader", class {
      result = "data:application/pdf;base64,AA==";
      onload: (() => void) | null = null;
      readAsDataURL() { this.onload?.(); }
    });
    await mount();
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { value: [new File(["distrato"], "distrato.pdf", { type: "application/pdf" })] });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(button("Inativar e rescindir").disabled).toBe(false);
    await act(async () => button("Inativar e rescindir").click());
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ mei_contract_action: "terminate", mei_contract_ids: [7],
      mei_terminated_on: element.querySelector<HTMLInputElement>('input[type="date"]')!.value,
      mei_attachment_name: "distrato.pdf", mei_attachment_data_url: "data:application/pdf;base64,AA==" }));
  });

  it("impede confirmação repetida e saída enquanto está salvando", async () => {
    await mount(true);
    expect([...element.querySelectorAll("button")].every(item => item.disabled)).toBe(true);
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(cancel).not.toHaveBeenCalled();
  });
});
