import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendAuditEvent } from "./reliability";

const KEY = "@cartoes";

export type Cartao = {
  id: string;
  nome: string;
  banco: string;
  ultimos4: string;
  limite: number;
  diaVencimento: number;
  melhorDiaCompra: number;
};

export async function listarCartoes(): Promise<Cartao[]> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const lista = dados ? (JSON.parse(dados) as any[]) : [];

    return lista.map((c) => ({
      id: String(c.id),
      nome: String(c.nome ?? ""),
      banco: String(c.banco ?? ""),
      ultimos4: String(c.ultimos4 ?? "").replace(/\D/g, "").slice(-4),
      limite: Number(c.limite ?? 0),
      diaVencimento: Number(c.diaVencimento ?? 1),
      melhorDiaCompra: Number(c.melhorDiaCompra ?? 1),
    }));
  } catch (error) {
    console.log("Erro ao listar cartoes:", error);
    return [];
  }
}

export async function salvarCartoes(lista: Cartao[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(lista));
    await appendAuditEvent({
      action: "save",
      entity: "cartoes",
      summary: `Lista salva com ${lista.length} cartao(oes)`,
    });
  } catch (error) {
    console.log("Erro ao salvar cartoes:", error);
  }
}