import { DisplayedMonth, HeaderMonth } from "./CompetencyPicker";
import { InterfaceIcon } from "./InterfaceIcon";
import { ReactNode, useEffect, useState } from "react";
import { api, IS_DEMO_MODE } from "../api";
import { useDemoScope } from "../context/DemoScope";
import { User } from "../types";
import { DemoAlert } from "../mocks/demoTypes";
import nexoLogoMark from "../assets/nexo-logo-mark.png";
import { NetworkChat } from "./NetworkChat";

export type Page =
  | "dashboard"
  | "alerts"
  | "audit"
  | "employees"
  | "movements"
  | "vacations"
  | "launches"
  | "mei-contracts"
  | "benefits"
  | "payroll"
  | "companies"
  | "indicators"
  | "report-maker"
  | "reports"
  | "import"
  | "backup"
  | "closing"
  | "settings"
  | "centers"
  | "types";

interface Props {
  user: User;
  token: string;
  page: Page;
  onPage: (page: Page) => void;
  onRefresh: () => void;
  onLogout: () => void;
  children: ReactNode;
  localMode?: boolean;
  updateStatus?: NexoUpdateStatus | null;
  onCheckUpdate?: () => void;
  onInstallUpdate?: () => void;
}

const menu: { page: Page; label: string; adminOnly?: boolean }[] = [
  { page: "dashboard", label: "Dashboard" },
  { page: "employees", label: "Colaboradores" },
  { page: "vacations", label: "Férias consultivas" },
  { page: "movements", label: "Movimentações" },
  { page: "launches", label: "Lançamentos" },
  { page: "mei-contracts", label: "Contratos MEI" },
  { page: "benefits", label: "Benefícios" },
  { page: "payroll", label: "Custo / Folha" },
  { page: "indicators", label: "Indicadores" },
  { page: "report-maker", label: "Relatório Maker" },
  { page: "reports", label: "Relatórios" },
  { page: "closing", label: "Fechamento" },
  { page: "alerts", label: "Alertas" },
  { page: "audit", label: "Auditoria" },
  { page: "settings", label: "Ajustes do sistema", adminOnly: true }
];

