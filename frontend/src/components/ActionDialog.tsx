import { useEffect, useState } from "react";

type Props = {
  open: boolean;
  title: string;
  description: string;
  fieldLabel: string;
  secret?: boolean;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (value: string) => void;
};

export function ActionDialog({
  open,
  title,
  description,
  fieldLabel,
  secret = false,
  confirmLabel,
  busy = false,
  onCancel,
  onConfirm
}: Props) {
  const [value, setValue] = useState("");

  useEffect(() => {
    if (open) setValue("");
  }, [open]);

  if (!open) return null;

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onCancel}>
      <section className="action-dialog" role="dialog" aria-modal="true" aria-labelledby="action-dialog-title" onMouseDown={(event) => event.stopPropagation()}>
        <h3 id="action-dialog-title">{title}</h3>
        <p>{description}</p>
        <label>
          {fieldLabel}
          {secret ? (
            <input type="password" autoFocus autoComplete="current-password" value={value} onChange={(event) => setValue(event.target.value)} />
          ) : (
            <textarea autoFocus value={value} onChange={(event) => setValue(event.target.value)} />
          )}
        </label>
        <div className="dialog-actions">
          <button className="icon-button" type="button" disabled={busy} onClick={onCancel}>Cancelar</button>
          <button className="primary-button" type="button" disabled={busy || !value.trim()} onClick={() => onConfirm(value.trim())}>
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
