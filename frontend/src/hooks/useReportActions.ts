import { useState, type Dispatch, type SetStateAction } from "react";
import { api, type AuthSession, type CompressionTest, type Report } from "../api";
import { defaultReportFilters, type ReportFilters } from "../domain/forms";

type ReportActionsOptions = {
  session: AuthSession | null;
  refreshData: () => Promise<void>;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setActionBusy: Dispatch<SetStateAction<boolean>>;
};

export function useReportActions({
  session,
  refreshData,
  setError,
  setNotice,
  setActionBusy
}: ReportActionsOptions) {
  const [reportFilters, setReportFilters] = useState<ReportFilters>(defaultReportFilters);
  const [replacementReasons, setReplacementReasons] = useState<Record<number, string>>({});

  async function handleIssueReport(test: CompressionTest) {
    if (!session) {
      setError("Inicia sesion para aprobar ensayos y emitir reportes.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const report = await api.createAndIssueReport(test.id, session);
      setNotice(`Reporte ${report.folio} emitido para ${test.cylinder_label || test.cylinder_code}.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo emitir el reporte.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCancelAndReplace(report: Report) {
    if (!session) {
      setError("Inicia sesion para sustituir reportes.");
      return;
    }
    const reason = replacementReasons[report.id]?.trim();
    if (!reason) {
      setError("Captura el motivo de sustitucion del reporte.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const replacement = await api.cancelAndReplaceReport(report.id, reason, session);
      setReplacementReasons((current) => ({ ...current, [report.id]: "" }));
      setNotice(`Reporte ${report.folio} cancelado. Sustitucion emitida: ${replacement.folio}.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo sustituir el reporte.");
    } finally {
      setActionBusy(false);
    }
  }

  return {
    reportFilters,
    setReportFilters,
    replacementReasons,
    setReplacementReasons,
    handleIssueReport,
    handleCancelAndReplace
  };
}
