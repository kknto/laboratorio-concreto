import { translateStatus } from "../lib/translations";

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase().replace(/[_\s]+/g, "-");
  return <span className={`badge ${normalized}`}>{translateStatus(status)}</span>;
}
