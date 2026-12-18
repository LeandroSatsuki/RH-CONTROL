import { InterfaceIcon } from "../components/InterfaceIcon";
import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import { api } from "../api";
import { downloadExcel } from "../excel";
import { useDemoScope } from "../context/DemoScope";
import { Empty, ErrorMessage, SuccessMessage } from "../components/Feedback";
import { demoBenefitDefinitions } from "../mocks/demoData";
import { CompetencyPicker, monthLabel } from "../components/CompetencyPicker";
import { currentCompetency } from "../competencies";
import { DemoBenefitDefinition, DemoBenefitDistribution, DemoClosing, DemoEmployee } from "../mocks/demoTypes";
import { EmploymentType, ResultCenter, User } from "../types";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

interface BenefitFilter {
  competency: string;
  benefitCode: string;
  source: "Lote" | "Individual";
  center: string;
  state: string;
  supervisor: string;
  type: string;
  query: string;
}

interface SelectedOverride {
  daysWorked: number;
  valuePerDay: number;
  dailyExtra: number;
  totalExtra: number;
  monthlyValue: number;
  dependentsCount: number;
  dependentValue: number;
  manual: boolean;
}

interface ExportRow {
  employeeName: string;
  employeeCode: string;
  centerCode: string;
  source: string;
  daysWorked: number;
  valuePerDay: number;
  dailyExtra: number;
  totalExtra: number;
  monthlyValue: number;
  dependentsCount: number;
  dependentValue: number;
  amount: number;
}

interface ExportBatch {
  benefitName: string;
  competency: string;
  source: string;
  rows: ExportRow[];
}

export function dailyTotal({ daysWorked, valuePerDay, dailyExtra, totalExtra }: Pick<SelectedOverride, "daysWorked" | "valuePerDay" | "dailyExtra" | "totalExtra">) {
  return Math.round(daysWorked * (Math.round(valuePerDay * 100) + Math.round(dailyExtra * 100)) + Math.round(totalExtra * 100)) / 100;
}

