import { useCallback, useEffect, useState } from "react";
import { api, type AuthSession } from "../api";
import { emptyState, type LoadState } from "../domain/loadState";

export function useLabData(session: AuthSession | null) {
  const [data, setData] = useState<LoadState>(emptyState);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshData = useCallback(
    async (auth: AuthSession | null = session) => {
      if (!auth) {
        setData(emptyState);
        return;
      }
      setLoadError(null);
      try {
        const [
          dashboard,
          auditPackage,
          cylinders,
          allCylinders,
          awaitingCylinders,
          clients,
          projects,
          serviceRequests,
          fieldSheets,
          samples,
          reports,
          pendingTests,
          compressionTests,
          equipment,
          fieldEquipmentReadiness,
          calibrations,
          inventory,
          nonConformities,
          requirements,
          documents
        ] = await Promise.all([
          api.dashboard(auth),
          api.auditPackage(auth),
          api.dueCylinders(auth),
          api.cylinders(auth),
          api.awaitingTestCylinders(auth),
          api.clients(auth),
          api.projects(auth),
          api.serviceRequests(auth),
          api.fieldSheets(auth),
          api.samples(auth),
          api.reports(auth),
          api.pendingReviewTests(auth),
          api.compressionTests(auth),
          api.equipment(auth),
          api.fieldEquipmentReadiness(auth),
          api.calibrations(auth),
          api.inventory(auth),
          api.nonConformities(auth),
          api.requirements(auth),
          api.documents(auth)
        ]);
        setData({
          dashboard,
          auditPackage,
          cylinders,
          allCylinders,
          awaitingCylinders,
          clients,
          projects,
          serviceRequests,
          fieldSheets,
          samples,
          reports,
          pendingTests,
          compressionTests,
          equipment,
          fieldEquipmentReadiness,
          calibrations,
          inventory,
          nonConformities,
          requirements,
          documents
        });
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "No se pudieron cargar los datos.");
      }
    },
    [session]
  );

  useEffect(() => {
    if (session) {
      refreshData(session);
    } else {
      setData(emptyState);
    }
  }, [session, refreshData]);

  return {
    data,
    setData,
    loadError,
    setLoadError,
    refreshData
  };
}
