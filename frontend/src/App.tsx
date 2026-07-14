import {
  AlertTriangle,
  ClipboardCheck,
  FlaskConical,
  Gauge,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  TestTube2
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  api,
  AuthSession,
  Credentials
} from "./api";
import { DEFAULT_MODULE, NAV_ITEMS } from "./config/navigation";
import { roleSummary } from "./lib/permissions";
import { emptyState } from "./domain/loadState";
import { useAssetActions } from "./hooks/useAssetActions";
import { useFieldWorkActions } from "./hooks/useFieldWorkActions";
import { useLabData } from "./hooks/useLabData";
import { useMasterDataActions } from "./hooks/useMasterDataActions";
import { useOperationActions } from "./hooks/useOperationActions";
import { usePermissions } from "./hooks/usePermissions";
import { useQualityActions } from "./hooks/useQualityActions";
import { useReportActions } from "./hooks/useReportActions";
import { ExpedienteModule } from "./modules/ExpedienteModule";
import { FieldWorkModule } from "./modules/FieldWorkModule";
import { DatabaseModule } from "./modules/DatabaseModule";
import { EquipmentModule } from "./modules/EquipmentModule";
import { InventoryModule } from "./modules/InventoryModule";
import { OperationModule } from "./modules/OperationModule";
import { QualityModule } from "./modules/QualityModule";
import { ReportsModule } from "./modules/ReportsModule";