export function Layout({ user, token, page, onPage, onRefresh, onLogout, children, localMode = IS_DEMO_MODE, updateStatus, onCheckUpdate, onInstallUpdate }: Props) {
  const [dark, setDark] = useState(localStorage.getItem("theme") === "dark");
  const [alerts, setAlerts] = useState<DemoAlert[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [companySwitching, setCompanySwitching] = useState(false);
  const { companies, selectedCompany, selectedCompanyId, setSelectedCompanyId } = useDemoScope();

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    let active = true;
    const loadAlerts = async () => {
      try {
        const response = await api<DemoAlert[]>("/demo/alerts", {}, token);
        if (active) setAlerts(response);
      } catch {
        if (active) setAlerts([]);
      }
    };
    void loadAlerts();
    const timer = window.setInterval(() => { void loadAlerts(); }, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selectedCompany.id, token]);

  useEffect(() => {
    if (!companySwitching) return;
    const timer = window.setTimeout(() => setCompanySwitching(false), 600);
    return () => window.clearTimeout(timer);
  }, [companySwitching, selectedCompanyId]);

  function changeCompany(companyId: number) {
    if (companyId === selectedCompanyId) return;
    setNotificationsOpen(false);
    setCompanySwitching(true);
    setSelectedCompanyId(companyId);
  }

  function openAlert(alert: DemoAlert) {
    setNotificationsOpen(false);
    if (alert.type.includes("Contrato") && alert.target_id) localStorage.setItem("nexo:mei-contract-target-id", String(alert.target_id));
    onPage(alert.type === "Ajuste pendente" ? "movements" : alert.type.includes("Contrato") ? "mei-contracts" : "employees");
  }

  const [displayedMonth, setDisplayedMonth] = useState("");
  const installedVersion = updateStatus?.currentVersion || updateStatus?.version || "";
  const updateLabel = updateStatus?.state === "checking"
    ? "Verificando atualização..."
    : updateStatus?.state === "available"
      ? "Atualização encontrada"
      : updateStatus?.state === "downloading"
        ? `Baixando ${updateStatus.percent ?? 0}%`
        : updateStatus?.state === "ready"
          ? `Instalar v${updateStatus.version || "nova versão"}`
          : updateStatus?.state === "error"
            ? "Falha ao atualizar"
            : installedVersion
              ? `v${installedVersion} • atualizado`
              : "Verificar atualização";

  function handleUpdateClick() {
    if (updateStatus?.state === "ready") onInstallUpdate?.();
    else onCheckUpdate?.();
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-logo-mark" src={nexoLogoMark} alt="Nexo" />
          <div><strong>Nexo</strong><span>Custos & Pessoas</span></div>
        </div>
        <nav aria-label="Módulos">
          {menu.filter(item => !item.adminOnly || user.role === "ADMIN").map(item => (
            <button
              key={item.page}
              data-module={item.page}
              aria-current={page === item.page ? "page" : undefined}
              className={page === item.page ? "active" : ""}
              onClick={() => onPage(item.page)}
            >
              <span className="menu-icon"><InterfaceIcon name={item.page} /></span>{item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => setDark(!dark)}><span className="menu-icon"><InterfaceIcon name="theme" /></span>Tema</button>
          <button onClick={onLogout}><span className="menu-icon"><InterfaceIcon name="logout" /></span>Sair</button>
        </div>
      </aside>
      <main className="main">
        <header>
          {localMode && <span className="demo-pill">Modo local<span> sem servidor</span></span>}
          <select
            className="company-switch"
            value={selectedCompanyId}
            onChange={event => changeCompany(Number(event.target.value))}
            disabled={companySwitching}
            aria-label="Selecionar empresa"
          >
            {companies.filter(company => company.id === 0 || company.active).map(company => (
              <option key={company.id} value={company.id}>
                {company.id === 0 ? "Todas as empresas" : `${company.code} - ${company.name}${company.is_primary ? " (principal)" : ""}${company.active ? "" : " (inativa)"}`}
              </option>
            ))}
          </select>
          <HeaderMonth selected={displayedMonth} />
          <div className="notification-menu">
            <button type="button" className="notification-button" onClick={() => setNotificationsOpen(value => !value)} aria-label="Abrir notificações" aria-expanded={notificationsOpen}>
              <InterfaceIcon name="alerts" />{alerts.length > 0 && <b>{Math.min(alerts.length, 99)}</b>}
            </button>
            {notificationsOpen && <div className="notification-popover">
              <strong>Alertas em aberto</strong>
              {!alerts.length && <p>Nenhum alerta pendente.</p>}
              {alerts.slice(0, 5).map(alert => <button key={alert.id} type="button" onClick={() => openAlert(alert)}>
                <span className={alert.severity === "Alta" ? "severity-pill severity-high" : alert.severity === "Média" ? "severity-pill severity-medium" : "severity-pill severity-low"}>{alert.severity}</span>
                <span>{alert.message}</span>
              </button>)}
              {alerts.length > 5 && <button className="notification-more" type="button" onClick={() => { setNotificationsOpen(false); onPage("alerts"); }}>Ver mais alertas</button>}
            </div>}
          </div>
          <button
            type="button"
            className={`update-status-button update-status-${updateStatus?.state || "idle"}`}
            onClick={handleUpdateClick}
            title={updateStatus?.message || "Verificar se existe uma nova versão"}
            aria-label={updateLabel}
          >
            <InterfaceIcon name="update" />{updateLabel}
          </button>
          <button type="button" className="refresh-button" onClick={onRefresh} aria-label="Atualizar dados desta tela" title="Atualizar dados desta tela"><InterfaceIcon name="refresh" /></button>
          <div className="account">
            <span className="eyebrow">{localMode ? "Operação local" : "Sistema conectado"}</span>
            <strong>{user.full_name}</strong>
            <small>{selectedCompany.id === 0 ? "Todas as empresas" : `${selectedCompany.code} - ${selectedCompany.kind.toLowerCase()} • ${selectedCompany.group}`}</small>
          </div>
          <span className="role">{user.role === "ADMIN" ? "Administrador" : "Consultor"}</span>
        </header>
        <div className="content" data-page={page} key={selectedCompanyId}>
          <DisplayedMonth.Provider value={setDisplayedMonth}>{children}</DisplayedMonth.Provider>
          {companySwitching && <div className="company-loading" role="status" aria-live="polite"><span className="company-loading-spinner" />Carregando dados da empresa...</div>}
        </div>
      </main>
      {!localMode && <NetworkChat currentUser={user} token={token} />}
    </div>
  );
}
