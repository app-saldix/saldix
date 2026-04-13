import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendAuditEvent } from "./reliability";

const KEY = "@contas_bancarias";

export type ContaBancaria = {
  id: string;
  nome: string;
  saldoInicial: number;
};

export async function listarContasBancarias(): Promise<ContaBancaria[]> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const lista = dados ? (JSON.parse(dados) as any[]) : [];
    return lista.map((c) => ({
      id: String(c.id),
      nome: String(c.nome ?? ""),
      saldoInicial: Number(c.saldoInicial ?? 0),
    }));
  } catch (error) {
    console.log("Erro ao listar contas bancarias:", error);
    return [];
  }
}

export async function salvarContasBancarias(lista: ContaBancaria[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(lista));
    await appendAuditEvent({
      action: "save",
      entity: "contas_bancarias",
      summary: `Lista salva com ${lista.length} conta(s)`,
    });
  } catch (error) {
    console.log("Erro ao salvar contas bancarias:", error);
  }
}
