import AsyncStorage from "@react-native-async-storage/async-storage";
import { appendAuditEvent } from "./reliability";

const KEY = "@compras_cartao";

export type CompraCartao = {
  id: string;
  cartaoId: string;
  descricao: string;
  valorTotal: number;
  parcelaAtual: number;
  totalParcelas: number;
  valorParcela: number;
  dataCompra: string;
  vencimento?: string;
  mesReferencia: string;
  pago?: boolean;
  valorPago?: number;
  paymentLogs?: Array<{
    id: string;
    valor: number;
    contaId: string;
    data: string;
  }>;
};

export async function listarCompras(): Promise<CompraCartao[]> {
  try {
    const dados = await AsyncStorage.getItem(KEY);
    const lista = dados ? JSON.parse(dados) : [];

    return lista.map((item: CompraCartao) => ({
      ...item,
      vencimento: typeof item.vencimento === "string" ? item.vencimento : undefined,
      valorPago: Number(item.valorPago || 0),
      paymentLogs: Array.isArray(item.paymentLogs)
        ? item.paymentLogs
            .map((log) => ({
              id: String(log.id),
              valor: Number(log.valor || 0),
              contaId: String(log.contaId || ""),
              data: String(log.data || ""),
            }))
            .filter((log) => !!log.id && !!log.contaId && log.valor > 0)
        : [],
      pago: Number(item.valorPago || 0) >= Number(item.valorParcela || 0) ? true : item.pago ?? false,
    }));
  } catch (e) {
    console.log("Erro ao listar compras:", e);
    return [];
  }
}

export async function salvarCompras(lista: CompraCartao[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(lista));
    await appendAuditEvent({
      action: "save",
      entity: "compras_cartao",
      summary: `Lista salva com ${lista.length} compra(s)`,
    });
  } catch (e) {
    console.log("Erro ao salvar compras:", e);
  }
}