function normalizeText(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function defaultFilter(): BenefitFilter {
  return {
    competency: currentCompetency(),
    benefitCode: "VT",
    source: "Lote",
    center: "",
    state: "",
    supervisor: "",
    type: "",
    query: ""
  };
}

function defaultBatchValues(benefit: DemoBenefitDefinition | undefined) {
  if (benefit?.mode === "DAILY") {
    return {
      daysWorked: 22,
      valuePerDay: 0,
      monthlyValue: 0,
      dependentsCount: 0,
      dependentValue: 0
    };
  }

  return {
    daysWorked: 0,
    valuePerDay: 0,
    monthlyValue: benefit?.code === "PS" ? 490 : 75,
    dependentsCount: benefit?.code === "PS" ? 1 : 0,
    dependentValue: benefit?.code === "PS" ? 110 : 0
  };
}

type BenefitProps = { initialCode?: string; initialMonth?: string; token: string; user: User };

export function BenefitsPage(props: BenefitProps) {
  const { selectedCompany } = useDemoScope();
  return <BenefitWorkbench key={selectedCompany.id} {...props} />;
}

function BenefitWorkbench({ token, user, initialCode, initialMonth }: BenefitProps) {
  const { selectedCompany } = useDemoScope();
  const [benefits, setBenefits] = useState<DemoBenefitDefinition[]>([]);
  const [distributions, setDistributions] = useState<DemoBenefitDistribution[]>([]);
  const [employees, setEmployees] = useState<DemoEmployee[]>([]);
  const [centers, setCenters] = useState<ResultCenter[]>([]);
  const [types, setTypes] = useState<EmploymentType[]>([]);
  const [draft, setDraft] = useState<BenefitFilter>(() => ({ ...defaultFilter(), benefitCode: initialCode ?? "VT", competency: initialMonth ?? currentCompetency() }));
  const [appliedFilter, setAppliedFilter] = useState<BenefitFilter | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedOverrides, setSelectedOverrides] = useState<Record<number, SelectedOverride>>({});
  const [daysWorked, setDaysWorked] = useState(22);
  const [valuePerDay, setValuePerDay] = useState(0);
  const [monthlyValue, setMonthlyValue] = useState(0);
  const [dependentsCount, setDependentsCount] = useState(0);
  const [dependentValue, setDependentValue] = useState(0);
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [overrideCandidate, setOverrideCandidate] = useState<DemoEmployee | null>(null);
  const [description, setDescription] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastExportBatch, setLastExportBatch] = useState<ExportBatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [competencyClosed, setCompetencyClosed] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [benefitCatalog, distributionList, employeeList, resultCenters, employmentTypes, closing] = await Promise.all([
        api<DemoBenefitDefinition[]>("/demo/benefits/catalog", {}, token),
        api<DemoBenefitDistribution[]>(`/demo/benefit-distributions?competency=${draft.competency}`, {}, token),
        api<DemoEmployee[]>("/employees", {}, token),
        api<ResultCenter[]>("/result-centers", {}, token),
        api<EmploymentType[]>("/employment-types", {}, token),
        selectedCompany.id === 0
          ? Promise.resolve({ status: "OPEN" } as DemoClosing)
          : api<DemoClosing>(`/demo/closing?competency=${draft.competency}`, {}, token)
      ]);
      const catalog = benefitCatalog.length ? benefitCatalog : demoBenefitDefinitions;
      setBenefits(catalog);
      setDistributions(distributionList);
      setEmployees(employeeList);
      setCenters(resultCenters);
      setTypes(employmentTypes);
      setCompetencyClosed(closing.status === "CLOSED");
      setDraft(current => {
        const codes = new Set(catalog.map(item => item.code));
        const fallback = catalog.find(item => item.active)?.code ?? catalog[0]?.code ?? "VT";
        return { ...current, benefitCode: codes.has(current.benefitCode) ? current.benefitCode : fallback };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar benefícios");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.competency, token, selectedCompany.id]);

  const activeBenefit = benefits.find(item => item.code === (appliedFilter?.benefitCode ?? draft.benefitCode)) ?? benefits[0];
  const effectiveFilter = appliedFilter ?? null;

  const eligibleEmployees = useMemo(() => {
    if (!effectiveFilter || !activeBenefit) return [];
    const benefitMatchesOnly = employees.filter(employee => {
      if (employee.status !== "ACTIVE") return false;
      if (!employee.benefits.some(item => benefitMatches(item, activeBenefit))) return false;
      return true;
    });
    const refined = benefitMatchesOnly.filter(employee => {
      if (effectiveFilter.center && employee.result_center.code !== effectiveFilter.center) return false;
      if (effectiveFilter.state && employee.state !== effectiveFilter.state) return false;
      if (effectiveFilter.supervisor && !normalizeText(employee.supervisor_name).includes(normalizeText(effectiveFilter.supervisor))) return false;
      if (effectiveFilter.type && employee.employment_type.name !== effectiveFilter.type) return false;
      if (effectiveFilter.query) {
        const text = `${employee.employee.full_name} ${employee.employee_code} ${employee.supervisor_name} ${employee.state} ${employee.result_center.code}`.toLowerCase();
        if (!text.includes(effectiveFilter.query.toLowerCase())) return false;
      }
      return true;
    });
    return refined;
  }, [activeBenefit, employees, effectiveFilter]);

  const selectedEmployeeRows = selectedIds
    .map(id => employees.find(employee => employee.id === id))
    .filter((employee): employee is DemoEmployee => Boolean(employee))
    .map(employee => ({
      employee,
      override: selectedOverrides[employee.id] ?? buildDefaultOverride(employee, activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, false)
    }));
  const selectedEmployees = eligibleEmployees.filter(employee => selectedIds.includes(employee.id));
  const pendingCount = Math.max(eligibleEmployees.length - selectedEmployees.length, 0);
  const previewTotal = selectedEmployeeRows.reduce((total, item) => {
    if (activeBenefit?.mode === "DAILY") return total + dailyTotal(item.override);
    return total + item.override.monthlyValue + item.override.dependentsCount * item.override.dependentValue;
  }, 0);
  const isDailyBenefit = activeBenefit?.mode === "DAILY";
  const outdated = isDailyBenefit && !activeBenefit.daily_adjustments;
  const readOnly = outdated || competencyClosed || user.role !== "ADMIN" || !selectedCompany.id;
  const isHealthPlan = ["PS", "PO"].includes(activeBenefit?.code ?? "");
  const selectedGridClass = isDailyBenefit
    ? "selected-grid-daily"
    : isHealthPlan
      ? "selected-grid-health"
      : "selected-grid-monthly";
  const visibleDistributions = useMemo(() => distributions
    .filter(item => !activeBenefit || item.benefit_code === activeBenefit.code)
    .sort((a, b) => b.id - a.id), [activeBenefit, distributions]);

  useEffect(() => {
    if (!activeBenefit) return;
    const defaults = defaultBatchValues(activeBenefit);
    setDaysWorked(defaults.daysWorked);
    setValuePerDay(defaults.valuePerDay);
    setMonthlyValue(defaults.monthlyValue);
    setDependentsCount(defaults.dependentsCount);
    setDependentValue(defaults.dependentValue);
  }, [activeBenefit?.code]);

  function applyFilter() {
    if (!activeBenefit) {
      setError("Selecione um benefício ativo.");
      return;
    }
    setAppliedFilter({ ...draft });
    const ids = eligibleEmployeeIds(employees, draft, activeBenefit);
    setSelectedIds(ids);
    setSelectedOverrides(buildOverridesForSelection(employees, ids, activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, false));
    setConfirmOpen(false);
    setDescription("");
    setEmployeeQuery("");
    setOverrideCandidate(null);
    setAddPanelOpen(false);
  }

  function clearFilter() {
    setAppliedFilter(null);
    setSelectedIds([]);
    setSelectedOverrides({});
    setConfirmOpen(false);
    setDescription("");
    setEmployeeQuery("");
    setOverrideCandidate(null);
    setAddPanelOpen(false);
  }

  function cancelOperation() {
    const baseFilter = { ...defaultFilter(), competency: draft.competency, benefitCode: draft.benefitCode };
    const benefitCode = benefits.some(item => item.code === baseFilter.benefitCode)
      ? baseFilter.benefitCode
      : benefits.find(item => item.active)?.code ?? benefits[0]?.code ?? baseFilter.benefitCode;
    const nextBenefit = benefits.find(item => item.code === benefitCode);
    const defaults = defaultBatchValues(nextBenefit);

    setDraft({ ...baseFilter, benefitCode });
    setAppliedFilter(null);
    setSelectedIds([]);
    setSelectedOverrides({});
    setDaysWorked(defaults.daysWorked);
    setValuePerDay(defaults.valuePerDay);
    setMonthlyValue(defaults.monthlyValue);
    setDependentsCount(defaults.dependentsCount);
    setDependentValue(defaults.dependentValue);
    setAddPanelOpen(false);
    setEmployeeQuery("");
    setOverrideCandidate(null);
    setDescription("");
    setConfirmOpen(false);
    setLastExportBatch(null);
    setError("");
    setSuccess("");
  }

  function toggleEmployee(id: number) {
    setSelectedIds(current => {
      if (current.includes(id)) {
        setSelectedOverrides(overrides => {
          const next = { ...overrides };
          delete next[id];
          return next;
        });
        return current.filter(item => item !== id);
      }
      const employee = employees.find(item => item.id === id);
      if (employee) {
        setSelectedOverrides(currentOverrides => ({
          ...currentOverrides,
          [id]: buildDefaultOverride(employee, activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, false)
        }));
      }
      return [...current, id];
    });
  }

  function selectAll() {
    const ids = eligibleEmployees.map(item => item.id);
    setSelectedIds(ids);
    setSelectedOverrides(buildOverridesForSelection(employees, ids, activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, false));
  }

  function clearSelection() {
    setSelectedIds([]);
    setSelectedOverrides({});
  }

  function applyBatchValues() {
    if (!activeBenefit) {
      setError("Selecione um benefício ativo.");
      return;
    }
    const ids = selectedIds.length ? selectedIds : eligibleEmployees.map(item => item.id);
    const targets = ids
      .map(id => employees.find(employee => employee.id === id))
      .filter((employee): employee is DemoEmployee => Boolean(employee));
    if (!targets.length) {
      setError("Selecione ao menos um colaborador.");
      return;
    }
    setSelectedOverrides(current => {
      const next = { ...current };
      for (const employee of targets) {
        next[employee.id] = isDailyBenefit && current[employee.id]
          ? { ...current[employee.id], daysWorked, ...(valuePerDay > 0 ? { valuePerDay } : {}) }
          : buildDefaultOverride(employee, activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, false);
      }
      return next;
    });
    if (isDailyBenefit) setValuePerDay(0);
    setSuccess("Valores do lote atualizados para todos os selecionados.");
  }

  function updateOverride(id: number, patch: Partial<SelectedOverride>) {
    setSelectedOverrides(current => ({
      ...current,
      [id]: {
        ...buildDefaultOverride(employees.find(employee => employee.id === id) ?? employees[0], activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, false),
        ...(current[id] ?? {}),
        ...patch
      }
    }));
  }

  function addEmployee(employee: DemoEmployee, manual: boolean) {
    setSelectedIds(current => (current.includes(employee.id) ? current : [...current, employee.id]));
    setSelectedOverrides(current => ({
      ...current,
      [employee.id]: buildDefaultOverride(employee, activeBenefit, daysWorked, valuePerDay, monthlyValue, dependentsCount, dependentValue, manual)
    }));
    setEmployeeQuery("");
    setAddPanelOpen(true);
  }

  function addEmployeeByQuery() {
    const query = employeeQuery.trim();
    if (!query) {
      setError("Digite o nome do colaborador para adicionar.");
      return;
    }
    const matches = employees.filter(employee => matchesEmployee(employee, query));
    if (!matches.length) {
      setError("Nenhum colaborador encontrado com esse nome.");
      return;
    }
    const employee = matches[0];
    if (selectedIds.includes(employee.id)) {
      setEmployeeQuery("");
      setAddPanelOpen(true);
      return;
    }
    if (!eligibleEmployees.some(item => item.id === employee.id)) {
      setOverrideCandidate(employee);
      return;
    }
    addEmployee(employee, false);
    setAddPanelOpen(true);
  }

  function confirmOverrideCandidate() {
    if (!overrideCandidate) return;
    if (isDailyBenefit && (overrideCandidate.status !== "ACTIVE" || !overrideCandidate.benefits.some(raw => benefitMatches(raw, activeBenefit)))) {
      setError("O colaborador precisa estar ativo e ter o benefício marcado no cadastro.");
      setOverrideCandidate(null);
      return;
    }
    addEmployee(overrideCandidate, true);
    setOverrideCandidate(null);
    setAddPanelOpen(true);
  }

  function cancelOverrideCandidate() {
    setOverrideCandidate(null);
  }

  function removeSelected(id: number) {
    setSelectedIds(current => current.filter(item => item !== id));
    setSelectedOverrides(current => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function patchDistribution(id: number, patch: Partial<DemoBenefitDistribution>) {
    setDistributions(current => current.map(item => {
      if (item.id !== id) return item;
      const next = { ...item, ...patch };
      return { ...next, amount: distributionAmount(next) };
    }));
  }

  async function saveDistribution(item: DemoBenefitDistribution) {
    if (user.role !== "ADMIN") {
      setError("Seu perfil possui acesso somente para consulta.");
      return;
    }
    setSaving(true);
    try {
      const updated = await api<DemoBenefitDistribution>(`/demo/benefit-distributions/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify(item)
      }, token);
      setDistributions(current => current.map(distribution => distribution.id === updated.id ? updated : distribution));
      setSuccess("Lançamento de benefício atualizado.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar benefício");
    } finally {
      setSaving(false);
    }
  }

  async function removeDistribution(item: DemoBenefitDistribution) {
    if (user.role !== "ADMIN") {
      setError("Seu perfil possui acesso somente para consulta.");
      return;
    }
    setSaving(true);
    try {
      await api(`/demo/benefit-distributions/${item.id}`, { method: "DELETE" }, token);
      setDistributions(current => current.filter(distribution => distribution.id !== item.id));
      setSuccess("Lançamento de benefício removido.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao remover benefício");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDistribution() {
    if (user.role !== "ADMIN") {
      setError("Seu perfil possui acesso somente para consulta.");
      return;
    }
    if (!activeBenefit) {
      setError("Selecione um benefício ativo.");
      return;
    }
    if (!appliedFilter) {
      setError("Aplique o filtro antes de confirmar a distribuição.");
      return;
    }
    if (!selectedEmployeeRows.length) {
      setError("Selecione ao menos um colaborador.");
      return;
    }
    if (readOnly) return;
    const invalid = isDailyBenefit && selectedEmployeeRows.find(({ override: row }) =>
      [row.daysWorked, row.valuePerDay, row.dailyExtra, row.totalExtra].some(v => v < 0 || !Number.isFinite(v)) || dailyTotal(row) <= 0);
    if (invalid) {
      setError("Confira dias e valores de " + invalid.employee.employee.full_name + ". O total deve ser positivo.");
      return;
    }
    if (!description.trim()) {
      setError("Informe a descrição da distribuição.");
      return;
    }
    setSaving(true);
    try {
      await api("/demo/benefit-distributions", {
        method: "POST",
        body: JSON.stringify({
          competency: appliedFilter.competency,
          benefit_code: activeBenefit.code,
          employee_ids: selectedEmployeeRows.map(item => item.employee.id),
          description: description.trim(),
          source: appliedFilter.source,
          days_worked: daysWorked,
          value_per_day: valuePerDay,
          monthly_value: monthlyValue,
          dependents_count: dependentsCount,
          dependent_value: dependentValue,
          items: selectedEmployeeRows.map(item => ({
            employee_id: item.employee.id,
            days_worked: item.override.daysWorked,
            value_per_day: item.override.valuePerDay,
            daily_extra: item.override.dailyExtra, total_extra: item.override.totalExtra,
            monthly_value: item.override.monthlyValue,
            dependents_count: item.override.dependentsCount,
            dependent_value: item.override.dependentValue
          }))
        })
      }, token);
      setSuccess("Distribuição confirmada e integrada ao custo/folha.");
      setDescription("");
      setConfirmOpen(false);
      setAppliedFilter(null);
      setSelectedIds([]);
      setSelectedOverrides({});
      setAddPanelOpen(false);
      setLastExportBatch({
        benefitName: activeBenefit.name,
        competency: appliedFilter.competency,
        source: appliedFilter.source,
        rows: selectedEmployeeRows.map(item => ({
          employeeName: item.employee.employee.full_name,
          employeeCode: item.employee.employee_code,
          centerCode: item.employee.result_center.code,
          source: appliedFilter.source,
          daysWorked: item.override.daysWorked,
          valuePerDay: item.override.valuePerDay,
          dailyExtra: item.override.dailyExtra, totalExtra: item.override.totalExtra,
          monthlyValue: item.override.monthlyValue,
          dependentsCount: item.override.dependentsCount,
          dependentValue: item.override.dependentValue,
          amount: activeBenefit.mode === "DAILY"
            ? dailyTotal(item.override)
            : item.override.monthlyValue + item.override.dependentsCount * item.override.dependentValue
        }))
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao confirmar distribuição");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="page-title">
        <div>
          <span className="eyebrow">Financeiro</span>
          <h1>Benefícios</h1>
          <p>{!selectedCompany.id ? "Selecione uma empresa para lançar benefícios." : "Filtre os colaboradores, confira os valores e confirme a distribuição."}</p>
        </div>
      </div>
      <ErrorMessage message={error || (outdated ? "Atualize o servidor Nexo para lançar diárias com adicionais." : "")} />
      <SuccessMessage message={success} />
      {lastExportBatch && (
        <div className="panel export-panel">
          <div>
            <span className="eyebrow">Exportação</span>
            <h2>{lastExportBatch.benefitName}</h2>
            <p>Lote confirmado para {monthLabel(lastExportBatch.competency)}. Baixe agora a planilha ou o PDF.</p>
          </div>
          <div className="actions">
            <button className="secondary" type="button" onClick={() => void exportBenefitExcel(lastExportBatch)}><InterfaceIcon name="download" />Baixar Excel</button>
            <button className="secondary" type="button" onClick={() => exportBenefitPdf(lastExportBatch)}><InterfaceIcon name="download" />Baixar PDF</button>
          </div>
        </div>
      )}

      <div className="summary-grid">
        <Summary label="Benefício" value={activeBenefit?.name ?? "-"} />
        <Summary label="Elegíveis" value={String(eligibleEmployees.length)} />
        <Summary label="Selecionados" value={String(selectedEmployeeRows.length)} />
        <Summary label="Pendentes" value={String(pendingCount)} strong />
      </div>

      <div className="panel benefits-filter-shell">
        <div className="filters-panel benefits-filters filter-bar">
          <CompetencyPicker value={draft.competency} onChange={competency => setDraft(current => ({ ...current, competency }))} disabled={Boolean(appliedFilter)} />
          <label>Benefício<select value={draft.benefitCode} onChange={event => setDraft(current => ({ ...current, benefitCode: event.target.value }))} disabled={Boolean(appliedFilter)}>
            {benefits.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select></label>
          <label>Distribuição<select value={draft.source} onChange={event => setDraft(current => ({ ...current, source: event.target.value as "Lote" | "Individual" }))} disabled={Boolean(appliedFilter)}>
            <option value="Lote">Lote</option>
            <option value="Individual">Individual</option>
          </select></label>
          <label>Modalidade<select value={draft.type} onChange={event => setDraft(current => ({ ...current, type: event.target.value }))} disabled={Boolean(appliedFilter)}>
            <option value="">Todas as modalidades</option>
            {types.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select></label>
          <label>Centro de Resultado<select value={draft.center} onChange={event => setDraft(current => ({ ...current, center: event.target.value }))} disabled={Boolean(appliedFilter)}>
            <option value="">Todos os CRs</option>
            {centers.map(item => <option key={item.id} value={item.code}>{item.code}</option>)}
          </select></label>
          <label>UF<select value={draft.state} onChange={event => setDraft(current => ({ ...current, state: event.target.value }))} disabled={Boolean(appliedFilter)}>
            <option value="">Todas as UFs</option>
            {Array.from(new Set(employees.map(item => item.state).filter(Boolean))).map(state => <option key={state} value={state}>{state}</option>)}
          </select></label>
          <label>Supervisor<input value={draft.supervisor} onChange={event => setDraft(current => ({ ...current, supervisor: event.target.value }))} placeholder="Supervisor opcional" disabled={Boolean(appliedFilter)} /></label>
          <label>Buscar<input value={draft.query} onChange={event => setDraft(current => ({ ...current, query: event.target.value }))} placeholder="Buscar colaborador" disabled={Boolean(appliedFilter)} /></label>
          {!appliedFilter ? (
            <button className="primary" type="button" onClick={applyFilter} disabled={loading || readOnly}><InterfaceIcon name="check" />Aplicar filtros</button>
          ) : (
            <button className="secondary" type="button" onClick={clearFilter}><InterfaceIcon name="edit" />Editar filtro</button>
          )}
        </div>
        {appliedFilter && (
          <p className="note">
            Filtro travado para {activeBenefit?.name ?? "-"} em {monthLabel(appliedFilter.competency)}.
            Agora você pode marcar e desmarcar colaboradores antes de confirmar.
          </p>
        )}
      </div>

      {competencyClosed && <div className="panel"><p className="note"><strong>Competência fechada.</strong> Os lançamentos permanecem disponíveis para consulta. Reabra o mês em Fechamento para alterar ou remover.</p></div>}

      {!appliedFilter && <GeneratedBenefitRecords daily={isDailyBenefit}
        items={visibleDistributions}
        saving={saving}
        readOnly={readOnly}
        onPatch={patchDistribution}
        onSave={item => void saveDistribution(item)}
        onRemove={item => void removeDistribution(item)}
      />}

      {!appliedFilter ? (
        <div className="panel"><p>Escolha os filtros acima e clique em <strong>Aplicar filtros</strong> para listar os colaboradores.</p></div>
      ) : (
        <>
          <div className="panel benefits-workbench">
            <div className="benefit-review">
              <div>
                <h2>Lançamento do benefício</h2>
                <p>Adicione ou remova colaboradores na lista abaixo. O mesmo benefício pode ser lançado mais de uma vez no mês com descrições diferentes.</p>
              </div>
              <div className="benefit-actionbar">
                <button className="secondary" type="button" onClick={cancelOperation}>Cancelar operação</button>
                <button className="secondary" type="button" onClick={selectAll}>Selecionar todos</button>
                <button className="secondary" type="button" onClick={clearSelection}>Limpar seleção</button>
                <button className="primary" type="button" onClick={() => setConfirmOpen(true)} disabled={readOnly || !selectedEmployeeRows.length || !activeBenefit}><InterfaceIcon name="check" />Confirmar distribuição</button>
              </div>
            </div>

            <div className="benefits-entry-grid">
              <div className="benefit-compact-summary">
                <div className="benefit-mini-card strong">
                  <span>Valor estimado</span>
                  <strong>{money.format(previewTotal)}</strong>
                </div>
                <div className="benefit-mini-card">
                  <span>Padrão do lote</span>
                  <strong>{isDailyBenefit ? "Dias × (diária + adicional diário) + adicional total" : isHealthPlan ? `${money.format(monthlyValue)} + ${dependentsCount} dep.` : money.format(monthlyValue)}</strong>
                </div>
                <div className="benefit-mini-card">
                  <span>Descrição</span>
                  <strong>{description || "Pendente"}</strong>
                </div>
              </div>

              <div className="benefits-batch-panel">
                <div>
                  <span className="eyebrow">Padrão do lote</span>
                  <strong>Valores aplicados aos selecionados</strong>
                </div>
                {isDailyBenefit ? (
                  <div className="benefits-amounts">
                    <label>Dias trabalhados<input type="number" min="0" step="1" value={daysWorked} onChange={event => setDaysWorked(Number(event.target.value))} /></label>
                    <label>Diária para todos<input placeholder="Manter individuais" type="number" min="0" step="0.01" value={valuePerDay || ""} onChange={event => setValuePerDay(Number(event.target.value))} /></label>
                    <button className="primary benefits-ok" type="button" onClick={applyBatchValues} disabled={loading}>OK</button>
                  </div>
                ) : (
                  <div className="benefits-amounts">
                    <label>{isHealthPlan ? "Valor titular padrão" : "Valor mensal padrão"}<input type="number" min="0" step="0.01" value={monthlyValue} onChange={event => setMonthlyValue(Number(event.target.value))} /></label>
                    {isHealthPlan && (
                      <>
                        <label>Dependentes padrão<input type="number" min="0" step="1" value={dependentsCount} onChange={event => setDependentsCount(Number(event.target.value))} /></label>
                        <label>Valor padrão por dependente<input type="number" min="0" step="0.01" value={dependentValue} onChange={event => setDependentValue(Number(event.target.value))} /></label>
                      </>
                    )}
                    <button className="primary benefits-ok" type="button" onClick={applyBatchValues} disabled={loading}>OK</button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="panel selected-panel">
            <div className="selected-panel-head">
              <h2>Selecionados</h2>
              <div className="selected-panel-actions">
                <button className="secondary" type="button" onClick={() => setAddPanelOpen(current => !current)}><InterfaceIcon name="plus" />Adicionar colaborador</button>
                <span>Use o X para remover da relação</span>
              </div>
            </div>
            {addPanelOpen && (
              <div className="selected-addbar">
                <input
                  value={employeeQuery}
                  onChange={event => setEmployeeQuery(event.target.value)}
                  placeholder="Pesquisar por nome"
                  onKeyDown={event => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addEmployeeByQuery();
                    }
                  }}
                />
                <button className="primary" type="button" onClick={addEmployeeByQuery}><InterfaceIcon name="plus" />Adicionar</button>
              </div>
            )}
            {addPanelOpen && employeeQuery.trim() && (
              <div className="add-suggestions">
                {employees
                  .filter(employee => matchesEmployee(employee, employeeQuery))
                  .slice(0, 6)
                  .map(employee => (
                    <button
                      key={employee.id}
                      type="button"
                      className="add-suggestion"
                      onClick={() => {
                        if (!eligibleEmployees.some(item => item.id === employee.id)) {
                          setOverrideCandidate(employee);
                          return;
                        }
                        addEmployee(employee, false);
                      }}
                    >
                      <strong>{employee.employee.full_name}</strong>
                      <span>{employee.employee_code} • {employee.result_center.code}</span>
                    </button>
                  ))}
              </div>
            )}
            <div className={`selected-grid-head ${selectedGridClass}`}>
              <span></span>
              <span>Colaborador</span>
              <span>CR</span>
              {isDailyBenefit ? (
                <>
                  <span>Dias</span>
                  <span>Valor/dia</span><span>Adicional diário</span><span>Adicional total</span>
                </>
              ) : isHealthPlan ? (
                <>
                  <span>Titular</span>
                  <span>Depend.</span>
                  <span>Valor dep.</span>
                </>
              ) : (
                <span>Valor mensal</span>
              )}
              <span>Total</span>
            </div>
            <div className="selected-list">
              {selectedEmployeeRows.length ? selectedEmployeeRows.map(({ employee, override }) => (
                <div key={employee.id} className={`selected-row ${selectedGridClass}`}>
                  <button type="button" className="remove-chip" onClick={() => removeSelected(employee.id)}>X</button>
                  <div className="selected-identity">
                    <strong>{employee.employee.full_name}</strong>
                    <span>{employee.result_center.code} • {override.manual ? "Adicionado manualmente" : "Vindo do filtro"}</span>
                  </div>
                  <span>{employee.result_center.code}</span>
                  {isDailyBenefit ? (
                    <>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={override.daysWorked}
                        onChange={event => updateOverride(employee.id, { daysWorked: Number(event.target.value) })}
                        aria-label={`Dias trabalhados de ${employee.employee.full_name}`}
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0,00" value={override.valuePerDay || ""}
                        onChange={event => updateOverride(employee.id, { valuePerDay: Number(event.target.value) })}
                        aria-label={`Valor por dia de ${employee.employee.full_name}`}
                      />
                      {(["dailyExtra", "totalExtra"] as const).map(key => <input key={key} type="number" min="0" step="0.01" placeholder="0,00" aria-label={(key === "dailyExtra" ? "Adicional diário de " : "Adicional total de ") + employee.employee.full_name} value={override[key] || ""} onChange={event => updateOverride(employee.id, { [key]: Number(event.target.value) })} />)}
                    </>
                  ) : isHealthPlan ? (
                    <>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={override.monthlyValue}
                        onChange={event => updateOverride(employee.id, { monthlyValue: Number(event.target.value) })}
                        aria-label={`Valor titular de ${employee.employee.full_name}`}
                      />
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={override.dependentsCount}
                        onChange={event => updateOverride(employee.id, { dependentsCount: Number(event.target.value) })}
                        aria-label={`Dependentes de ${employee.employee.full_name}`}
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={override.dependentValue}
                        onChange={event => updateOverride(employee.id, { dependentValue: Number(event.target.value) })}
                        aria-label={`Valor por dependente de ${employee.employee.full_name}`}
                      />
                    </>
                  ) : (
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={override.monthlyValue}
                      onChange={event => updateOverride(employee.id, { monthlyValue: Number(event.target.value) })}
                      aria-label={`Valor mensal de ${employee.employee.full_name}`}
                    />
                  )}
                  <strong className="selected-total">{money.format(isDailyBenefit ? dailyTotal(override) : override.monthlyValue + override.dependentsCount * override.dependentValue)}</strong>
                </div>
              )) : <Empty>Nenhum colaborador selecionado.</Empty>}
            </div>
          </div>

          <GeneratedBenefitRecords daily={isDailyBenefit}
        items={visibleDistributions}
        saving={saving}
        readOnly={readOnly}
        onPatch={patchDistribution}
        onSave={item => void saveDistribution(item)}
        onRemove={item => void removeDistribution(item)}
      />
        </>
      )}

      {confirmOpen && activeBenefit && appliedFilter && (
        <div className="modal-backdrop"><div role="dialog" aria-modal="true" className="modal-card benefit-confirm">
          <h2>Confirmar distribuição · {money.format(previewTotal)}</h2>
          <ErrorMessage message={error} />
          <p>{selectedEmployeeRows.length} colaborador(es) serão lançados para {activeBenefit.name}. Use uma descrição curta para diferenciar lançamentos repetidos no mesmo mês.</p>
          <label>Descrição da distribuição<textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} placeholder="Ex.: vale transporte adicional para turno noturno" /></label>
          <div className="actions">
            <button className="secondary" type="button" onClick={() => setConfirmOpen(false)}>Cancelar</button>
            <button className="primary" type="button" onClick={() => void confirmDistribution()} disabled={saving || readOnly}><InterfaceIcon name="check" />Confirmar agora</button>
          </div>
        </div></div>
      )}

      {appliedFilter && !eligibleEmployees.length && !loading && (
        <div className="panel">
          <h2>Nenhum colaborador encontrado</h2>
          <p>Essa combinação de benefício, competência e filtros não trouxe resultados. Tente abrir a modalidade, a UF ou o supervisor para ampliar a busca.</p>
        </div>
      )}

      {overrideCandidate && (
        <div className="panel benefit-confirm">
          <h2>Adicionar fora do filtro?</h2>
          <p>{overrideCandidate.employee.full_name} não entra nos filtros atuais. Deseja adicioná-lo mesmo assim?</p>
          <div className="actions">
            <button className="secondary" type="button" onClick={cancelOverrideCandidate}>Cancelar</button>
            <button className="primary" type="button" onClick={confirmOverrideCandidate}>Sim, adicionar</button>
          </div>
        </div>
      )}
    </div>
  );
}

function GeneratedBenefitRecords({
  daily,
  items,
  saving,
  readOnly,
  onPatch,
  onSave,
  onRemove
}: {
  daily: boolean;
  items: DemoBenefitDistribution[];
  saving: boolean;
  readOnly: boolean;
  onPatch: (id: number, patch: Partial<DemoBenefitDistribution>) => void;
  onSave: (item: DemoBenefitDistribution) => void;
  onRemove: (item: DemoBenefitDistribution) => void;
}) {
  return <div className="panel selected-panel">
    <div className="selected-panel-head"><div><span className="eyebrow">Histórico da competência</span><h2>Lançamentos já gerados</h2></div><span>{items.length} registro(s)</span></div>
    <div className="table-wrap compact-benefits-table"><table><thead><tr><th>Colaborador</th><th>CR</th>{daily ? <><th>Dias</th><th>Valor/dia</th><th>Adic. diário</th><th>Adic. total</th></> : <><th>Valor mensal</th><th>Depend.</th><th>Valor dep.</th></>}<th>Descrição</th><th>Total</th><th>Ações</th></tr></thead><tbody>
      {items.map(item => <tr key={item.id}>
        <td>{item.employee_name}<small>{item.created_at}</small></td><td>{item.result_center.code}</td>
        {daily ? <>
        <td><input disabled={readOnly} type="number" min="0" value={item.days_worked} onChange={event => onPatch(item.id, { days_worked: Number(event.target.value) })} /></td>
        <td><input disabled={readOnly} type="number" min="0" step="0.01" value={item.value_per_day} onChange={event => onPatch(item.id, { value_per_day: Number(event.target.value) })} /></td>
        {(["daily_extra", "total_extra"] as const).map(key => <td key={key}><input type="number" min="0" step="0.01" disabled={readOnly} value={item[key] ?? 0} onChange={event => onPatch(item.id, { [key]: Number(event.target.value) })} /></td>)}
        </> : <>
        <td><input disabled={readOnly} type="number" min="0" step="0.01" value={item.monthly_value} onChange={event => onPatch(item.id, { monthly_value: Number(event.target.value) })} /></td>
        <td><input disabled={readOnly} type="number" min="0" value={item.dependents_count ?? 0} onChange={event => onPatch(item.id, { dependents_count: Number(event.target.value) })} /></td>
        <td><input disabled={readOnly} type="number" min="0" step="0.01" value={item.dependent_value ?? 0} onChange={event => onPatch(item.id, { dependent_value: Number(event.target.value) })} /></td>
        </>}
        <td><input disabled={readOnly} value={item.description} onChange={event => onPatch(item.id, { description: event.target.value })} /></td>
        <td><strong>{money.format(item.amount)}</strong></td>
        <td className="actions"><button className="secondary" type="button" disabled={readOnly || saving} onClick={() => onSave(item)}><InterfaceIcon name="save" />Salvar</button><button className="secondary danger" type="button" disabled={readOnly || saving} onClick={() => onRemove(item)}>Remover</button></td>
      </tr>)}
    </tbody></table>{!items.length && <Empty>Nenhum lançamento gerado para este benefício na competência.</Empty>}</div>
  </div>;
}

function benefitMatches(rawBenefit: string, benefit: DemoBenefitDefinition) {
  const label = normalizeText(rawBenefit);
  const aliases = [
    benefit.code,
    benefit.name,
    benefit.code === "VT" ? "vale transporte" : "",
    benefit.code === "VT" ? "transporte" : "",
    benefit.code === "AL" ? "alimentacao" : "",
    benefit.code === "PS" ? "plano de saude" : "",
    benefit.code === "PO" ? "plano odontologico" : "",
    benefit.code === "SV" ? "seguro de vida" : ""
  ].map(normalizeText).filter(Boolean);

  return aliases.some(alias => label === alias || label.includes(alias) || alias.includes(label));
}

function eligibleEmployeeIds(employees: DemoEmployee[], filter: BenefitFilter, benefit: DemoBenefitDefinition) {
  const refined = employees
    .filter(employee => employee.status === "ACTIVE")
    .filter(employee => employee.benefits.some(raw => benefitMatches(raw, benefit)))
    .filter(employee => !filter.center || employee.result_center.code === filter.center)
    .filter(employee => !filter.state || employee.state === filter.state)
    .filter(employee => !filter.supervisor || normalizeText(employee.supervisor_name).includes(normalizeText(filter.supervisor)))
    .filter(employee => !filter.type || employee.employment_type.name === filter.type)
    .filter(employee => {
      if (!filter.query) return true;
      const text = `${employee.employee.full_name} ${employee.employee_code} ${employee.supervisor_name} ${employee.state} ${employee.result_center.code}`.toLowerCase();
      return text.includes(filter.query.toLowerCase());
    })
    .map(employee => employee.id);

  return refined;
}

function matchesEmployee(employee: DemoEmployee, query: string) {
  const search = normalizeText(query);
  if (!search) return false;
  return normalizeText(employee.employee.full_name).includes(search)
    || normalizeText(employee.employee_code).includes(search);
}

function buildDefaultOverride(
  employee: DemoEmployee,
  benefit: DemoBenefitDefinition | undefined,
  defaultDays: number,
  defaultValuePerDay: number,
  defaultMonthlyValue: number,
  defaultDependentsCount: number,
  defaultDependentValue: number,
  manual: boolean
): SelectedOverride {
  const daily = benefit?.mode === "DAILY";
  return {
    daysWorked: daily ? defaultDays : 0,
    valuePerDay: daily ? Number((benefit.code === "VT" ? employee.transport_daily : benefit.code === "AL" ? employee.meal_daily : null) ?? defaultValuePerDay) : 0,
    dailyExtra: 0, totalExtra: 0,
    monthlyValue: daily ? 0 : defaultMonthlyValue,
    dependentsCount: daily ? 0 : defaultDependentsCount,
    dependentValue: daily ? 0 : defaultDependentValue,
    manual
  };
}

function buildOverridesForSelection(
  employees: DemoEmployee[],
  ids: number[],
  benefit: DemoBenefitDefinition | undefined,
  defaultDays: number,
  defaultValuePerDay: number,
  defaultMonthlyValue: number,
  defaultDependentsCount: number,
  defaultDependentValue: number,
  manual: boolean
) {
  return ids.reduce<Record<number, SelectedOverride>>((acc, id) => {
    const employee = employees.find(item => item.id === id);
    if (!employee) return acc;
    acc[id] = buildDefaultOverride(employee, benefit, defaultDays, defaultValuePerDay, defaultMonthlyValue, defaultDependentsCount, defaultDependentValue, manual);
    return acc;
  }, {});
}

function distributionAmount(item: DemoBenefitDistribution) {
  if (["VT", "AL"].includes(item.benefit_code) || Number(item.days_worked ?? 0) > 0 || Number(item.value_per_day ?? 0) > 0) {
    return dailyTotal({ daysWorked: item.days_worked, valuePerDay: item.value_per_day, dailyExtra: item.daily_extra ?? 0, totalExtra: item.total_extra ?? 0 });
  }
  return Number(item.monthly_value ?? 0) + Number(item.dependents_count ?? 0) * Number(item.dependent_value ?? 0);
}

async function exportBenefitExcel(batch: ExportBatch) {
  const rows = batch.rows.map(row => ({
    Beneficio: batch.benefitName,
    Competencia: batch.competency,
    Colaborador: row.employeeName,
    Codigo: row.employeeCode,
    Centro: row.centerCode,
    Fonte: row.source,
    Dias: row.daysWorked,
    "Valor por dia": row.valuePerDay,
    "Adicional diário": row.dailyExtra, "Adicional total": row.totalExtra,
    "Valor mensal": row.monthlyValue,
    Dependentes: row.dependentsCount,
    "Valor por dependente": row.dependentValue,
    Total: row.amount
  }));
  await downloadExcel(rows, "Beneficios", `beneficios-${batch.competency}-${batch.benefitName.replace(/\s+/g, "-").toLowerCase()}.xlsx`);
}

function exportBenefitPdf(batch: ExportBatch) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const marginX = 28;
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - marginX * 2;
  const columns = [
    { key: "employeeName", label: "Colaborador", width: 150 },
    { key: "employeeCode", label: "Código", width: 56 },
    { key: "centerCode", label: "CR", width: 40 },
    { key: "source", label: "Fonte", width: 54 },
    { key: "daysWorked", label: "Dias", width: 34 },
    { key: "valuePerDay", label: "Vlr/dia", width: 72 },
    { key: "dailyExtra", label: "Adic./dia", width: 72 }, { key: "totalExtra", label: "Adic. total", width: 72 },
    { key: "monthlyValue", label: "Vlr/mensal", width: 82 },
    { key: "dependentsCount", label: "Dep.", width: 36 },
    { key: "dependentValue", label: "Vlr dep.", width: 70 },
    { key: "amount", label: "Total", width: 86 }
  ] as const;
  const scale = contentWidth / columns.reduce((acc, column) => acc + column.width, 0);
  const widths = columns.map(column => Math.floor(column.width * scale));
  const headerHeight = 18;
  const rowHeight = 15;
  let y = 42;
  doc.setFontSize(16);
  doc.text(`Benefícios - ${batch.benefitName}`, marginX, y);
  y += 18;
  doc.setFontSize(10);
  doc.text(`Competência: ${batch.competency} | Fonte: ${batch.source}`, marginX, y);
  y += 18;
  doc.text(`Total de colaboradores: ${batch.rows.length}`, marginX, y);
  y += 20;

  function drawHeader() {
    let x = marginX;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    columns.forEach((column, index) => {
      doc.text(truncatePdfText(column.label, widths[index] - 4, doc), x, y);
      x += widths[index];
    });
    y += headerHeight;
    doc.setFont("helvetica", "normal");
  }

  drawHeader();

  batch.rows.forEach((row, index) => {
    if (y > doc.internal.pageSize.getHeight() - 28) {
      doc.addPage();
      y = 42;
      drawHeader();
    }
    const values: Record<string, string> = {
      employeeName: row.employeeName,
      employeeCode: row.employeeCode,
      centerCode: row.centerCode,
      source: row.source,
      daysWorked: String(row.daysWorked),
      valuePerDay: money.format(row.valuePerDay),
      dailyExtra: money.format(row.dailyExtra), totalExtra: money.format(row.totalExtra),
      monthlyValue: money.format(row.monthlyValue),
      dependentsCount: String(row.dependentsCount),
      dependentValue: money.format(row.dependentValue),
      amount: money.format(row.amount)
    };
    let x = marginX;
    doc.setFontSize(8);
    columns.forEach((column, colIndex) => {
      const text = truncatePdfText(values[column.key], widths[colIndex] - 4, doc);
      doc.text(text, x, y);
      x += widths[colIndex];
    });
    y += rowHeight;
  });

  doc.save(`beneficios-${batch.competency}-${batch.benefitName.replace(/\s+/g, "-").toLowerCase()}.pdf`);
}

function truncatePdfText(value: string, maxWidth: number, doc: jsPDF) {
  const text = String(value ?? "");
  if (!text) return "-";
  if (doc.getTextWidth(text) <= maxWidth) return text;
  const ellipsis = "...";
  let current = text;
  while (current.length > 0 && doc.getTextWidth(`${current}${ellipsis}`) > maxWidth) {
    current = current.slice(0, -1);
  }
  return `${current}${ellipsis}`;
}

function Summary({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return <div className={`summary-card ${strong ? "strong" : ""}`}><span>{label}</span><strong>{value}</strong></div>;
}
