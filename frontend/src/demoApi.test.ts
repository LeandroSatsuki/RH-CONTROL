// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { demoApi } from "./demoApi";
import { readFirstExcelSheet } from "./excel";
import { Company } from "./types";
import { DemoEmployee, IndicatorSummary, PayrollRow } from "./mocks/demoTypes";
import { EmploymentType, ResultCenter } from "./types";

const adminToken = "local-admin";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("nexo-local-mode", "true");
});

describe("modo local multiempresa", () => {
  it("avisa ao inativar MEI e rescinde sem apagar o custo do mês", async () => {
    const types = await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken);
    const centers = await demoApi<ResultCenter[]>("/result-centers?company_id=1", {}, adminToken);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const month = today.slice(0, 7);
    const person = await demoApi<DemoEmployee>("/employees?company_id=1", { method: "POST", body: JSON.stringify({
      full_name: "MEI DISTRATO", cpf: "52998224725", employee_code: "ADM-DISTRATO", admission_date: `${month}-01`,
      job_title: "PROMOTOR", employment_type_id: types.find(item => item.name === "MEI")!.id,
      result_center_id: centers[0].id, salary_base: 1000, benefits: [], pix_key_type: "CPF", pix_key: "52998224725"
    }) }, adminToken);
    const contract = await demoApi<any>("/demo/mei-contracts?company_id=1", { method: "POST", body: JSON.stringify({ employee_id: person.id, start_date: `${month}-01` }) }, adminToken);
    await demoApi(`/demo/mei-contracts/${contract.id}/sign?company_id=1`, { method: "PATCH", body: JSON.stringify({ attachment_name: "assinado.pdf", attachment_data_url: "data:application/pdf;base64,AA==" }) }, adminToken);
    const path = `/employees/${person.id}?company_id=1`;
    const check = await demoApi<any>(`/employees/${person.id}/deactivation-check?company_id=1`, {}, adminToken);
    expect(check.contracts.map((item: any) => item.id)).toEqual([contract.id]);
    await expect(demoApi(path, { method: "PATCH", body: JSON.stringify({ status: "INACTIVE" }) }, adminToken)).rejects.toThrow("contrato vigente");
    const batch = await demoApi<any>("/demo/launches?company_id=1", { method: "POST", body: JSON.stringify({ kind: "MEI", competency: month }) }, adminToken);
    await demoApi(`/demo/launches/${batch.id}?company_id=1`, { method: "PATCH", body: JSON.stringify({ items: [{ employment_id: person.id, amount: 1000 }] }) }, adminToken);
    await demoApi(`/demo/launches/${batch.id}/confirm?company_id=1`, { method: "POST" }, adminToken);
    const payrollPath = `/demo/payroll?company_id=1&competency=${month}`;
    const before = await demoApi<PayrollRow[]>(payrollPath, {}, adminToken);
    const result = await demoApi<DemoEmployee>(path, { method: "PATCH", body: JSON.stringify({ status: "INACTIVE",
      mei_contract_action: "terminate", mei_contract_ids: [contract.id], mei_terminated_on: today,
      mei_attachment_name: "distrato.pdf", mei_attachment_data_url: "data:application/pdf;base64,AA==" }) }, adminToken);
    expect(result.status).toBe("INACTIVE");
    expect(await demoApi(payrollPath, {}, adminToken)).toEqual(before);
    const contracts = await demoApi<any[]>("/demo/mei-contracts?company_id=1", {}, adminToken);
    expect(contracts.find(item => item.id === contract.id)).toMatchObject({ status: "Distratado", terminated_on: today, attachment_name: "assinado.pdf" });
  }, 15000);

  it.each([
    ["FREELANCER", "freelancer_extra"], ["BONUS", "bonus"],
    ["COST_AID", "cost_aid"], ["LODGING", "lodging"], ["BASIC_BASKET", "basic_basket"]
  ])("corrige %s confirmado e respeita Fechamento", async (kind, field) => {
    const types = await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken);
    const centers = await demoApi<ResultCenter[]>("/result-centers?company_id=1", {}, adminToken);
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", { method: "POST", body: JSON.stringify({
      full_name: "CLT TESTE", cpf: "52998224725", employee_code: "ADM-TESTE", admission_date: "2026-08-01",
      job_title: "PROMOTOR", employment_type_id: types.find(item => item.name === "CLT")!.id,
      result_center_id: centers[0].id, salary_base: 3000, benefits: kind === "BASIC_BASKET" ? ["Cesta básica"] : [], pix_key_type: "CPF", pix_key: "52998224725"
    }) }, adminToken);
    const batch = await demoApi<any>("/demo/launches?company_id=1", { method: "POST", body: JSON.stringify({ kind, competency: "2026-08" }) }, adminToken);
    const path = `/demo/launches/${batch.id}?company_id=1`;
    const save = (amount: number) => demoApi<any>(path, { method: "PATCH", body: JSON.stringify({ items: [{ employment_id: employee.id, amount }] }) }, adminToken);
    await save(100);
    await demoApi(`/demo/launches/${batch.id}/confirm?company_id=1`, { method: "POST" }, adminToken);
    for (const amount of [150, 0, 80]) {
      expect((await save(amount)).status).toBe("CONFIRMED");
      const rows = await demoApi<any[]>("/demo/payroll?company_id=1&competency=2026-08", {}, adminToken);
      expect(rows.find(item => item.employee_id === employee.id)[field]).toBe(amount);
    }
    await demoApi("/demo/closing?company_id=1", { method: "POST", body: JSON.stringify({ competency: "2026-08", status: "CLOSED" }) }, adminToken);
    expect((await demoApi<any>(path, {}, adminToken)).competency_closed).toBe(true);
    await expect(save(90)).rejects.toThrow("Competência fechada");
  }, 15000);

  it("soma freelancer extra ao CLT sem encargos, sem duplicar ao editar a folha", async () => {
    const types = await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken);
    const centers = await demoApi<ResultCenter[]>("/result-centers?company_id=1", {}, adminToken);
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", { method: "POST", body: JSON.stringify({
      full_name: "CLT COM EXTRA", cpf: "52998224725", employee_code: "ADM-EXTRA", admission_date: "2026-08-01",
      job_title: "PROMOTOR", employment_type_id: types.find(item => item.name === "CLT")!.id,
      result_center_id: centers.find(item => item.code === "ADM")!.id, salary_base: 3000, pix_key_type: "CPF", pix_key: "52998224725"
    }) }, adminToken);
    const rows = () => demoApi<PayrollRow[]>("/demo/payroll?company_id=1&competency=2026-08", {}, adminToken);
    const before = (await rows()).find(item => item.employee_id === employee.id)!;
    const batch = await demoApi<any>("/demo/launches?company_id=1", { method: "POST", body: JSON.stringify({ kind: "FREELANCER", competency: "2026-08" }) }, adminToken);
    expect(batch.employees.some((item: any) => item.employment_id === employee.id)).toBe(true);
    await demoApi(`/demo/launches/${batch.id}?company_id=1`, { method: "PATCH", body: JSON.stringify({ items: [{ employment_id: employee.id, amount: 500.55, note: "Extra" }] }) }, adminToken);
    await demoApi(`/demo/launches/${batch.id}/confirm?company_id=1`, { method: "POST" }, adminToken);
    const after = (await rows()).find(item => item.employee_id === employee.id)!;
    expect(after.salary).toBe(before.salary + 500.55);
    expect(after.freelancer_extra).toBe(500.55);
    expect(after.charges).toBe(before.charges);
    expect(after.total_provisions).toBe(before.total_provisions);
    expect(after.grand_total).toBeCloseTo(before.grand_total + 500.55, 2);
    for (const amount of [800, 0, 500.55]) {
      await demoApi(`/demo/launches/${batch.id}?company_id=1`, { method: "PATCH", body: JSON.stringify({ items: [{ employment_id: employee.id, amount }] }) }, adminToken);
      const corrected = (await rows()).find(item => item.employee_id === employee.id)!;
      expect(corrected.salary).toBe(before.salary + amount);
      expect(corrected.charges).toBe(before.charges);
      expect(corrected.total_provisions).toBe(before.total_provisions);
    }
    await demoApi(`/demo/payroll/${employee.id}?company_id=1&competency=2026-08`, { method: "PATCH", body: JSON.stringify({ salary: after.salary, freelancer_extra: 500.55 }) }, adminToken);
    expect((await rows()).find(item => item.employee_id === employee.id)).toEqual(after);
    await expect(demoApi(`/demo/payroll/${employee.id}?company_id=1&competency=2026-08`, { method: "PATCH", body: JSON.stringify({ salary: before.salary, freelancer_extra: 0 }) }, adminToken)).rejects.toThrow("outra operação");
  });

  it("responde a todos os contratos usados pelas telas principais", async () => {
    const endpoints = [
      "/companies",
      "/dashboard?company_id=1&competency=2026-07",
      "/employees?company_id=1",
      "/result-centers?company_id=1",
      "/employment-types?company_id=1",
      "/demo/movements?company_id=1&competency=2026-07",
      "/demo/mei-contracts?company_id=1",
      "/demo/benefits/catalog?company_id=1",
      "/demo/benefit-distributions?company_id=1&competency=2026-07",
      "/demo/launches?company_id=1&competency=2026-07",
      "/demo/payroll?company_id=1&competency=2026-07",
      "/demo/indicators?company_id=1&competency=2026-07",
      "/demo/indicators/sheets?company_id=1&competency=2026-07",
      "/demo/report-preview?company_id=1&competency=2026-07",
      "/demo/cost-allocations?company_id=1&competency=2026-07",
      "/demo/alerts?company_id=1",
      "/demo/audit-logs?company_id=1",
      "/demo/settings?company_id=1",
      "/demo/report-templates?company_id=1",
      "/demo/indicator-revenue?company_id=1",
      "/users?company_id=1",
      "/backups?company_id=1",
      "/demo/closing?company_id=1&competency=2026-07"
    ];
    for (const endpoint of endpoints) {
      await expect(demoApi(endpoint, {}, adminToken), endpoint).resolves.toBeDefined();
    }
  }, 10_000);

  it("isola colaboradores pela empresa e consolida somente em Todas", async () => {
    const company = await demoApi<Company>("/companies", {
      method: "POST",
      body: JSON.stringify({
        code: "TELE",
        cnpj: "10173440000285",
        name: "TELEMASSAS COMERCIO LTDA",
        kind: "FILIAL",
        group_name: "TELEMASSAS",
        active: true
      })
    }, adminToken);

    const centers = await demoApi<ResultCenter[]>(`/result-centers?company_id=${company.id}`, {}, adminToken);
    const types = await demoApi<EmploymentType[]>(`/employment-types?company_id=${company.id}`, {}, adminToken);
    const center = centers.find(item => item.code === "ADM")!;
    const type = types.find(item => item.name === "CLT")!;

    const employee = await demoApi<DemoEmployee>(`/employees?company_id=${company.id}`, {
      method: "POST",
      body: JSON.stringify({
        full_name: "PESSOA TESTE MULTIEMPRESA",
        cpf: "52998224725",
        employee_code: "ADM-001",
        admission_date: "2026-01-10",
        job_title: "ANALISTA",
        employment_type_id: type.id,
        result_center_id: center.id,
        salary_base: 3500,
        bank_name: "BANCO DO BRASIL",
        bank_agency: "0001",
        bank_account: "12345",
        bank_account_digit: "0",
        pix_key_type: "CPF",
        pix_key: "52998224725",
        benefits: ["Vale transporte"]
      })
    }, adminToken);

    expect(employee.company_id).toBe(company.id);
    expect(await demoApi<DemoEmployee[]>("/employees?company_id=1", {}, adminToken)).toHaveLength(0);
    expect(await demoApi<DemoEmployee[]>(`/employees?company_id=${company.id}`, {}, adminToken)).toHaveLength(1);
    expect(await demoApi<DemoEmployee[]>("/employees?company_id=0", {}, adminToken)).toHaveLength(1);

    const companyOneCenter = (await demoApi<ResultCenter[]>("/result-centers?company_id=1", {}, adminToken)).find(item => item.code === "ADM")!;
    const companyOneType = (await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken)).find(item => item.name === "CLT")!;
    const transferred = await demoApi<DemoEmployee>(`/employees/${employee.id}?company_id=${company.id}`, {
      method: "PATCH",
      body: JSON.stringify({ company_id: 1, result_center_id: companyOneCenter.id, employment_type_id: companyOneType.id })
    }, adminToken);
    expect(transferred.company_id).toBe(1);
    expect(transferred.employee_code).toMatch(/^ADM-\d{3}$/);
    expect(await demoApi<DemoEmployee[]>(`/employees?company_id=${company.id}`, {}, adminToken)).toHaveLength(0);
    expect(await demoApi<DemoEmployee[]>("/employees?company_id=1", {}, adminToken)).toHaveLength(1);

    const companyOneComCenter = (await demoApi<ResultCenter[]>("/result-centers?company_id=1", {}, adminToken)).find(item => item.code === "COM")!;
    const changedCenter = await demoApi<DemoEmployee>(`/employees/${employee.id}?company_id=1`, {
      method: "PATCH",
      body: JSON.stringify({ result_center_id: companyOneComCenter.id })
    }, adminToken);
    expect(changedCenter.employee_code).toMatch(/^COM-\d{3}$/);

    const inactive = await demoApi<DemoEmployee>(`/employees/${employee.id}?company_id=1`, {
      method: "PATCH",
      body: JSON.stringify({ status: "INACTIVE" })
    }, adminToken);
    expect(inactive.status).toBe("INACTIVE");
    await expect(demoApi(`/employees?company_id=${company.id}`, {
      method: "POST",
      body: JSON.stringify({
        full_name: "PESSOA DUPLICADA",
        cpf: "52998224725",
        employee_code: "ADM-999",
        admission_date: "2026-01-10",
        job_title: "ANALISTA",
        employment_type_id: type.id,
        result_center_id: center.id,
        salary_base: 3500,
        bank_name: "BANCO DO BRASIL",
        bank_agency: "0001",
        bank_account: "12345",
        bank_account_digit: "0",
        pix_key_type: "CPF",
        pix_key: "52998224725"
      })
    }, adminToken)).rejects.toThrow("Alterar vínculo/modalidade");
  });

  it("mantém uma pessoa única ao transicionar de Freelancer para CLT", async () => {
    const types = await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken);
    const freelancer = types.find(item => item.name === "Freelancer")!;
    const clt = types.find(item => item.name === "CLT")!;
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "PROMOTOR EM TRANSIÇÃO",
        cpf: "52998224725",
        employee_code: "COM-001",
        admission_date: "2026-08-01",
        job_title: "PROMOTOR",
        employment_type_id: freelancer.id,
        result_center_id: 3,
        salary_base: 2000,
        pix_key_type: "CPF",
        pix_key: "52998224725"
      })
    }, adminToken);
    await expect(demoApi(`/employees/${employee.id}?company_id=1`, {
      method: "PATCH",
      body: JSON.stringify({ employment_type_id: clt.id })
    }, adminToken)).rejects.toThrow("Alterar vínculo/modalidade");
    const transitioned = await demoApi<DemoEmployee>(`/employees/${employee.id}/transition?company_id=1`, {
      method: "POST",
      body: JSON.stringify({
        effective_date: "2026-08-16",
        employment_type_id: clt.id,
        result_center_id: 3,
        job_title: "PROMOTOR",
        salary_base: 6200,
        benefits: ["Cesta básica"]
      })
    }, adminToken);
    expect(transitioned.employee.id).toBe(employee.employee.id);
    expect(transitioned.id).not.toBe(employee.id);
    const directory = await demoApi<DemoEmployee[]>("/employees?company_id=1", {}, adminToken);
    expect(directory.filter(item => item.employee.id === employee.employee.id)).toEqual([expect.objectContaining({ id: transitioned.id })]);
    const history = await demoApi<DemoEmployee[]>(`/employees/${transitioned.id}/history?company_id=1`, {}, adminToken);
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ id: employee.id, termination_date: "2026-08-15", status: "INACTIVE" });
    const historicalDirectory = await demoApi<DemoEmployee[]>("/employees?company_id=1&reference_date=2026-08-10", {}, adminToken);
    expect(historicalDirectory.find(item => item.employee.id === employee.employee.id)?.id).toBe(employee.id);
    const historicalMovement = await demoApi<any>("/demo/movements?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        competency: "2026-08",
        employee_id: transitioned.id,
        type: "falta",
        start_date: "2026-08-10",
        days: 1,
        hour_impact: 8.8
      })
    }, adminToken);
    expect(historicalMovement.employee_id).toBe(employee.id);
    const movements = await demoApi<any[]>(`/demo/movements?company_id=1&employment_id=${transitioned.id}`, {}, adminToken);
    expect(movements.filter(item => item.type === "admissão")).toHaveLength(1);
    expect(movements.some(item => item.id === historicalMovement.id)).toBe(true);
    expect(movements.every(item => [employee.id, transitioned.id].includes(item.employee_id))).toBe(true);
    const payroll = await demoApi<any[]>("/demo/payroll?company_id=1&competency=2026-08", {}, adminToken);
    const personRows = payroll.filter(item => item.person_id === employee.employee.id);
    expect(personRows).toHaveLength(2);
    expect(personRows.find(item => item.employment_type.name === "CLT")?.salary).toBeCloseTo(3200, 2);
  });

  it("mantém Centros de Resultado, modalidades e cargos globais", async () => {
    const company = await demoApi<Company>("/companies", {
      method: "POST",
      body: JSON.stringify({
        code: "GLOBAL",
        cnpj: "11222333000181",
        name: "EMPRESA CATÁLOGO GLOBAL",
        kind: "OUTRA",
        group_name: "GRUPO GLOBAL",
        active: true
      })
    }, adminToken);
    const created = await demoApi<ResultCenter>("/result-centers?company_id=1", {
      method: "POST",
      body: JSON.stringify({ code: "LOG", name: "LOGÍSTICA", color: "#123456" })
    }, adminToken);
    expect(created.company_id).toBe(1);
    const companyCenter = (await demoApi<ResultCenter[]>(`/result-centers?company_id=${company.id}`, {}, adminToken))
      .find(item => item.code === "LOG")!;
    expect(companyCenter.name).toBe("LOGÍSTICA");
    const edited = await demoApi<ResultCenter>(`/result-centers/${companyCenter.id}?company_id=${company.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "LOGÍSTICA INTERNA", active: false })
    }, adminToken);
    expect(edited.name).toBe("LOGÍSTICA INTERNA");
    expect(edited.active).toBe(false);
    const primaryCenter = (await demoApi<ResultCenter[]>("/result-centers?company_id=1", {}, adminToken))
      .find(item => item.code === "LOG")!;
    expect(primaryCenter.name).toBe("LOGÍSTICA INTERNA");
    expect(primaryCenter.active).toBe(false);

    const type = await demoApi<EmploymentType>(`/employment-types?company_id=${company.id}`, {
      method: "POST",
      body: JSON.stringify({ name: "ESTAGIÁRIO", has_charges: false, active: true })
    }, adminToken);
    expect((await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken))
      .some(item => item.name === type.name)).toBe(true);

    await demoApi(`/demo/settings?company_id=${company.id}`, {
      method: "POST",
      body: JSON.stringify({ job_titles: ["ANALISTA", "SUPERVISOR GLOBAL"] })
    }, adminToken);
    const primarySettings = await demoApi<{ job_titles: string[] }>("/demo/settings?company_id=1", {}, adminToken);
    expect(primarySettings.job_titles).toEqual(["ANALISTA", "SUPERVISOR GLOBAL"]);
    await expect(demoApi(`/result-centers/${created.id}?company_id=999`, {
      method: "PATCH",
      body: JSON.stringify({ active: true })
    }, adminToken)).rejects.toThrow("Empresa não encontrada");
  });

  it("usa apenas competências fechadas nos indicadores e bloqueia benefícios fechados", async () => {
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "COLABORADOR INDICADORES",
        cpf: "52998224725",
        employee_code: "ADM-001",
        admission_date: "2026-01-10",
        job_title: "ANALISTA",
        employment_type_id: 1,
        result_center_id: 1,
        salary_base: 3500,
        bank_name: "BANCO DO BRASIL",
        bank_agency: "0001",
        bank_account: "12345",
        bank_account_digit: "0",
        pix_key_type: "CPF",
        pix_key: "52998224725",
        benefits: ["Vale transporte"]
      })
    }, adminToken);

    const openIndicators = await demoApi<IndicatorSummary>("/demo/indicators?company_id=1&competency=2026-07", {}, adminToken);
    expect(openIndicators.final_headcount).toBe(0);

    await demoApi("/demo/benefit-distributions?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        competency: "2026-07",
        benefit_code: "VT",
        employee_ids: [employee.id],
        days_worked: 22,
        value_per_day: 10,
        description: "VALE TRANSPORTE JULHO"
      })
    }, adminToken);
    await demoApi("/demo/closing?company_id=1", {
      method: "POST",
      body: JSON.stringify({ competency: "2026-07", status: "CLOSED" })
    }, adminToken);

    const closedIndicators = await demoApi<IndicatorSummary>("/demo/indicators?company_id=1&competency=2026-07", {}, adminToken);
    expect(closedIndicators.final_headcount).toBe(1);
    await expect(demoApi("/demo/benefit-distributions?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        competency: "2026-07",
        benefit_code: "VT",
        employee_ids: [employee.id],
        days_worked: 1,
        value_per_day: 10,
        description: "LANÇAMENTO APÓS FECHAMENTO"
      })
    }, adminToken)).rejects.toThrow("Competência fechada");
  });

  it("mantém benefícios fora da base de encargos e dentro do total geral", async () => {
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "COLABORADOR CÁLCULO",
        cpf: "52998224725",
        employee_code: "ADM-001",
        admission_date: "2026-07-01",
        job_title: "ANALISTA",
        employment_type_id: 1,
        result_center_id: 1,
        salary_base: 4213.45,
        cost_aid: 0,
        bank_name: "BANCO DO BRASIL",
        bank_agency: "0001",
        bank_account: "12345",
        bank_account_digit: "0",
        pix_key_type: "CPF",
        pix_key: "52998224725",
        benefits: ["Vale transporte"]
      })
    }, adminToken);
    const before = (await demoApi<any[]>("/demo/payroll?company_id=1&competency=2026-07", {}, adminToken))[0];
    await demoApi("/demo/benefit-distributions?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        competency: "2026-07",
        benefit_code: "VT",
        employee_ids: [employee.id],
        days_worked: 20,
        value_per_day: 16,
        description: "VALE TRANSPORTE JULHO"
      })
    }, adminToken);
    const after = (await demoApi<any[]>("/demo/payroll?company_id=1&competency=2026-07", {}, adminToken))[0];
    expect(after.transport).toBe(320);
    expect(after.cost_aid).toBe(0);
    expect(after.inss).toBe(before.inss);
    expect(after.grand_total - before.grand_total).toBeCloseTo(320, 2);
    expect(Number.isFinite(after.grand_total)).toBe(true);
  });

  it("persiste ajustes de custo por competência", async () => {
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "COLABORADOR AJUSTE CUSTO",
        cpf: "52998224725",
        employee_code: "ADM-001",
        admission_date: "2026-08-01",
        job_title: "ANALISTA",
        employment_type_id: 1,
        result_center_id: 1,
        salary_base: 3000,
        bank_name: "BANCO DO BRASIL",
        bank_agency: "0001",
        bank_account: "12345",
        bank_account_digit: "0",
        pix_key_type: "CPF",
        pix_key: "52998224725",
        benefits: []
      })
    }, adminToken);
    await demoApi(`/demo/payroll/${employee.id}?company_id=1&competency=2026-08`, {
      method: "PATCH",
      body: JSON.stringify({ salary: 3000, cost_aid: 175 })
    }, adminToken);
    const rows = await demoApi<any[]>("/demo/payroll?company_id=1&competency=2026-08", {}, adminToken);
    expect(rows.find(row => row.employee_id === employee.id)?.cost_aid).toBe(175);
    const dashboard = await demoApi<any>("/dashboard?company_id=1&competency=2026-08", {}, adminToken);
    const report = await demoApi<any>("/demo/report-preview?company_id=1&competency=2026-08", {}, adminToken);
    const total = rows.reduce((sum, row) => sum + row.total_cost, 0);
    expect(dashboard.cards.reduce((sum: number, card: any) => sum + card.total_cost, 0)).toBeCloseTo(total, 2);
    expect(report.cards.reduce((sum: number, card: any) => sum + card.total_cost, 0)).toBeCloseTo(total, 2);
  });

  it("retoma e confirma lançamentos integrados ao custo folha", async () => {
    const types = await demoApi<EmploymentType[]>("/employment-types?company_id=1", {}, adminToken);
    const mei = types.find(item => item.name === "MEI")!;
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "PROMOTOR MEI LANÇAMENTO",
        cpf: "52998224725",
        employee_code: "MEI-001",
        admission_date: "2026-08-01",
        job_title: "PROMOTOR",
        employment_type_id: mei.id,
        result_center_id: 1,
        salary_base: 1,
        supervisor_name: "SUPERVISORA A",
        pix_key_type: "CPF",
        pix_key: "52998224725",
        benefits: ["Cesta básica"]
      })
    }, adminToken);
    const batch = await demoApi<any>("/demo/launches?company_id=1", {
      method: "POST",
      body: JSON.stringify({ competency: "2026-08", kind: "MEI" })
    }, adminToken);
    expect(batch.eligible_count).toBe(0);
    const contract = await demoApi<any>("/demo/mei-contracts?company_id=1", {
      method: "POST",
      body: JSON.stringify({ employee_id: employee.id, start_date: "2026-08-01", end_date: "2027-07-31" })
    }, adminToken);
    await demoApi(`/demo/mei-contracts/${contract.id}/sign?company_id=1`, {
      method: "PATCH",
      body: JSON.stringify({ attachment_name: "contrato-assinado.pdf", attachment_data_url: "data:application/pdf;base64,JVBERi0xLjQ=" })
    }, adminToken);
    const eligibleBatch = (await demoApi<any[]>("/demo/launches?company_id=1&competency=2026-08", {}, adminToken))[0];
    expect(eligibleBatch.eligible_count).toBe(1);
    await demoApi(`/demo/launches/${batch.id}?company_id=1`, {
      method: "PATCH",
      body: JSON.stringify({ filters: {}, items: [{ employment_id: employee.id, amount: 1800, note: "NF agosto" }] })
    }, adminToken);
    const resumed = await demoApi<any[]>("/demo/launches?company_id=1&competency=2026-08", {}, adminToken);
    expect(resumed[0].employees[0].note).toBe("NF agosto");
    await demoApi(`/demo/launches/${batch.id}/confirm?company_id=1`, { method: "POST" }, adminToken);
    const payroll = await demoApi<any[]>("/demo/payroll?company_id=1&competency=2026-08", {}, adminToken);
    expect(payroll[0].salary).toBe(1800);
    expect(payroll[0].pro_labore).toBe(0);
    expect(payroll[0].charges).toBe(0);
    expect(payroll[0].total_provisions).toBe(0);
    await expect(demoApi(`/demo/launches/${batch.id}/confirm?company_id=1`, { method: "POST" }, adminToken)).rejects.toThrow("já foi confirmado");
  });

  it("exclui somente colaboradores e empresas sem registros vinculados", async () => {
    const employee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "CADASTRO TEMPORÁRIO",
        cpf: "52998224725",
        employee_code: "ADM-001",
        admission_date: "2026-08-01",
        job_title: "ANALISTA",
        employment_type_id: 1,
        result_center_id: 1,
        salary_base: 3000,
        pix_key_type: "CPF",
        pix_key: "52998224725"
      })
    }, adminToken);
    await expect(demoApi(`/employees/${employee.id}?company_id=1`, {
      method: "DELETE",
      body: JSON.stringify({ password: "senha-errada" })
    }, adminToken)).rejects.toThrow("Senha de confirmação inválida");
    await expect(demoApi(`/employees/${employee.id}?company_id=1`, {
      method: "DELETE",
      body: JSON.stringify({ password: "admin" })
    }, adminToken)).resolves.toEqual({ deleted: true });

    const protectedEmployee = await demoApi<DemoEmployee>("/employees?company_id=1", {
      method: "POST",
      body: JSON.stringify({
        full_name: "CADASTRO COM MOVIMENTO",
        cpf: "11144477735",
        employee_code: "ADM-002",
        admission_date: "2026-08-01",
        job_title: "ANALISTA",
        employment_type_id: 1,
        result_center_id: 1,
        salary_base: 3000,
        pix_key_type: "CPF",
        pix_key: "11144477735"
      })
    }, adminToken);
    await demoApi("/demo/movements?company_id=1", {
      method: "POST",
      body: JSON.stringify({ employee_id: protectedEmployee.id, type: "falta", start_date: "2026-08-05" })
    }, adminToken);
    await expect(demoApi(`/employees/${protectedEmployee.id}?company_id=1`, {
      method: "DELETE",
      body: JSON.stringify({ password: "admin" })
    }, adminToken)).rejects.toThrow("movimentações");

    const company = await demoApi<Company>("/companies", {
      method: "POST",
      body: JSON.stringify({ code: "TEMP", name: "EMPRESA TEMPORÁRIA", active: true })
    }, adminToken);
    await expect(demoApi(`/companies/${company.id}`, {
      method: "DELETE",
      body: JSON.stringify({ password: "admin" })
    }, adminToken)).resolves.toEqual({ deleted: true });
    await expect(demoApi("/companies/1", {
      method: "DELETE",
      body: JSON.stringify({ password: "admin" })
    }, adminToken)).rejects.toThrow("empresa principal");
  });

  it("lê planilhas XLSX de importação sem perder documento e valores", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Colaboradores");
    sheet.addRow(["NOME", "CPF/CNPJ", "SALÁRIO", "CR"]);
    sheet.addRow(["MARIA TESTE", "52998224725", 3500.5, "ADM"]);
    const buffer = await workbook.xlsx.writeBuffer();
    const rows = await readFirstExcelSheet(new Uint8Array(buffer).buffer);
    expect(rows).toEqual([{ NOME: "MARIA TESTE", "CPF/CNPJ": "52998224725", "SALÁRIO": 3500.5, CR: "ADM" }]);
  });
});
