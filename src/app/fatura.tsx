import { Picker } from "@react-native-picker/picker";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

import { currencyInputToNumber, formatCurrencyInput, numberToCurrencyInput } from "./constants/format";
import { AppUI } from "./constants/ui";
import { listarCartoes, type Cartao } from "./storage/cartoes";
import { listarCompras, salvarCompras, type CompraCartao } from "./storage/comprasCartao";
import { listarContasBancarias, type ContaBancaria } from "./storage/contasBancarias";
import { listarContas, salvarContas, type ContaPagar } from "./storage/contasPagar";

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function addMonths(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKey(d);
}

function formatMonthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const names = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  return `${names[m - 1]} / ${y}`;
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatBR(dataISO: string) {
  const [y, m, d] = String(dataISO || "").split("-");
  if (!y || !m || !d) return String(dataISO || "-");
  return `${d}/${m}/${y}`;
}

function vencimentoPorMesReferencia(mesReferencia: string, diaVencimento: number) {
  const [yRaw, mRaw] = String(mesReferencia || "").split("-").map(Number);
  if (!Number.isFinite(yRaw) || !Number.isFinite(mRaw)) return "";

  const dia = Math.min(31, Math.max(1, Number(diaVencimento || 1)));
  const ultimoDia = new Date(yRaw, mRaw, 0).getDate();
  const venc = Math.min(dia, ultimoDia);
  return `${yRaw}-${String(mRaw).padStart(2, "0")}-${String(venc).padStart(2, "0")}`;
}

function getValorPago(item: CompraCartao) {
  return Math.min(Number(item.valorPago || 0), Number(item.valorParcela || 0));
}

function getValorRestante(item: CompraCartao) {
  return Math.max(0, Number(item.valorParcela || 0) - getValorPago(item));
}

