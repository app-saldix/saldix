import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendAuditEvent } from "./reliability";

const KEY = "@categorias";

export type Categoria = {
  id: string;
  nome: string;
  tipo: "receita" | "despesa";
};

export async function listarCategorias(): Promise<Categoria[]> {
  const dados = await AsyncStorage.getItem(KEY);
  return dados ? JSON.parse(dados) : [];
}

export async function salvarCategorias(lista: Categoria[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(lista));
  await appendAuditEvent({
    action: "save",
    entity: "categorias",
    summary: `Lista salva com ${lista.length} categoria(s)`,
  });
}