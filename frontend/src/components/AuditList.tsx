import type { AuditEntry } from "../api";
import {
  translateAuditAction,
  translateAuditSummary,
  translateObjectType
} from "../lib/translations";
import { EmptyLine } from "./EmptyLine";

export function AuditList({ entries }: { entries: AuditEntry[] }) {
  if (!entries.length) {
    return <EmptyLine text="Sin eventos de auditoria" />;
  }
  return (
    <div className="audit-list">
      {entries.map((entry) => (
        <article key={entry.id}>
          <span>{new Date(entry.created_at).toLocaleString("es-MX")}</span>
          <strong>{translateAuditSummary(entry.summary)}</strong>
          <small>
            {translateObjectType(entry.object_type)} #{entry.object_id} - {translateAuditAction(entry.action)}
          </small>
        </article>
      ))}
    </div>
  );
}