export default function Fatura() {
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams() as { cartaoId?: string; mes?: string };

  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([]);
  const [compras, setCompras] = useState<CompraCartao[]>([]);
  const [mes, setMes] = useState(params.mes || monthKey(new Date()));
  const [partialOpen, setPartialOpen] = useState(false);
  const [partialId, setPartialId] = useState("");
  const [partialValor, setPartialValor] = useState("");
  const [partialContaId, setPartialContaId] = useState("");
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceValor, setInvoiceValor] = useState("");
  const [invoiceContaId, setInvoiceContaId] = useState("");

  const carregar = useCallback(async () => {
    const [listaCartoes, listaContas, listaCompras] = await Promise.all([
      listarCartoes(),
      listarContasBancarias(),
      listarCompras(),
    ]);
    setCartoes(listaCartoes);
    setContasBancarias(listaContas);
    setCompras(listaCompras);
    if (listaContas.length > 0) {
      setPartialContaId((current) => current || listaContas[0].id);
      setInvoiceContaId((current) => current || listaContas[0].id);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  const cartaoAtual = useMemo(
    () => cartoes.find((c) => c.id === params.cartaoId) || null,
    [cartoes, params.cartaoId]
  );

  const itensMes = useMemo(() => {
    return compras
      .filter((c) => (!params.cartaoId || c.cartaoId === params.cartaoId) && c.mesReferencia === mes)
      .sort((a, b) => String(a.descricao).localeCompare(String(b.descricao)));
  }, [compras, mes, params.cartaoId]);

  const totalMes = useMemo(
    () => itensMes.reduce((sum, item) => sum + Number(item.valorParcela || 0), 0),
    [itensMes]
  );

  const totalPago = useMemo(
    () => itensMes.reduce((sum, item) => sum + getValorPago(item), 0),
    [itensMes]
  );

  const totalPendente = useMemo(
    () => itensMes.reduce((sum, item) => sum + getValorRestante(item), 0),
    [itensMes]
  );

  const cartoesMap = useMemo(() => {
    const map: Record<string, Cartao> = {};
    for (const c of cartoes) map[c.id] = c;
    return map;
  }, [cartoes]);

  const contasMap = useMemo(() => {
    const map: Record<string, ContaBancaria> = {};
    for (const conta of contasBancarias) map[conta.id] = conta;
    return map;
  }, [contasBancarias]);

  function getCartaoLabel(cartaoId?: string) {
    const cartao = cartaoId ? cartoesMap[cartaoId] : undefined;
    if (!cartao) return "Cartão";
    const base = [cartao.banco, cartao.nome].filter(Boolean).join(" - ");
    return `${base}${cartao.ultimos4 ? ` **** ${cartao.ultimos4}` : ""}`.trim();
  }

  async function removerPagamentosRelacionados(logs: CompraCartao["paymentLogs"]) {
    if (!logs?.length) return;
    const ids = new Set(logs.map((log) => log.id));
    const despesas = await listarContas();
    const novaLista = despesas.filter((item) => !ids.has(item.id));
    await salvarContas(novaLista);
  }

  async function registrarPagamentoEmDespesa(item: CompraCartao, valor: number, contaId: string) {
    const despesas = await listarContas();
    const hoje = new Date().toISOString().slice(0, 10);
    const id = `fat-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const descricao = `Pagamento fatura ${getCartaoLabel(item.cartaoId)} - ${item.descricao} (${item.parcelaAtual}/${item.totalParcelas})`;
    const novaDespesa: ContaPagar = {
      id,
      descricao,
      valor,
      pago: true,
      vencimento: hoje,
      categoria: "Cartão de Crédito" as any,
      contaId,
    };
    await salvarContas([...despesas, novaDespesa]);
    return { id, valor, contaId, data: hoje };
  }

  async function togglePago(id: string) {
    const lista = await listarCompras();
    const alvo = lista.find((item) => item.id === id);
    if (!alvo) return;

    if (getValorRestante(alvo) > 0) {
      abrirPagamentoParcial(alvo, true);
      return;
    }

    await removerPagamentosRelacionados(alvo.paymentLogs);
    const nova = lista.map((item) =>
      item.id === id
        ? {
            ...item,
            valorPago: 0,
            pago: false,
            paymentLogs: [],
          }
        : item
    );
    await salvarCompras(nova);
    setCompras(nova);
  }

  function abrirPagamentoParcial(item: CompraCartao, quitar = false) {
    setPartialId(item.id);
    setPartialValor(numberToCurrencyInput(quitar ? getValorRestante(item) : getValorRestante(item)));
    if (contasBancarias.length > 0) {
      setPartialContaId((current) => current || contasBancarias[0].id);
    }
    setPartialOpen(true);
  }

  function abrirPagamentoFatura() {
    setInvoiceValor(numberToCurrencyInput(totalPendente));
    if (contasBancarias.length > 0) {
      setInvoiceContaId((current) => current || contasBancarias[0].id);
    }
    setInvoiceOpen(true);
  }

  async function salvarPagamentoParcial() {
    const valorLancado = currencyInputToNumber(partialValor);
    if (valorLancado <= 0) {
      Alert.alert("Pagamento parcial", "Informe um valor válido.");
      return;
    }
    if (!partialContaId) {
      Alert.alert("Pagamento parcial", "Selecione a conta usada no pagamento.");
      return;
    }

    const lista = await listarCompras();
    const alvo = lista.find((item) => item.id === partialId);
    if (!alvo) {
      setPartialOpen(false);
      return;
    }

    const valorAplicado = Math.min(valorLancado, getValorRestante(alvo));
    const novoValorPago = Math.min(Number(alvo.valorParcela || 0), getValorPago(alvo) + valorAplicado);
    const paymentLog = await registrarPagamentoEmDespesa(alvo, valorAplicado, partialContaId);

    const nova = lista.map((item) =>
      item.id === partialId
        ? {
            ...item,
            valorPago: novoValorPago,
            pago: novoValorPago >= Number(item.valorParcela || 0),
            paymentLogs: [...(item.paymentLogs || []), paymentLog],
          }
        : item
    );

    await salvarCompras(nova);
    setCompras(nova);
    setPartialOpen(false);
    setPartialId("");
    setPartialValor("");
  }

  async function salvarPagamentoFatura() {
    const valorLancado = currencyInputToNumber(invoiceValor);
    if (valorLancado <= 0) {
      Alert.alert("Pagamento da fatura", "Informe um valor válido.");
      return;
    }
    if (!invoiceContaId) {
      Alert.alert("Pagamento da fatura", "Selecione a conta usada no pagamento.");
      return;
    }

    const lista = await listarCompras();
    const abertas = lista
      .filter((item) => (!params.cartaoId || item.cartaoId === params.cartaoId) && item.mesReferencia === mes && getValorRestante(item) > 0)
      .sort((a, b) => {
        const vencA = String(a.vencimento || "");
        const vencB = String(b.vencimento || "");
        if (vencA !== vencB) return vencA.localeCompare(vencB);
        return Number(a.parcelaAtual || 0) - Number(b.parcelaAtual || 0);
      });

    if (abertas.length === 0) {
      Alert.alert("Pagamento da fatura", "Não há parcelas pendentes nesta fatura.");
      setInvoiceOpen(false);
      return;
    }

    let restanteParaDistribuir = valorLancado;
    const pagamentosPorId: Record<string, number> = {};

    for (const item of abertas) {
      if (restanteParaDistribuir <= 0) break;
      const restanteItem = getValorRestante(item);
      const abatimento = Math.min(restanteParaDistribuir, restanteItem);
      pagamentosPorId[item.id] = abatimento;
      restanteParaDistribuir -= abatimento;
    }

    const paymentsLogsById: Record<string, Array<{ id: string; valor: number; contaId: string; data: string }>> = {};
    for (const item of abertas) {
      const abatimento = pagamentosPorId[item.id] || 0;
      if (!abatimento) continue;
      const paymentLog = await registrarPagamentoEmDespesa(item, abatimento, invoiceContaId);
      paymentsLogsById[item.id] = [...(paymentsLogsById[item.id] || []), paymentLog];
    }

    const nova = lista.map((item) => {
      const abatimento = pagamentosPorId[item.id] || 0;
      if (!abatimento) return item;
      const novoValorPago = Math.min(Number(item.valorParcela || 0), getValorPago(item) + abatimento);
      return {
        ...item,
        valorPago: novoValorPago,
        pago: novoValorPago >= Number(item.valorParcela || 0),
        paymentLogs: [...(item.paymentLogs || []), ...(paymentsLogsById[item.id] || [])],
      };
    });

    await salvarCompras(nova);
    setCompras(nova);
    setInvoiceOpen(false);
    setInvoiceValor("");

    if (restanteParaDistribuir > 0) {
      Alert.alert(
        "Pagamento da fatura",
        `Foram abatidos ${money(valorLancado - restanteParaDistribuir)}. Sobrou ${money(restanteParaDistribuir)} sem parcelas pendentes para compensar.`
      );
    }
  }

  async function apagar(id: string) {
    if (Platform.OS === "web") {
      const ok = globalThis.confirm?.("Deseja remover esta compra da fatura?") ?? false;
      if (!ok) return;

      const lista = await listarCompras();
      const alvo = lista.find((item) => item.id === id);
      if (alvo) await removerPagamentosRelacionados(alvo.paymentLogs);
      const nova = lista.filter((item) => item.id !== id);
      await salvarCompras(nova);
      setCompras(nova);
      return;
    }

    Alert.alert("Apagar compra", "Deseja remover esta compra da fatura?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: async () => {
          const lista = await listarCompras();
          const alvo = lista.find((item) => item.id === id);
          if (alvo) await removerPagamentosRelacionados(alvo.paymentLogs);
          const nova = lista.filter((item) => item.id !== id);
          await salvarCompras(nova);
          setCompras(nova);
        },
      },
    ]);
  }

  return (
    <View style={[styles.screen, { maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760 }]}>
      <Text style={styles.title}>Fatura</Text>
      <Text style={styles.subtitle}>
        {cartaoAtual ? `${cartaoAtual.banco}${cartaoAtual.ultimos4 ? ` **** ${cartaoAtual.ultimos4}` : ""}` : "Todos os cartões"}
      </Text>

      <View style={styles.monthRow}>
        <Pressable onPress={() => setMes(addMonths(mes, -1))} style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}>
          <Text style={styles.monthBtnText}>{"<"}</Text>
        </Pressable>

        <Text style={styles.monthLabel}>{formatMonthLabel(mes)}</Text>

        <Pressable onPress={() => setMes(addMonths(mes, +1))} style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}>
          <Text style={styles.monthBtnText}>{">"}</Text>
        </Pressable>
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Total da fatura</Text>
        <Text style={styles.summaryValue}>{money(totalMes)}</Text>
        <Text style={styles.summaryHint}>Pago: {money(totalPago)}</Text>
        <Text style={styles.summaryHint}>Pendente: {money(totalPendente)}</Text>
        <Text style={styles.summaryHint}>
          Conta selecionada: {invoiceContaId ? contasMap[invoiceContaId]?.nome || "Conta não encontrada" : "Selecione ao pagar"}
        </Text>
        <Pressable onPress={abrirPagamentoFatura} style={({ pressed }) => [styles.summaryBtn, pressed && styles.pressed]}>
          <Text style={styles.summaryBtnText}>Registrar pagamento da fatura</Text>
        </Pressable>
      </View>

      <FlatList
        data={itensMes}
        keyExtractor={(item) => item.id}
        style={styles.list}
        ListEmptyComponent={<Text style={styles.emptyText}>Sem compras para este mês.</Text>}
        renderItem={({ item }) => {
          const valorPago = getValorPago(item);
          const valorRestante = getValorRestante(item);
          const pago = valorRestante <= 0;
          const parcial = valorPago > 0 && valorRestante > 0;
          return (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: pago ? AppUI.color.successSoft : parcial ? "#FFF8E8" : AppUI.color.surface,
                },
              ]}
            >
              <Text style={styles.cardTitle}>{item.descricao}</Text>
              <Text style={styles.cardText}>
                Parcela: {item.parcelaAtual}/{item.totalParcelas} - Venc.:{" "}
                {formatBR(String(item.vencimento || vencimentoPorMesReferencia(item.mesReferencia, cartoesMap[item.cartaoId]?.diaVencimento || 1)))}
              </Text>
              <Text style={styles.cardText}>Valor: {money(Number(item.valorParcela || 0))}</Text>
              <Text style={styles.cardText}>Pago: {money(valorPago)}</Text>
              <Text style={styles.cardText}>Restante: {money(valorRestante)}</Text>
              <Text style={styles.cardText}>
                Conta do pagamento:{" "}
                {item.paymentLogs?.length ? contasMap[item.paymentLogs[item.paymentLogs.length - 1].contaId]?.nome || "Conta não encontrada" : "Ainda não paga"}
              </Text>
              <Text style={[styles.status, { color: pago ? AppUI.color.success : AppUI.color.warning }]}>
                {pago ? "Pago" : parcial ? "Parcial" : "Pendente"}
              </Text>

              <View style={styles.actions}>
                <Pressable onPress={() => togglePago(item.id)} style={({ pressed }) => [styles.payBtn, pressed && styles.pressed]}>
                  <Text style={styles.payBtnText}>{pago ? "Desmarcar" : "Quitar"}</Text>
                </Pressable>
                <Pressable onPress={() => abrirPagamentoParcial(item)} style={({ pressed }) => [styles.partialBtn, pressed && styles.pressed]}>
                  <Text style={styles.partialBtnText}>Parcial</Text>
                </Pressable>
                <Pressable onPress={() => apagar(item.id)} style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}>
                  <Text style={styles.deleteBtnText}>Apagar</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
      />

      <Modal visible={partialOpen} transparent animationType="fade" onRequestClose={() => setPartialOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Pagamento parcial</Text>
            <Text style={styles.modalText}>Informe a conta e o valor pago agora para esta parcela.</Text>

            <Text style={styles.modalFieldLabel}>Conta do pagamento</Text>
            <View style={styles.pickerWrap}>
              <Picker selectedValue={partialContaId} onValueChange={(v) => setPartialContaId(String(v))} style={styles.picker} dropdownIconColor={AppUI.color.text}>
                {contasBancarias.map((conta) => (
                  <Picker.Item key={conta.id} label={conta.nome} value={conta.id} />
                ))}
              </Picker>
            </View>

            <TextInput
              value={partialValor}
              onChangeText={(v) => setPartialValor(formatCurrencyInput(v))}
              keyboardType="numeric"
              selectTextOnFocus
              style={styles.modalInput}
              placeholder="Valor pago"
              placeholderTextColor={AppUI.color.textMuted}
            />

            <View style={styles.modalActions}>
              <Pressable onPress={() => setPartialOpen(false)} style={({ pressed }) => [styles.modalBtnGhost, pressed && styles.pressed]}>
                <Text style={styles.modalBtnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={salvarPagamentoParcial} style={({ pressed }) => [styles.modalBtnPrimary, pressed && styles.pressed]}>
                <Text style={styles.modalBtnPrimaryText}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={invoiceOpen} transparent animationType="fade" onRequestClose={() => setInvoiceOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Pagamento da fatura</Text>
            <Text style={styles.modalText}>Informe a conta e o valor pago. O sistema distribui automaticamente nas parcelas pendentes.</Text>

            <Text style={styles.modalFieldLabel}>Conta do pagamento</Text>
            <View style={styles.pickerWrap}>
              <Picker selectedValue={invoiceContaId} onValueChange={(v) => setInvoiceContaId(String(v))} style={styles.picker} dropdownIconColor={AppUI.color.text}>
                {contasBancarias.map((conta) => (
                  <Picker.Item key={conta.id} label={conta.nome} value={conta.id} />
                ))}
              </Picker>
            </View>

            <TextInput
              value={invoiceValor}
              onChangeText={(v) => setInvoiceValor(formatCurrencyInput(v))}
              keyboardType="numeric"
              selectTextOnFocus
              style={styles.modalInput}
              placeholder="Valor pago da fatura"
              placeholderTextColor={AppUI.color.textMuted}
            />

            <View style={styles.modalActions}>
              <Pressable onPress={() => setInvoiceOpen(false)} style={({ pressed }) => [styles.modalBtnGhost, pressed && styles.pressed]}>
                <Text style={styles.modalBtnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={salvarPagamentoFatura} style={({ pressed }) => [styles.modalBtnPrimary, pressed && styles.pressed]}>
                <Text style={styles.modalBtnPrimaryText}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
    backgroundColor: AppUI.color.background,
    paddingTop: 26,
    paddingHorizontal: 16,
  },
  title: {
    color: AppUI.color.text,
    fontSize: 26,
    fontWeight: "800",
  },
  subtitle: {
    marginTop: 4,
    color: AppUI.color.textMuted,
    fontWeight: "600",
  },
  monthRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.lg,
    backgroundColor: AppUI.color.surface,
    padding: 10,
  },
  monthBtn: {
    width: 40,
    height: 36,
    borderRadius: AppUI.radius.md,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: AppUI.color.background,
  },
  monthBtnText: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 16,
  },
  monthLabel: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  summaryCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.lg,
    backgroundColor: AppUI.color.surface,
    padding: 14,
  },
  summaryLabel: {
    color: AppUI.color.textMuted,
    fontSize: 13,
  },
  summaryValue: {
    marginTop: 4,
    color: AppUI.color.text,
    fontSize: 24,
    fontWeight: "800",
  },
  summaryHint: {
    marginTop: 6,
    color: AppUI.color.textMuted,
  },
  summaryBtn: {
    marginTop: 12,
    backgroundColor: AppUI.color.primary,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 11,
  },
  summaryBtnText: {
    color: "white",
    fontWeight: "700",
  },
  list: {
    marginTop: 12,
  },
  emptyText: {
    marginTop: 12,
    color: AppUI.color.textMuted,
    textAlign: "center",
  },
  card: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.md,
    padding: 12,
  },
  cardTitle: {
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 15,
  },
  cardText: {
    color: AppUI.color.text,
    marginTop: 3,
  },
  status: {
    marginTop: 6,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  payBtn: {
    flex: 1,
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 10,
  },
  payBtnText: {
    color: "white",
    fontWeight: "700",
    fontSize: 12,
  },
  partialBtn: {
    flex: 1,
    backgroundColor: AppUI.color.accent,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 10,
  },
  partialBtnText: {
    color: "white",
    fontWeight: "700",
    fontSize: 12,
  },
  deleteBtn: {
    flex: 1,
    backgroundColor: AppUI.color.danger,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 10,
  },
  deleteBtnText: {
    color: "white",
    fontWeight: "700",
    fontSize: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: AppUI.color.overlay,
    justifyContent: "center",
    padding: 20,
  },
  modalBox: {
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: AppUI.color.border,
  },
  modalTitle: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 18,
  },
  modalText: {
    marginTop: 8,
    color: AppUI.color.text,
  },
  modalFieldLabel: {
    marginTop: 12,
    marginBottom: 6,
    color: AppUI.color.text,
    fontWeight: "700",
  },
  pickerWrap: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    borderRadius: AppUI.radius.md,
    backgroundColor: AppUI.color.background,
    overflow: "hidden",
  },
  picker: {
    color: AppUI.color.text,
    minHeight: 52,
  },
  modalInput: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    borderRadius: AppUI.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: AppUI.color.text,
    backgroundColor: AppUI.color.background,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  modalBtnGhost: {
    flex: 1,
    borderRadius: AppUI.radius.md,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    backgroundColor: AppUI.color.background,
    alignItems: "center",
    paddingVertical: 12,
  },
  modalBtnGhostText: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  modalBtnPrimary: {
    flex: 1,
    borderRadius: AppUI.radius.md,
    backgroundColor: AppUI.color.primaryDark,
    alignItems: "center",
    paddingVertical: 12,
  },
  modalBtnPrimaryText: {
    color: "white",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});
