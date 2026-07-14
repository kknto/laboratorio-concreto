import {
  ClipboardList,
  Database,
  FileCheck2,
  FlaskConical,
  FolderSearch,
  Gauge,
  Package,
  ShieldCheck
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type ModuleName =
  | "Expediente"
  | "Trabajo de campo"
  | "Operacion"
  | "Reportes"
  | "Inventario"
  | "Equipos"
  | "Calidad"
  | "Base de datos";

export type NavigationItem = {
  name: ModuleName;
  icon: LucideIcon;
};

export const DEFAULT_MODULE: ModuleName = "Expediente";

export const NAV_ITEMS: NavigationItem[] = [
  { name: "Expediente", icon: FolderSearch },
  { name: "Trabajo de campo", icon: ClipboardList },
  { name: "Operacion", icon: FlaskConical },
  { name: "Reportes", icon: FileCheck2 },
  { name: "Inventario", icon: Package },
  { name: "Equipos", icon: Gauge },
  { name: "Calidad", icon: ShieldCheck },
  { name: "Base de datos", icon: Database }
];