export function App() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState(DEFAULT_MODULE);
  const [credentials, setCredentials] = useState<AuthSession | null>(null);
  const { data, setData, loadError, setLoadError, refreshData } = useLabData(credentials);
  const [selectedRequestId, setSelectedRequestId] = useState("");
  const [selectedSampleId, setSelectedSampleId] = useState("");
  const [loginForm, setLoginForm] = useState<Credentials>({ username: "", password: "" });
  const [actionBusy, setActionBusy] = useState(false);
  const {
    batchForm,
    setBatchForm,
    discardReasons,
    setDiscardReasons,
    testForms,
    setTestForms,
    handleBatchCreate,
    handleWithdraw,
    handleDiscard,
    handleRecordTest
  } = useOperationActions({
    session: credentials,
    data,
    refreshData,
    setError,
    setNotice,
    setActionBusy
  });
  const {
    clientForm,
    setClientForm,
    projectForm,
    setProjectForm,
    serviceRequestForm,
    setServiceRequestForm,
    sampleForm,
    setSampleForm,
    handleClientCreate,
    handleProjectCreate,
    handleServiceRequestCreate,
    handleSampleCreate
  } = useMasterDataActions({
    session: credentials,
    data,
    refreshData,
    selectBatchSample: (sampleId) =>
      setBatchForm((current) => ({ ...current, sample: String(sampleId) })),
    setError,
    setNotice,
    setActionBusy
  });
  const {
    reportFilters,
    setReportFilters,
    replacementReasons,
    setReplacementReasons,
    handleIssueReport,
    handleCancelAndReplace
  } = useReportActions({
    session: credentials,
    refreshData,
    setError,
    setNotice,
    setActionBusy
  });
  const {
    inventoryItemForm,
    setInventoryItemForm,
    inventoryForm,
    setInventoryForm,
    equipmentForm,
    setEquipmentForm,
    calibrationForm,
    setCalibrationForm,
    handleInventoryMovement,
    handleInventoryItemCreate,
    handleEquipmentCreate,
    handleCalibrationCreate
  } = useAssetActions({
    session: credentials,
    data,
    refreshData,
    setError,
    setNotice,
    setActionBusy
  });
  const {
    nonConformityForm,
    setNonConformityForm,
    editingNonConformityId,
    documentForm,
    setDocumentForm,
    handleNonConformityCreate,
    handleNonConformityEdit,
    cancelNonConformityEdit,
    handleNonConformityClose,
    handleDocumentCreate,
    handleDocumentApprove
  } = useQualityActions({
    session: credentials,
    refreshData,
    setError,
    setNotice,
    setActionBusy
  });

  const permissions = usePermissions(credentials);
  const fieldWork = useFieldWorkActions({
    session: credentials,
    data,
    refreshData,
    setError,
    setNotice
  });

  useEffect(() => {
    setSelectedRequestId((current) => current || String(data.serviceRequests[0]?.id ?? ""));
    setSelectedSampleId((current) => current || String(data.samples[0]?.id ?? ""));
  }, [
    data.samples,
    data.serviceRequests
  ]);

  const displayedError = error ?? loadError;

  const stats = useMemo(() => {
    const d = data.dashboard;
    return [
      { label: "Solicitudes activas", value: d?.active_requests ?? 0, icon: ClipboardCheck },
      { label: "Cilindros a retirar", value: d?.cylinders_due ?? 0, icon: TestTube2 },
      { label: "En espera de ruptura", value: d?.cylinders_waiting_test ?? 0, icon: FlaskConical },
      { label: "Ensayos por revisar", value: d?.tests_pending_review ?? 0, icon: Gauge },
      { label: "Alertas EMA", value: (d?.inventory_alerts ?? 0) + (d?.equipment_without_valid_calibration ?? 0), icon: AlertTriangle }
    ];
  }, [data.dashboard]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const session = await api.login(loginForm);
      setCredentials(session);
      setNotice(`Sesion iniciada como ${session.username}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesion.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLogout() {
    if (credentials) {
      try {
        await api.logout(credentials);
      } catch {
        // La salida local debe completarse aunque el token ya no exista en el servidor.
      }
    }
    setCredentials(null);
    setData(emptyState);
    setLoadError(null);
    setError(null);
    setLoginForm({ username: "", password: "" });
    setNotice("Sesion cerrada.");
  }

  if (!credentials) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <div className="brand login-brand">
            <div className="brand-mark">LC</div>
            <div>
              <h1>Laboratorio de Concreto</h1>
              <span>LIMS auditable</span>
            </div>
          </div>
          <div className="login-heading">
            <span className="eyebrow">Servidor LAN</span>
            <h2>Inicio de sesion</h2>
          </div>
          {displayedError && <div className="alert">{displayedError}</div>}
          {notice && <div className="notice">{notice}</div>}
          <form className="form-grid login-form standalone" onSubmit={handleLogin}>
            <label>
              Usuario
              <input
                value={loginForm.username}
                onChange={(event) => setLoginForm((current) => ({ ...current, username: event.target.value }))}
                autoComplete="username"
                autoFocus
              />
            </label>
            <label>
              Contrasena
              <input
                type="password"
                value={loginForm.password}
                onChange={(event) => setLoginForm((current) => ({ ...current, password: event.target.value }))}
                autoComplete="current-password"
              />
            </label>
            <button className="primary-button wide" disabled={actionBusy || !loginForm.username || !loginForm.password}>
              <LogIn size={17} />
              Entrar
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">LC</div>
          <div>
            <h1>Laboratorio de Concreto</h1>
            <span>LIMS auditable</span>
          </div>
        </div>
        <nav className="module-nav" aria-label="Modulos">
              {NAV_ITEMS.map((module) => {
            const Icon = module.icon;
            return (
              <button
                key={module.name}
                className={activeModule === module.name ? "active" : ""}
                onClick={() => setActiveModule(module.name)}
                title={module.name}
              >
                <Icon size={18} />
                <span>{module.name}</span>
              </button>
            );
          })}
        </nav>
        <a className="admin-link" href="/admin/">
          <ShieldCheck size={18} />
          Administración Django
        </a>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <span className="eyebrow">Servidor LAN</span>
            <h2>{activeModule}</h2>
          </div>
          <div className="topbar-actions">
            <button className="icon-button" onClick={() => refreshData()} disabled={actionBusy} title="Actualizar datos">
              <RefreshCw size={17} />
              Actualizar
            </button>
            {credentials && (
              <button className="icon-button" onClick={handleLogout} title="Cerrar sesion">
                <LogOut size={17} />
                {credentials.username} · {roleSummary(credentials)}
              </button>
            )}
          </div>
        </header>

        {displayedError && <div className="alert">{displayedError}</div>}
        {notice && <div className="notice">{notice}</div>}

        <section className="stats-grid five">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <article className="stat-card" key={stat.label}>
                <Icon size={20} />
                <div>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              </article>
            );
          })}
        </section>

        <section className="content-grid">
          {activeModule === "Expediente" && (
            <ExpedienteModule
              data={data}
              selectedRequestId={selectedRequestId}
              selectedSampleId={selectedSampleId}
              setSelectedRequestId={setSelectedRequestId}
              setSelectedSampleId={setSelectedSampleId}
            />
          )}

          {activeModule === "Operacion" && (
            <OperationModule
              data={data}
              permissions={permissions}
              actionBusy={actionBusy}
              batchForm={batchForm}
              setBatchForm={setBatchForm}
              discardReasons={discardReasons}
              setDiscardReasons={setDiscardReasons}
              testForms={testForms}
              setTestForms={setTestForms}
              onBatchCreate={handleBatchCreate}
              onWithdraw={handleWithdraw}
              onDiscard={handleDiscard}
              onRecordTest={handleRecordTest}
            />
          )}

          {activeModule === "Trabajo de campo" && (
            <FieldWorkModule
              data={data}
              draft={fieldWork.draft}
              setDraft={fieldWork.setDraft}
              selectedId={fieldWork.selectedId}
              setSelectedId={fieldWork.setSelectedId}
              queueCount={fieldWork.queueCount}
              online={fieldWork.online}
              busy={fieldWork.busy}
              canCapture={permissions.canCaptureField}
              canReview={permissions.canReviewField}
              canApprove={permissions.canApprove}
              onSave={fieldWork.saveOrQueue}
              onSync={fieldWork.syncQueue}
              onReset={fieldWork.resetDraft}
              onResidentSign={fieldWork.signResident}
              onWorkflow={fieldWork.runWorkflow}
            />
          )}

          {activeModule === "Reportes" && (
            <ReportsModule
              data={data}
              canApprove={permissions.canApprove}
              actionBusy={actionBusy}
              reportFilters={reportFilters}
              setReportFilters={setReportFilters}
              replacementReasons={replacementReasons}
              setReplacementReasons={setReplacementReasons}
              onIssueReport={handleIssueReport}
              onCancelAndReplace={handleCancelAndReplace}
            />
          )}

          {activeModule === "Equipos" && (
            <EquipmentModule
              data={data}
              canManageEquipment={permissions.canManageEquipment}
              actionBusy={actionBusy}
              equipmentForm={equipmentForm}
              setEquipmentForm={setEquipmentForm}
              calibrationForm={calibrationForm}
              setCalibrationForm={setCalibrationForm}
              onEquipmentCreate={handleEquipmentCreate}
              onCalibrationCreate={handleCalibrationCreate}
            />
          )}

          {activeModule === "Inventario" && (
            <InventoryModule
              data={data}
              canManageInventory={permissions.canManageInventory}
              actionBusy={actionBusy}
              inventoryItemForm={inventoryItemForm}
              setInventoryItemForm={setInventoryItemForm}
              inventoryForm={inventoryForm}
              setInventoryForm={setInventoryForm}
              onInventoryItemCreate={handleInventoryItemCreate}
              onInventoryMovement={handleInventoryMovement}
            />
          )}

          {activeModule === "Calidad" && (
            <QualityModule
              data={data}
              canManageQuality={permissions.canManageQuality}
              canApprove={permissions.canApprove}
              actionBusy={actionBusy}
              nonConformityForm={nonConformityForm}
              setNonConformityForm={setNonConformityForm}
              editingNonConformityId={editingNonConformityId}
              documentForm={documentForm}
              setDocumentForm={setDocumentForm}
              onNonConformitySubmit={handleNonConformityCreate}
              onNonConformityEdit={handleNonConformityEdit}
              onNonConformityCancelEdit={cancelNonConformityEdit}
              onNonConformityClose={handleNonConformityClose}
              onDocumentCreate={handleDocumentCreate}
              onDocumentApprove={handleDocumentApprove}
            />
          )}

          {activeModule === "Base de datos" && (
            <DatabaseModule
              data={data}
              canManageMasterData={permissions.canManageMasterData}
              actionBusy={actionBusy}
              clientForm={clientForm}
              setClientForm={setClientForm}
              projectForm={projectForm}
              setProjectForm={setProjectForm}
              serviceRequestForm={serviceRequestForm}
              setServiceRequestForm={setServiceRequestForm}
              sampleForm={sampleForm}
              setSampleForm={setSampleForm}
              onClientCreate={handleClientCreate}
              onProjectCreate={handleProjectCreate}
              onServiceRequestCreate={handleServiceRequestCreate}
              onSampleCreate={handleSampleCreate}
            />
          )}
        </section>
      </section>
    </main>
  );
}
