import { Archive, Package, Plus } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import { StatusBadge } from "../components/StatusBadge";
import type { InventoryItemForm, InventoryMovementForm } from "../domain/forms";
import type { LoadState } from "../domain/loadState";

type InventoryModuleProps = {
  data: LoadState;
  canManageInventory: boolean;
  actionBusy: boolean;
  inventoryItemForm: InventoryItemForm;
  setInventoryItemForm: Dispatch<SetStateAction<InventoryItemForm>>;
  inventoryForm: InventoryMovementForm;
  setInventoryForm: Dispatch<SetStateAction<InventoryMovementForm>>;
  onInventoryItemCreate: (event: FormEvent) => void;
  onInventoryMovement: (event: FormEvent) => void;
};

export function InventoryModule({
  data,
  canManageInventory,
  actionBusy,
  inventoryItemForm,
  setInventoryItemForm,
  inventoryForm,
  setInventoryForm,
  onInventoryItemCreate,
  onInventoryMovement
}: InventoryModuleProps) {
  return (
    <>
      <RestrictedNotice
        show={!canManageInventory}
        text="Consulta habilitada; alta y movimientos de inventario restringidos por rol."
      />
      <Panel title="Alta de item" icon={<Plus size={18} />}>
        <form className="form-grid" onSubmit={onInventoryItemCreate}>
          <label>
            Codigo
            <input
              value={inventoryItemForm.code}
              onChange={(event) => setInventoryItemForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Nombre
            <input
              value={inventoryItemForm.name}
              onChange={(event) => setInventoryItemForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
          <label>
            Categoria
            <input
              value={inventoryItemForm.category}
              onChange={(event) =>
                setInventoryItemForm((current) => ({ ...current, category: event.target.value }))
              }
            />
          </label>
          <label>
            Unidad
            <input
              value={inventoryItemForm.unit}
              onChange={(event) => setInventoryItemForm((current) => ({ ...current, unit: event.target.value }))}
            />
          </label>
          <label>
            Minimo
            <input
              value={inventoryItemForm.minimum_quantity}
              onChange={(event) =>
                setInventoryItemForm((current) => ({ ...current, minimum_quantity: event.target.value }))
              }
              inputMode="decimal"
            />
          </label>
          <label>
            Proveedor
            <input
              value={inventoryItemForm.supplier}
              onChange={(event) =>
                setInventoryItemForm((current) => ({ ...current, supplier: event.target.value }))
              }
            />
          </label>
          <label className="wide">
            Lote
            <input
              value={inventoryItemForm.lot_number}
              onChange={(event) =>
                setInventoryItemForm((current) => ({ ...current, lot_number: event.target.value }))
              }
            />
          </label>
          <button
            className="primary-button wide"
            disabled={
              actionBusy ||
              !canManageInventory ||
              !inventoryItemForm.code ||
              !inventoryItemForm.name ||
              !inventoryItemForm.category
            }
          >
            Registrar item
          </button>
        </form>
      </Panel>

      <Panel title="Movimiento de inventario" icon={<Archive size={18} />}>
        <form className="form-grid inventory-form" onSubmit={onInventoryMovement}>
          <label className="wide">
            Item
            <select
              value={inventoryForm.item}
              onChange={(event) => setInventoryForm((current) => ({ ...current, item: event.target.value }))}
              disabled={actionBusy || !canManageInventory}
            >
              <option value="">Seleccionar item</option>
              {data.inventory.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} - {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Movimiento
            <select
              value={inventoryForm.movement_type}
              onChange={(event) =>
                setInventoryForm((current) => ({
                  ...current,
                  movement_type: event.target.value as InventoryMovementForm["movement_type"]
                }))
              }
              disabled={actionBusy || !canManageInventory}
            >
              <option value="in">Entrada</option>
              <option value="out">Salida</option>
              <option value="adjustment">Ajuste</option>
            </select>
          </label>
          <label>
            Cantidad
            <input
              value={inventoryForm.quantity}
              onChange={(event) =>
                setInventoryForm((current) => ({ ...current, quantity: event.target.value }))
              }
              disabled={actionBusy || !canManageInventory}
              inputMode="decimal"
            />
          </label>
          <label className="wide">
            Motivo
            <input
              value={inventoryForm.reason}
              onChange={(event) => setInventoryForm((current) => ({ ...current, reason: event.target.value }))}
              disabled={actionBusy || !canManageInventory}
            />
          </label>
          <button
            className="primary-button wide"
            disabled={actionBusy || !canManageInventory || !inventoryForm.item}
          >
            Registrar movimiento
          </button>
        </form>
      </Panel>

      <Panel title="Existencias" icon={<Package size={18} />}>
        <div className="inventory-list">
          {data.inventory.slice(0, 8).map((item) => (
            <article className="inventory-item" key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <span>
                  {item.code} - {item.category}
                </span>
              </div>
              <div className="quantity">
                <strong>{item.current_quantity}</strong>
                <span>{item.unit}</span>
              </div>
              {item.below_minimum && <StatusBadge status="minimo" />}
            </article>
          ))}
          {!data.inventory.length && <EmptyLine text="Sin inventario registrado" />}
        </div>
      </Panel>
    </>
  );
}
