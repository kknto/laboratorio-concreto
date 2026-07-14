import type { Dispatch, SetStateAction } from "react";
import type { BatchForm } from "../domain/forms";

export function NumberField({
  label,
  field,
  value,
  setBatchForm
}: {
  label: string;
  field: keyof BatchForm;
  value: string;
  setBatchForm: Dispatch<SetStateAction<BatchForm>>;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min="1"
        value={value}
        onChange={(event) => setBatchForm((current) => ({ ...current, [field]: event.target.value }))}
      />
    </label>
  );
}
