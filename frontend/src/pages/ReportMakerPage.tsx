import { InterfaceIcon } from "../components/InterfaceIcon";
import { CompetencyPicker } from "../components/CompetencyPicker";
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useDemoScope } from "../context/DemoScope";
import { Empty, ErrorMessage, SuccessMessage } from "../components/Feedback";
import { DemoBenefitDistribution, DemoEmployee, DemoMovement, PayrollRow } from "../mocks/demoTypes";
import { currentCompetency } from "../competencies";
import { EmploymentType, ResultCenter, User } from "../types";
import { activeDuring, monthDates } from "../competencyCalculations";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const plainNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

type SourceName = "Colaboradores" | "Movimentações" | "Benefícios" | "Custo / Folha" | "Afastamentos";
type Aggregator = "none" | "sum" | "avg" | "count" | "min" | "max" | "multiply";

interface FieldMeta {
  id: string;
  source: SourceName;
  label: string;
  display?: "currency" | "number" | "text";
  extractor: (row: any) => string | number;
}

interface SelectedField {
  id: string;
  aggregator: Aggregator;
}

interface ReportTemplate {
  id: number;
  name: string;
  competency?: string;
  source: SourceName;
  groupBy: string;
  fields: SelectedField[];
  filters: Record<string, string>;
}

const sourceNames: SourceName[] = ["Colaboradores", "Movimentações", "Benefícios", "Custo / Folha", "Afastamentos"];

