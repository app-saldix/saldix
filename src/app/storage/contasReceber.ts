import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Category } from "../constants/categories";
import { appendAuditEvent } from "./reliability";

const KEY = "@contas_receber";

export type ContaReceber = {
  id: string;
  descricao: string;
  valor: number;
  recebido: boolean;
  dataPrevista: string; // ISO "YYYY-MM-DD"
  categoria: Category;
  contaId?: string;
};

export async function listarContasReceber(): Promise<ContaReceber[]> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const lista = dados ? (JSON.parse(dados) as any[]) : [];

    const hoje = new Date().toISOString().slice(0, 10);
    return lista.map((c) => ({
      id: String(c.id),
      descricao: String(c.descricao ?? ""),
      valor: Number(c.valor ?? 0),
      recebido: Boolean(c.recebido),
      dataPrevista: typeof c.dataPrevista === "string" ? c.dataPrevista : hoje,
      categoria: (c.categoria as Category) ?? "Outros",
      contaId: typeof c.contaId === "string" ? c.contaId : undefined,
    })) as ContaReceber[];
  } catch (error) {
    console.log("Erro ao listar contas a receber:", error);
    return [];
  }
}

export async function salvarContasReceber(lista: ContaReceber[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(lista));
    await appendAuditEvent({
      action: "save",
      entity: "contas_receber",
      summary: `Lista salva com ${lista.length} item(ns)`,
    });
  } catch (error) {
    console.log("Erro ao salvar contas a receber:", error);
  }
}