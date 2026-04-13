import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendAuditEvent } from "./reliability";

const KEY = "@orcamento_categorias";

export type OrcamentosPorMes = Record<string, Record<string, number>>;

async function readAll(): Promise<OrcamentosPorMes> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as OrcamentosPorMes) : {};
  } catch {
    return {};
  }
}

export async function getOrcamentosMes(mes: string): Promise<Record<string, number>> {
  const all = await readAll();
  const current = all[mes];
  if (!current || typeof current !== "object") return {};

  const normalized: Record<string, number> = {};
  for (const [cat, value] of Object.entries(current)) {
    const num = Number(value || 0);
    if (num > 0) normalized[cat] = num;
  }
  return normalized;
}

export async function salvarOrcamentosMes(mes: string, valores: Record<string, number>): Promise<void> {
  const all = await readAll();

  const limpo: Record<string, number> = {};
  for (const [cat, value] of Object.entries(valores)) {
    const num = Number(value || 0);
    if (num > 0) limpo[cat] = num;
  }

  all[mes] = limpo;
  await AsyncStorage.setItem(KEY, JSON.stringify(all));
  await appendAuditEvent({
    action: "save",
    entity: "orcamento_categorias",
    summary: `Orcamentos atualizados para ${mes}`,
  });
}