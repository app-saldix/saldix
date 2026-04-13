import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Category } from "../constants/categories";
import { appendAuditEvent } from "./reliability";

const KEY = "@contas_pagar";

export type ContaPagar = {
  id: string;
  descricao: string;
  valor: number;
  pago: boolean;
  vencimento: string; // ISO "YYYY-MM-DD"
  categoria: Category;
  contaId?: string;
};

export async function listarContas(): Promise<ContaPagar[]> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const lista = dados ? (JSON.parse(dados) as any[]) : [];

    const hoje = new Date().toISOString().slice(0, 10);
    return lista.map((c) => ({
      id: String(c.id),
      descricao: String(c.descricao ?? ""),
      valor: Number(c.valor ?? 0),
      pago: Boolean(c.pago),
      vencimento: typeof c.vencimento === "string" ? c.vencimento : hoje,
      categoria: (c.categoria as Category) ?? "Outros",
      contaId: typeof c.contaId === "string" ? c.contaId : undefined,
    })) as ContaPagar[];
  } catch (error) {
    console.log("Erro ao listar contas:", error);
    return [];
  }
}

export async function salvarContas(lista: ContaPagar[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(lista));
    await appendAuditEvent({
      action: "save",
      entity: "contas_pagar",
      summary: `Lista salva com ${lista.length} item(ns)`,
    });
  } catch (error) {
    console.log("Erro ao salvar contas:", error);
  }
}