function normalizeText(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function matchesTemplateQuery(template: ReportTemplate, query: string) {
  const needle = normalizeText(query);
  if (!needle) return true;
  const haystack = [
    template.name,
    template.source,
    template.groupBy,
    ...Object.values(template.filters ?? {}),
    ...template.fields.map(field => field.id)
  ].join(" ");
  return normalizeText(haystack).includes(needle);
}

const fieldLibrary: FieldMeta[] = [
  { id: "employee_name", source: "Colaboradores", label: "Colaborador", extractor: row => row.employee_name ?? row.full_name ?? "" },
  { id: "employee_code", source: "Colaboradores", label: "Matrícula", extractor: row => row.employee_code ?? "" },
  { id: "center", source: "Colaboradores", label: "Centro de Resultado", extractor: row => row.center ?? row.result_center?.code ?? "" },
  { id: "supervisor", source: "Colaboradores", label: "Supervisor", extractor: row => row.supervisor ?? row.supervisor_name ?? "" },
  { id: "state", source: "Colaboradores", label: "UF", extractor: row => row.state ?? "" },
  { id: "employment_type", source: "Colaboradores", label: "Modalidade", extractor: row => row.employment_type?.name ?? row.employment_type ?? "" },
  { id: "job_title", source: "Colaboradores", label: "Cargo", extractor: row => row.job_title ?? "" },
  { id: "department", source: "Colaboradores", label: "Departamento", extractor: row => row.department ?? "" },
  { id: "admission_date", source: "Colaboradores", label: "Admissão", extractor: row => row.admission_date ?? "" },
  { id: "daily_hours", source: "Colaboradores", label: "Jornada diária", extractor: row => row.daily_hours ?? "" },
  { id: "document", source: "Colaboradores", label: "CPF / CNPJ", extractor: row => row.employee?.cpf ?? row.cpf ?? row.cnpj ?? "" },
  { id: "employee_benefits", source: "Colaboradores", label: "Benefícios", extractor: row => Array.isArray(row.benefits) ? row.benefits.join(", ") : "" },
  { id: "employee_family_allowance", source: "Colaboradores", label: "Elegível ao salário-família", extractor: row => row.family_allowance_eligible ? "Sim" : "Não" },
  { id: "salary_base", source: "Colaboradores", label: "Salário base", display: "currency", extractor: row => Number(row.salary_base ?? 0) },
  { id: "gratification", source: "Colaboradores", label: "Gratificação", display: "currency", extractor: row => Number(row.gratification ?? 0) },
  { id: "status", source: "Colaboradores", label: "Status", extractor: row => row.status ?? "" },

  { id: "movement_type", source: "Movimentações", label: "Tipo", extractor: row => row.type ?? "" },
  { id: "movement_center", source: "Movimentações", label: "Centro de Resultado", extractor: row => row.center ?? row.result_center?.code ?? "" },
  { id: "movement_employee", source: "Movimentações", label: "Colaborador", extractor: row => row.employee_name ?? "" },
  { id: "movement_days", source: "Movimentações", label: "Dias", display: "number", extractor: row => Number(row.days ?? 0) },
  { id: "movement_hours", source: "Movimentações", label: "Horas impactadas", display: "number", extractor: row => Number(row.hour_impact ?? 0) },
  { id: "movement_reason", source: "Movimentações", label: "Observação", extractor: row => row.observation ?? "" },

  { id: "benefit_name", source: "Benefícios", label: "Benefício", extractor: row => row.benefit_name ?? "" },
  { id: "benefit_employee", source: "Benefícios", label: "Colaborador", extractor: row => row.employee_name ?? "" },
  { id: "benefit_center", source: "Benefícios", label: "Centro de Resultado", extractor: row => row.result_center?.code ?? row.center ?? "" },
  { id: "benefit_days", source: "Benefícios", label: "Dias trabalhados", display: "number", extractor: row => Number(row.days_worked ?? 0) },
  { id: "benefit_value_day", source: "Benefícios", label: "Valor por dia", display: "currency", extractor: row => Number(row.value_per_day ?? 0) },
  { id: "benefit_monthly", source: "Benefícios", label: "Valor mensal", display: "currency", extractor: row => Number(row.monthly_value ?? 0) },
  { id: "benefit_amount", source: "Benefícios", label: "Valor total", display: "currency", extractor: row => Number(row.amount ?? 0) },
  { id: "benefit_description", source: "Benefícios", label: "Descrição", extractor: row => row.description ?? "" },

  { id: "payroll_employee", source: "Custo / Folha", label: "Colaborador", extractor: row => row.employee_name ?? "" },
  { id: "payroll_center", source: "Custo / Folha", label: "Centro de Resultado", extractor: row => row.result_center?.code ?? "" },
  { id: "payroll_salary", source: "Custo / Folha", label: "Salários / serviços (inclui freelancer)", display: "currency", extractor: row => Number(row.salary ?? 0) },
  { id: "payroll_freelancer_extra", source: "Custo / Folha", label: "Freelancer sem encargos (já incluído nos salários/serviços)", display: "currency", extractor: row => Number(row.freelancer_extra ?? 0) },
  { id: "payroll_gratification", source: "Custo / Folha", label: "Gratificação", display: "currency", extractor: row => Number(row.gratification ?? 0) },
  { id: "payroll_transport", source: "Custo / Folha", label: "Vale transporte", display: "currency", extractor: row => Number(row.transport ?? 0) },
  { id: "payroll_meal", source: "Custo / Folha", label: "Alimentação", display: "currency", extractor: row => Number(row.meal ?? 0) },
  { id: "payroll_health", source: "Custo / Folha", label: "Plano de saúde", display: "currency", extractor: row => Number(row.health_plan ?? 0) },
  { id: "payroll_dental", source: "Custo / Folha", label: "Plano odontológico", display: "currency", extractor: row => Number(row.dental_plan ?? 0) },
  { id: "payroll_insurance", source: "Custo / Folha", label: "Seguro de vida", display: "currency", extractor: row => Number(row.insurance ?? 0) },
  { id: "payroll_lodging", source: "Custo / Folha", label: "Hospedagem", display: "currency", extractor: row => Number(row.lodging ?? 0) },
  { id: "payroll_cost_aid", source: "Custo / Folha", label: "Ajuda de custo", display: "currency", extractor: row => Number(row.cost_aid ?? 0) },
  { id: "payroll_pro_labore", source: "Custo / Folha", label: "Pró-labore", display: "currency", extractor: row => Number(row.pro_labore ?? 0) },
  { id: "payroll_profit_distribution", source: "Custo / Folha", label: "Distribuição de lucros", display: "currency", extractor: row => Number(row.profit_distribution ?? 0) },
  { id: "payroll_bonus", source: "Custo / Folha", label: "Premiação", display: "currency", extractor: row => Number(row.bonus ?? 0) },
  { id: "payroll_basic_basket", source: "Custo / Folha", label: "Cesta básica", display: "currency", extractor: row => Number(row.basic_basket ?? 0) },
  { id: "payroll_earnings", source: "Custo / Folha", label: "Total de proventos", display: "currency", extractor: row => Number(row.subtotal_earnings ?? 0) },
  { id: "payroll_charges", source: "Custo / Folha", label: "Encargos", display: "currency", extractor: row => Number(row.charges ?? 0) },
  { id: "payroll_provisions", source: "Custo / Folha", label: "Provisões", display: "currency", extractor: row => Number(row.total_provisions ?? 0) },
  { id: "payroll_gross", source: "Custo / Folha", label: "Folha bruta", display: "currency", extractor: row => Number(row.gross_payroll ?? 0) },
  { id: "payroll_net", source: "Custo / Folha", label: "Folha líquida", display: "currency", extractor: row => Number(row.net_payroll ?? 0) },
  { id: "payroll_total_cost", source: "Custo / Folha", label: "Custo total", display: "currency", extractor: row => Number(row.total_cost ?? 0) },
  { id: "payroll_grand_total", source: "Custo / Folha", label: "Total geral", display: "currency", extractor: row => Number(row.grand_total ?? 0) },

  { id: "abs_employee", source: "Afastamentos", label: "Colaborador", extractor: row => row.employee_name ?? "" },
  { id: "abs_center", source: "Afastamentos", label: "Centro de Resultado", extractor: row => row.center ?? row.result_center?.code ?? "" },
  { id: "abs_type", source: "Afastamentos", label: "Tipo", extractor: row => row.type ?? "" },
  { id: "abs_days", source: "Afastamentos", label: "Dias", display: "number", extractor: row => Number(row.days ?? 0) },
  { id: "abs_hours", source: "Afastamentos", label: "Horas", display: "number", extractor: row => Number(row.hour_impact ?? 0) },
  { id: "abs_observation", source: "Afastamentos", label: "Justificativa", extractor: row => row.observation ?? "" }
];

const sourceDefaults: Record<SourceName, string[]> = {
  "Colaboradores": ["employee_name", "center", "job_title", "employment_type", "salary_base", "gratification", "status"],
  "Movimentações": ["movement_employee", "movement_center", "movement_type", "movement_days", "movement_hours"],
  "Benefícios": ["benefit_employee", "benefit_center", "benefit_name", "benefit_days", "benefit_value_day", "benefit_amount"],
  "Custo / Folha": ["payroll_employee", "payroll_center", "payroll_earnings", "payroll_charges", "payroll_provisions", "payroll_grand_total"],
  "Afastamentos": ["abs_employee", "abs_center", "abs_type", "abs_days", "abs_hours", "abs_observation"]
};

export function ReportMakerPage({ token, user }: { token: string; user: User }) {
  const { selectedCompany } = useDemoScope();
  const [source, setSource] = useState<SourceName>("Custo / Folha");
  const [competency, setCompetency] = useState(currentCompetency());
  const [employees, setEmployees] = useState<DemoEmployee[]>([]);
  const [movements, setMovements] = useState<DemoMovement[]>([]);
  const [benefits, setBenefits] = useState<DemoBenefitDistribution[]>([]);
  const [payroll, setPayroll] = useState<PayrollRow[]>([]);
  const [centers, setCenters] = useState<ResultCenter[]>([]);
  const [types, setTypes] = useState<EmploymentType[]>([]);
  const [selectedFields, setSelectedFields] = useState<SelectedField[]>(defaultSelectedFields("Custo / Folha"));
  const [groupBy, setGroupBy] = useState(defaultGroupField("Custo / Folha"));
  const [filterCenter, setFilterCenter] = useState("");
  const [filterState, setFilterState] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterBenefit, setFilterBenefit] = useState("");
  const [query, setQuery] = useState("");
  const [fieldSearch, setFieldSearch] = useState("");
  const [templateName, setTemplateName] = useState("Relatório customizado");
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState<number | null>(null);
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [employeeList, movementList, benefitList, payrollList, resultCenters, employmentTypes, savedTemplates] = await Promise.all([
        api<DemoEmployee[]>("/employees?include_history=true", {}, token),
        api<DemoMovement[]>(`/demo/movements?competency=${competency}`, {}, token),
        api<DemoBenefitDistribution[]>(`/demo/benefit-distributions?competency=${competency}`, {}, token),
        api<PayrollRow[]>(`/demo/payroll?competency=${competency}`, {}, token),
        api<ResultCenter[]>("/result-centers", {}, token),
        api<EmploymentType[]>("/employment-types", {}, token),
        api<ReportTemplate[]>("/demo/report-templates", {}, token)
      ]);
      setEmployees(employeeList);
      setMovements(movementList);
      setBenefits(benefitList);
      setPayroll(payrollList);
      setCenters(resultCenters);
      setTypes(employmentTypes);
      setTemplates(savedTemplates);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar relatório maker");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [competency, token, selectedCompany.id]);

  function clearFilters() {
    setFilterCenter("");
    setFilterType("");
    setFilterState("");
    setFilterBenefit("");
    setQuery("");
  }

  function changeSource(next: SourceName) {
    setSource(next);
    setError("");
    setSuccess("");
    setSelectedFields(defaultSelectedFields(next));
    setGroupBy(defaultGroupField(next));
    setActiveTemplateId(null);
    setTemplateName("Relatório customizado");
    setFieldSearch("");
    setChoosing(false);
    setModelsOpen(false);
    clearFilters();
  }

  const sourceRows = useMemo(() => getSourceRows(source, employees, movements, benefits, payroll, competency), [benefits, competency, employees, movements, payroll, source]);
  const filteredRows = useMemo(() => sourceRows.filter(row => applyFilters(row, { filterCenter, filterState, filterType, filterBenefit, query })), [filterBenefit, filterCenter, filterState, filterType, query, sourceRows]);
  const outputFields = useMemo(() => selectedFields.filter(item => item.id !== groupBy), [groupBy, selectedFields]);
  const previewRows = useMemo(() => buildPreviewRows(filteredRows, groupBy, outputFields), [filteredRows, groupBy, outputFields]);
  const reportTotal = useMemo(() => calculateReportTotal(source, filteredRows), [filteredRows, source]);
  function addField(fieldId: string) {
    if (selectedFields.some(item => item.id === fieldId)) return;
    const meta = fieldLibrary.find(item => item.id === fieldId);
    setSelectedFields(current => [...current, { id: fieldId, aggregator: defaultAggregator(meta) }]);
  }

  function updateField(id: string, aggregator: Aggregator) {
    setSelectedFields(current => current.map(item => item.id === id ? { ...item, aggregator } : item));
  }

  function removeField(id: string) {
    setSelectedFields(current => current.filter(item => item.id !== id));
  }

  async function saveTemplates(next: ReportTemplate[]) {
    const saved = await api<ReportTemplate[]>("/demo/report-templates", {
      method: "PUT",
      body: JSON.stringify(next)
    }, token);
    setTemplates(saved);
  }

  function moveField(id: string, direction: -1 | 1) {
    setSelectedFields(current => {
      const visible = current.filter(field => field.id !== groupBy);
      const index = visible.findIndex(item => item.id === id);
      const neighbor = visible[index + direction];
      if (index < 0 || !neighbor) return current;
      const next = [...current];
      const a = current.indexOf(visible[index]);
      const b = current.indexOf(neighbor);
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  }

  function resetBuilder() {
    changeSource(source);
    setFiltersOpen(false);
    setTemplateSearch("");
  }

  function saveTemplate() {
    if (user.role !== "ADMIN") {
      setError("Seu perfil possui acesso somente para consulta.");
      return;
    }
    setError("");
    setTemplateModalOpen(true);
  }

  async function confirmSaveTemplate() {
    if (user.role !== "ADMIN") {
      setError("Seu perfil possui acesso somente para consulta.");
      return;
    }
    const item: ReportTemplate = {
      id: Date.now(),
      name: templateName.trim() || "Relatório customizado",
      competency,
      source,
      groupBy,
      fields: selectedFields,
      filters: { center: filterCenter, state: filterState, type: filterType, benefit: filterBenefit, query }
    };
    const next = [item, ...templates];
    try {
      await saveTemplates(next);
      setActiveTemplateId(item.id);
      setSuccess("Modelo salvo no servidor.");
      setTemplateModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar o modelo.");
    }
  }

  function loadTemplate(template: ReportTemplate) {
    setModelsOpen(false);
    setSuccess("");
    setChoosing(false);
    setFieldSearch("");
    setTemplateSearch("");
    setFiltersOpen(Object.values(template.filters).some(Boolean));
    setActiveTemplateId(template.id);
    setTemplateName(template.name);
    setSource(template.source);
    setGroupBy(template.groupBy);
    setSelectedFields(template.fields);
    setFilterCenter(template.filters.center ?? "");
    setFilterState(template.filters.state ?? "");
    setFilterType(template.filters.type ?? "");
    setFilterBenefit(template.filters.benefit ?? "");
    setQuery(template.filters.query ?? "");
  }

  async function deleteTemplate(id: number) {
    try {
      await saveTemplates(templates.filter(item => item.id !== id));
      if (activeTemplateId === id) setActiveTemplateId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir o modelo.");
    }
  }

  const filteredTemplates = useMemo(() => templates.filter(template => matchesTemplateQuery(template, templateSearch)), [templateSearch, templates]);

  function applyAwayPreset() {
    changeSource("Afastamentos");
    setFiltersOpen(true);
    setTemplateName("Relatório financeiro de afastamentos");
    setFilterType("afastamento");
    setGroupBy("abs_center");
    setSelectedFields([
      { id: "abs_employee", aggregator: "none" },
      { id: "abs_center", aggregator: "none" },
      { id: "abs_type", aggregator: "none" },
      { id: "abs_days", aggregator: "sum" },
      { id: "abs_hours", aggregator: "sum" },
      { id: "abs_observation", aggregator: "none" }
    ]);
  }

  const groupField = fieldLibrary.find(item => item.id === groupBy) ?? fieldLibrary[0];
  const available = fieldLibrary.filter(field => field.source === source);
  const sourceFields = available.filter(field => normalizeText(field.label).includes(normalizeText(fieldSearch)));
  const events = source === "Afastamentos" || source === "Movimentações";
  const showState = source === "Colaboradores" || source === "Benefícios";
  const typeLabel = events ? "Tipo de movimentação" : "Modalidade";
  const options = (values: string[], current: string) => Array.from(new Set([...values, current].filter(Boolean))).sort((a,b) => a.localeCompare(b,"pt-BR"));
  const typeOptions = options(events ? movements.filter(row => source === "Movimentações" || ["afastamento","atestado","férias"].includes(row.type)).map(row => row.type) : types.map(type => type.name), filterType);
  const applied = [
    { label: "Busca", value: query, reset: setQuery },
    { label: "Centro de Resultado", value: filterCenter, reset: setFilterCenter },
    { label: typeLabel, value: filterType, reset: setFilterType },
    { label: "UF", value: filterState, reset: setFilterState },
    { label: "Benefício", value: filterBenefit, reset: setFilterBenefit }
  ].filter(item => item.value);
  const activeTemplate = templates.find(template => template.id === activeTemplateId);

  return (
    <div className="report-maker-page">
      <div className="page-title compact-title">
        <div>
          <h1>Relatório Maker</h1>
          <p>{selectedCompany.name} · {activeTemplate ? "Base: " + activeTemplate.name : templateName}</p>
        </div>
        <div className="actions">
          <button className="secondary" type="button" onClick={resetBuilder}><InterfaceIcon name="plus" />Novo relatório</button>
          <button className="secondary" type="button" aria-expanded={modelsOpen} onClick={() => setModelsOpen(!modelsOpen)}>Abrir modelo</button>
          {user.role === "ADMIN" && <button className="primary" type="button" onClick={saveTemplate}><InterfaceIcon name="save" />Salvar modelo</button>}
        </div>
      </div>
      <ErrorMessage message={error} />
      <SuccessMessage message={success} />
      {modelsOpen && <section className="panel maker-library">
        <label>Buscar modelo<input value={templateSearch} onChange={event => setTemplateSearch(event.target.value)} placeholder="Nome, campo ou filtro" /></label>
        <button className="secondary" type="button" onClick={applyAwayPreset}>Modelo de afastamentos</button>
        <div className="report-template-list">
          {filteredTemplates.map(template => <div key={template.id} className="report-template-item">
            <div><strong>{template.name}</strong><span>{template.source} · {fieldLibrary.find(field => field.id === template.groupBy)?.label}</span></div>
            <div className="actions">
              <button type="button" className="secondary" onClick={() => loadTemplate(template)}>Abrir</button>
              {user.role === "ADMIN" && <button type="button" className="danger" onClick={() => void deleteTemplate(template.id)}><InterfaceIcon name="trash" />Excluir</button>}
            </div>
          </div>)}
          {!filteredTemplates.length && <Empty>{templateSearch ? "Nenhum modelo encontrado." : "Você ainda não tem modelos salvos."}</Empty>}
        </div>
        <small>Ao abrir um modelo, a competência selecionada na tela é mantida.</small>
      </section>}
      <section className="panel maker-scope">
        <div className="maker-source filter-bar">
          <label>Fonte de dados<select value={source} onChange={event => changeSource(event.target.value as SourceName)}>
            {sourceNames.map(item => <option key={item}>{item}</option>)}
          </select></label>
          <CompetencyPicker value={competency} onChange={setCompetency} />
          <label>Agrupar por<select value={groupBy} onChange={event => setGroupBy(event.target.value)}>{available.map(field => <option key={field.id} value={field.id}>{field.label}</option>)}</select></label>
          <button className="secondary" type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>{filtersOpen ? "Ocultar filtros" : "Filtros"}{applied.length ? " (" + applied.length + ")" : ""}</button>
        </div>
        {filtersOpen && <div className="maker-criteria filter-bar">
          <label>Buscar<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Nome, código ou descrição" /></label>
          <label>Centro de Resultado<select value={filterCenter} onChange={event => setFilterCenter(event.target.value)}><option value="">Todos os CRs</option>
            {filterCenter && !centers.some(c => c.code === filterCenter) && <option>{filterCenter}</option>}
            {centers.map(center => <option key={center.id} value={center.code}>{center.code} — {center.name}</option>)}</select></label>
          <label>{typeLabel}<select value={filterType} onChange={event => setFilterType(event.target.value)}><option value="">{events ? "Todos os tipos" : "Todas as modalidades"}</option>{typeOptions.map(type => <option key={type}>{type}</option>)}</select></label>
          {(showState || filterState) && <label>UF<select value={filterState} onChange={event => setFilterState(event.target.value)}><option value="">Todas as UFs</option>{options(source === "Benefícios" ? benefits.map(row => row.state) : employees.map(row => row.state),filterState).map(state => <option key={state}>{state}</option>)}</select></label>}
          {(source === "Benefícios" || filterBenefit) && <label>Benefício<select value={filterBenefit} onChange={event => setFilterBenefit(event.target.value)}><option value="">Todos os benefícios</option>{options(benefits.map(item => item.benefit_name),filterBenefit).map(name => <option key={name}>{name}</option>)}</select></label>}
        </div>}
        {!!applied.length && <div className="maker-applied">
          {applied.map(item => <button key={item.label} type="button" onClick={() => item.reset("")} aria-label={`Remover filtro ${item.label}: ${item.value}`}>{item.label}: {item.value} ×</button>)}
          <button type="button" onClick={clearFilters}>Limpar filtros</button>
        </div>}
      </section>

      <div className="maker-studio">
        <aside className="panel maker-editor">
          <div className="maker-editor-title"><h2>Colunas</h2>
            <button type="button" className="secondary" aria-expanded={choosing} onClick={() => { setChoosing(!choosing); setFieldSearch(""); }}>{choosing ? "Concluir" : "+ Adicionar"}</button>
          </div>
          {choosing ? <>
            <label>Buscar coluna<input autoFocus value={fieldSearch} onChange={event => setFieldSearch(event.target.value)} placeholder="Digite o nome do campo" /></label>
            <div className="maker-field-list">
              {sourceFields.map(field => {
                const fixed = field.id === groupBy;
                const selected = fixed || outputFields.some(item => item.id === field.id);
                return <button key={field.id} type="button" disabled={fixed} aria-pressed={selected} className={selected ? "selected" : ""} onClick={() => selected ? removeField(field.id) : addField(field.id)}>
                  <span><strong>{field.label}</strong></span><b>{fixed ? "Agrupamento" : selected ? "✓" : "+"}</b>
                </button>;
              })}
              {!sourceFields.length && <Empty>Nenhuma coluna encontrada.</Empty>}
            </div>
          </> : <>
            <div className="maker-fixed"><span>Primeira coluna · agrupamento</span><strong>{groupField.label}</strong></div>
            <div className="maker-lines">
              {outputFields.map((item,index) => {
                const meta = fieldLibrary.find(field => field.id === item.id);
                return <div className="maker-line" key={item.id}>
                  <strong>{meta?.label ?? item.id}</strong>
                  <div className="maker-order-actions">
                    <button type="button" onClick={() => moveField(item.id,-1)} disabled={!index} aria-label={`Mover ${meta?.label} para cima`}>↑</button>
                    <button type="button" onClick={() => moveField(item.id,1)} disabled={index === outputFields.length-1} aria-label={`Mover ${meta?.label} para baixo`}>↓</button>
                    <button type="button" className="maker-remove" onClick={() => removeField(item.id)} aria-label={`Remover ${meta?.label}`}>×</button>
                  </div>
                  <select value={item.aggregator} onChange={event => updateField(item.id,event.target.value as Aggregator)} aria-label={`Agregação de ${meta?.label}`}>{aggregationOptions(meta).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                </div>;
              })}
              {!outputFields.length && <Empty>Use “Adicionar” para incluir valores na prévia.</Empty>}
            </div>
          </>}
        </aside>
        <section className="panel maker-preview-panel">
          <div className="maker-preview-head">
            <div><h2>Prévia do relatório</h2><p>{filteredRows.length} registros · {previewRows.length} linhas · {outputFields.length + 1} colunas</p></div>
            <button className="secondary" type="button" onClick={() => downloadReportCsv(previewRows, groupField, outputFields)} disabled={loading || !previewRows.length}><InterfaceIcon name="download" />Exportar CSV</button>
          </div>
          <div className="table-wrap report-maker-shell">
          {loading && <div className="inline-loading">Carregando dados do relatório...</div>}
          <table>
            <thead>
              <tr>
                <th>{groupField.label}</th>
                {outputFields.map(field => {
                  const meta = fieldLibrary.find(item => item.id === field.id);
                  return <th key={field.id} data-display={meta?.display}>{meta?.label ?? field.id}<small>{aggregationOptions(meta).find(option => option.value === field.aggregator)?.label}</small></th>;
                })}
              </tr>
            </thead>
            <tbody>
              {previewRows.map((row, index) => (
                <tr key={`${String(row.__group ?? index)}-${index}`}>
                  <td><strong>{String(row.__group ?? "-")}</strong></td>
                  {outputFields.map(field => {
                    const meta = fieldLibrary.find(item => item.id === field.id);
                    return <td key={field.id} data-display={meta?.display}>{formatPreviewValue(row[field.id], field.aggregator === "count" ? "number" : meta?.display ?? "text")}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!previewRows.length && !loading && <Empty>Nenhum dado disponível para a combinação escolhida.</Empty>}
          </div>
          <div className="maker-sum"><span>{source === "Colaboradores" ? "Salários e gratificações" : "Total de " + source} · registros filtrados</span><strong>{formatReportTotal(source, reportTotal)}</strong></div>
        </section>
      </div>

      {templateModalOpen && (
        <div className="presentation-modal maker-save" aria-label="Salvar modelo" role="dialog" aria-modal="true" onClick={() => setTemplateModalOpen(false)}>
          <div className="presentation-modal-panel report-template-modal" onClick={event => event.stopPropagation()}>
            <div className="presentation-modal-header">
              <div>
                <h2>Salvar novo modelo</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setTemplateModalOpen(false)} aria-label="Fechar modal">
                ✕
              </button>
            </div>
            <div className="presentation-modal-body report-template-modal-body">
              <ErrorMessage message={error} />
              <label>Nome do modelo<input autoFocus value={templateName} onChange={event => setTemplateName(event.target.value)} /></label>
              <p>{source} · {outputFields.length + 1} colunas · {applied.length} filtros. O modelo será salvo como uma nova cópia.</p>
              <div className="actions report-template-modal-actions">
                <button className="secondary" type="button" onClick={() => setTemplateModalOpen(false)}>Cancelar</button>
                <button className="primary" type="button" onClick={() => void confirmSaveTemplate()}><InterfaceIcon name="check" />Confirmar salvamento</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Summary({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return <div className={`summary-card ${strong ? "strong" : ""}`}><span>{label}</span><strong>{value}</strong></div>;
}

function defaultGroupField(source: SourceName) {
  return sourceDefaults[source][0] ?? "";
}

function defaultAggregator(meta?: FieldMeta): Aggregator {
  return meta?.display === "currency" || meta?.display === "number" ? "sum" : "none";
}

function defaultSelectedFields(source: SourceName): SelectedField[] {
  return sourceDefaults[source].map(id => ({
    id,
    aggregator: defaultAggregator(fieldLibrary.find(field => field.id === id))
  }));
}

function aggregationOptions(meta?: FieldMeta) {
  if (meta?.display === "currency" || meta?.display === "number") {
    return [
      { value: "none" as Aggregator, label: "Sem cálculo" },
      { value: "sum" as Aggregator, label: "Somar" },
      { value: "avg" as Aggregator, label: "Média" },
      { value: "count" as Aggregator, label: "Contar" },
      { value: "min" as Aggregator, label: "Mínimo" },
      { value: "max" as Aggregator, label: "Máximo" },
      { value: "multiply" as Aggregator, label: "Multiplicar" }
    ];
  }
  return [
    { value: "none" as Aggregator, label: "Primeiro valor" },
    { value: "count" as Aggregator, label: "Contar registros" }
  ];
}

function getSourceRows(source: SourceName, employees: DemoEmployee[], movements: DemoMovement[], benefits: DemoBenefitDistribution[], payroll: PayrollRow[], competency: string) {
  switch (source) {
    case "Colaboradores":
      return employees.filter(employee => activeDuring(employee, monthDates(competency).end, monthDates(competency).end)).map(employee => ({
        ...employee,
        full_name: employee.employee.full_name,
        employee_name: employee.employee.full_name,
        center: employee.result_center.code,
        supervisor: employee.supervisor_name,
        salary_base: employee.salary_base,
        gratification: employee.gratification
      }));
    case "Movimentações":
      return movements.filter(item => item.competency === competency).map(item => ({
        ...item,
        center: item.result_center.code
      }));
    case "Benefícios":
      return benefits.map(item => ({
        ...item,
        center: item.result_center.code
      }));
    case "Custo / Folha":
      return payroll.map(item => ({
        ...item,
        center: item.result_center.code
      }));
    case "Afastamentos":
      return movements.filter(item => item.competency === competency && ["afastamento", "atestado", "férias"].includes(item.type)).map(item => ({
        ...item,
        center: item.result_center.code
      }));
    default:
      return [];
  }
}

function applyFilters(row: any, filters: { filterCenter: string; filterState: string; filterType: string; filterBenefit: string; query: string }) {
  const text = `${row.employee_name ?? ""} ${row.employee_code ?? ""} ${row.description ?? ""} ${row.observation ?? ""} ${row.center ?? ""} ${row.state ?? ""}`.toLowerCase();
  const center = row.center ?? row.result_center?.code ?? "";
  return (!filters.filterCenter || center === filters.filterCenter)
    && (!filters.filterState || row.state === filters.filterState)
    && (!filters.filterType || row.employment_type?.name === filters.filterType || row.employment_type === filters.filterType || row.type === filters.filterType)
    && (!filters.filterBenefit || row.benefit_name === filters.filterBenefit)
    && (!filters.query || text.includes(filters.query.toLowerCase()));
}

function buildPreviewRows(rows: any[], groupBy: string, selectedFields: SelectedField[]) {
  const groupField = fieldLibrary.find(item => item.id === groupBy);
  const grouped = rows.reduce<Record<string, any[]>>((acc, row) => {
    const key = String(groupField ? groupField.extractor(row) : row.center ?? row.employee_name ?? "Geral");
    acc[key] = [...(acc[key] ?? []), row];
    return acc;
  }, {});
  return Object.entries(grouped).map(([groupValue, items]) => {
    const result: Record<string, any> = { __group: groupValue };
    selectedFields.forEach(field => {
      const meta = fieldLibrary.find(item => item.id === field.id);
      const values = items
        .map(item => meta?.extractor(item))
        .filter((value): value is string | number => value !== undefined && value !== null);
      result[field.id] = aggregate(values, field.aggregator, meta?.display ?? "text");
    });
    return result;
  });
}

function aggregate(values: (string | number)[], aggregator: Aggregator, display: FieldMeta["display"]) {
  const numbers = values.map(value => Number(value)).filter(value => Number.isFinite(value));
  switch (aggregator) {
    case "count":
      return values.length;
    case "sum":
      return numbers.reduce((acc, value) => acc + value, 0);
    case "avg":
      return numbers.length ? numbers.reduce((acc, value) => acc + value, 0) / numbers.length : 0;
    case "min":
      return numbers.length ? Math.min(...numbers) : 0;
    case "max":
      return numbers.length ? Math.max(...numbers) : 0;
    case "multiply":
      return numbers.length ? numbers.reduce((acc, value) => acc * value, 1) : 0;
    case "none":
    default:
      if (display !== "text") return numbers[0] ?? 0;
      return values.find(value => String(value).trim()) ?? "";
  }
}

function formatPreviewValue(value: unknown, display: FieldMeta["display"]) {
  if (display === "currency") return money.format(Number(value ?? 0));
  if (display === "number") return plainNumber.format(Number(value ?? 0));
  return String(value ?? "-");
}

function calculateReportTotal(source: SourceName, rows: any[]) {
  switch (source) {
    case "Custo / Folha":
      return rows.reduce((acc, row) => acc + Number(row.grand_total ?? 0), 0);
    case "Benefícios":
      return rows.reduce((acc, row) => acc + Number(row.amount ?? 0), 0);
    case "Colaboradores":
      return rows.reduce((acc, row) => acc + Number(row.salary_base ?? 0) + Number(row.gratification ?? 0), 0);
    case "Movimentações":
      return rows.reduce((acc, row) => acc + Number(row.hour_impact ?? 0), 0);
    case "Afastamentos":
      return rows.reduce((acc, row) => acc + Number(row.days ?? 0), 0);
    default:
      return 0;
  }
}

function formatReportTotal(source: SourceName, value: number) {
  if (source === "Afastamentos") return `${plainNumber.format(value)} dias`;
  if (source === "Movimentações") return `${plainNumber.format(value)} horas`;
  return money.format(value);
}

function downloadReportCsv(rows: Record<string, any>[], groupField: FieldMeta, fields: SelectedField[]) {
  const header = [groupField.label, ...fields.map(field => fieldLibrary.find(meta => meta.id === field.id)?.label ?? field.id)];
  const body = rows.map(row => [row.__group, ...fields.map(field => row[field.id])]);
  const csv = [header, ...body].map(columns => columns.map(csvCell).join(";")).join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `relatorio-maker-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function csvCell(value: unknown) {
  const valueAsText = String(value ?? "").replace(/"/g, '""');
  return `"${valueAsText}"`;
}
