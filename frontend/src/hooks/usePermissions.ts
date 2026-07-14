import { useMemo } from "react";
import type { AuthSession } from "../api";
import {
  APPROVER_ROLES,
  BATCH_CREATE_ROLES,
  FIELD_CAPTURE_ROLES,
  FIELD_REVIEW_ROLES,
  INVENTORY_MOVEMENT_ROLES,
  LAB_OPERATION_ROLES,
  MASTER_DATA_ROLES,
  QUALITY_ROLES,
  hasAnyRole
} from "../lib/permissions";

export function usePermissions(session: AuthSession | null) {
  return useMemo(
    () => ({
      canApprove: hasAnyRole(session, APPROVER_ROLES),
      canManageQuality: hasAnyRole(session, QUALITY_ROLES),
      canManageMasterData: hasAnyRole(session, MASTER_DATA_ROLES),
      canBatchCreateCylinders: hasAnyRole(session, BATCH_CREATE_ROLES),
      canOperateLab: hasAnyRole(session, LAB_OPERATION_ROLES),
      canManageInventory: hasAnyRole(session, INVENTORY_MOVEMENT_ROLES),
      canManageEquipment: hasAnyRole(session, QUALITY_ROLES),
      canCaptureField: hasAnyRole(session, FIELD_CAPTURE_ROLES),
      canReviewField: hasAnyRole(session, FIELD_REVIEW_ROLES)
    }),
    [session]
  );
}
