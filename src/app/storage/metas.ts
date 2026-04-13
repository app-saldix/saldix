import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendAuditEvent } from "./reliability";

const KEY = "@metas_mensais";
const KEY_RESERVA = "@meta_reserva";

export type MetasMensais = Record<string, { metaDespesa: number }>;

export function monthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function getMetaDespesa(keyMes: string): Promise<number | null> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const obj: MetasMensais = dados ? JSON.parse(dados) : {};
    const meta = obj[keyMes]?.metaDespesa;
    return typeof meta === "number" ? meta : null;
  } catch (e) {
    console.log("Erro ao ler metas:", e);
    return null;
  }
}

export async function setMetaDespesa(keyMes: string, metaDespesa: number): Promise<void> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const obj: MetasMensais = dados ? JSON.parse(dados) : {};
    obj[keyMes] = { metaDespesa };
    await AsyncStorage.setItem(KEY, JSON.stringify(obj));
    await appendAuditEvent({
      action: "save",
      entity: "metas_mensais",
      summary: `Meta de despesa atualizada para ${keyMes}`,
    });
  } catch (e) {
    console.log("Erro ao salvar metas:", e);
  }
}

export async function getMetaReserva(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY_RESERVA);
    if (raw == null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch (e) {
    console.log("Erro ao ler meta de reserva:", e);
    return null;
  }
}

export async function setMetaReserva(valor: number): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY_RESERVA, String(Number(valor || 0)));
    await appendAuditEvent({
      action: "save",
      entity: "meta_reserva",
      summary: "Meta de reserva atualizada",
    });
  } catch (e) {
    console.log("Erro ao salvar meta de reserva:", e);
  }
}