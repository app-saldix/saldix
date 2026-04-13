import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { Calendar } from "react-native-calendars";
import { Directory, File } from "expo-file-system";
import { useCallback, useMemo, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import * as XLSX from "xlsx";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppUI } from "./constants/ui";
import { listarCompras, type CompraCartao } from "./storage/comprasCartao";
import { listarContas, type ContaPagar } from "./storage/contasPagar";
import { listarContasReceber, type ContaReceber } from "./storage/contasReceber";
import { listarContasBancarias, type ContaBancaria } from "./storage/contasBancarias";

type Transferencia = {
  id: string;
  origemId: string;
  destinoId: string;
  valor: number;
  data?: string;
};

type PickingField = "inicio" | "fim";

function pad(num: number) {
  return String(num).padStart(2, "0");
}

function toIsoDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function firstDayOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function lastDayOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

function formatBR(iso: string) {
  const [y, m, d] = String(iso || "").split("-");
  if (!y || !m || !d) return String(iso || "-");
  return `${d}/${m}/${y}`;
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function percent(current: number, base: number) {
  if (!base) return current ? 100 : 0;
  return ((current - base) / Math.abs(base)) * 100;
}

function inRange(dateValue: unknown, inicio: string, fim: string) {
  const iso = String(dateValue || "").slice(0, 10);
  return !!iso && iso >= inicio && iso <= fim;
}

function buildMonthRangeFromStart(inicio: string) {
  const [y, m] = inicio.split("-").map(Number);
  if (!y || !m) {
    const now = new Date();
    return {
      inicioAnterior: toIsoDate(firstDayOfMonth(new Date(now.getFullYear(), now.getMonth() - 1, 1))),
      fimAnterior: toIsoDate(lastDayOfMonth(new Date(now.getFullYear(), now.getMonth() - 1, 1))),
    };
  }
  const anterior = new Date(y, m - 2, 1);
  return {
    inicioAnterior: toIsoDate(firstDayOfMonth(anterior)),
    fimAnterior: toIsoDate(lastDayOfMonth(anterior)),
  };
}

export default function Relatorios() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const hoje = new Date();

  const [inicio, setInicio] = useState(toIsoDate(firstDayOfMonth(hoje)));
  const [fim, setFim] = useState(toIsoDate(lastDayOfMonth(hoje)));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pickingField, setPickingField] = useState<PickingField>("inicio");

  const [receber, setReceber] = useState<ContaReceber[]>([]);
  const [pagar, setPagar] = useState<ContaPagar[]>([]);
  const [compras, setCompras] = useState<CompraCartao[]>([]);
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [transferencias, setTransferencias] = useState<Transferencia[]>([]);

  const carregar = useCallback(async () => {
    setReceber(await listarContasReceber());
    setPagar(await listarContas());
    setCompras(await listarCompras());
    setContas(await listarContasBancarias());
    const raw = await AsyncStorage.getItem("@transferencias");
    setTransferencias(raw ? (JSON.parse(raw) as Transferencia[]) : []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  const { inicioAnterior, fimAnterior } = useMemo(() => buildMonthRangeFromStart(inicio), [inicio]);

  const receitasPeriodo = useMemo(() => {
    return receber.filter((item) => item.recebido && inRange(item.dataPrevista, inicio, fim));
  }, [receber, inicio, fim]);

  const despesasPeriodo = useMemo(() => {
    return pagar.filter((item) => item.pago && inRange(item.vencimento, inicio, fim));
  }, [pagar, inicio, fim]);

  const cartaoPeriodo = useMemo(() => {
    return compras.filter((item) => inRange(item.vencimento, inicio, fim));
  }, [compras, inicio, fim]);

  const transferenciasPeriodo = useMemo(() => {
    return transferencias.filter((item) => inRange(item.data, inicio, fim));
  }, [transferencias, inicio, fim]);

  const pendReceitas = useMemo(() => {
    return receber.filter((item) => !item.recebido && inRange(item.dataPrevista, inicio, fim)).length;
  }, [receber, inicio, fim]);

  const pendDespesas = useMemo(() => {
    return pagar.filter((item) => !item.pago && inRange(item.vencimento, inicio, fim)).length;
  }, [pagar, inicio, fim]);

  const pendCartao = useMemo(() => {
    return compras.filter((item) => !item.pago && inRange(item.vencimento, inicio, fim)).length;
  }, [compras, inicio, fim]);

  const receitasAnterior = useMemo(() => {
    return receber
      .filter((item) => item.recebido && inRange(item.dataPrevista, inicioAnterior, fimAnterior))
      .reduce((sum, item) => sum + Number(item.valor || 0), 0);
  }, [receber, inicioAnterior, fimAnterior]);

  const despesasAnterior = useMemo(() => {
    return pagar
      .filter((item) => item.pago && inRange(item.vencimento, inicioAnterior, fimAnterior))
      .reduce((sum, item) => sum + Number(item.valor || 0), 0);
  }, [pagar, inicioAnterior, fimAnterior]);

  const receitasValor = useMemo(() => receitasPeriodo.reduce((sum, item) => sum + Number(item.valor || 0), 0), [receitasPeriodo]);
  const despesasValor = useMemo(() => despesasPeriodo.reduce((sum, item) => sum + Number(item.valor || 0), 0), [despesasPeriodo]);
  const cartaoValor = useMemo(() => cartaoPeriodo.reduce((sum, item) => sum + Number(item.valorParcela || 0), 0), [cartaoPeriodo]);
  const transferenciasValor = useMemo(() => transferenciasPeriodo.reduce((sum, item) => sum + Number(item.valor || 0), 0), [transferenciasPeriodo]);
  const saldoAtualContas = useMemo(() => contas.reduce((sum, conta) => sum + Number(conta.saldoInicial || 0), 0), [contas]);
  const saldoPeriodo = receitasValor - despesasValor - cartaoValor;

  const topReceitas = useMemo(() => [...receitasPeriodo].sort((a, b) => Number(b.valor || 0) - Number(a.valor || 0)).slice(0, 5), [receitasPeriodo]);
  const topDespesas = useMemo(() => [...despesasPeriodo].sort((a, b) => Number(b.valor || 0) - Number(a.valor || 0)).slice(0, 5), [despesasPeriodo]);

  async function exportarRelatorioXls() {
    try {
      const contaNomeById: Record<string, string> = {};
      contas.forEach((conta) => {
        contaNomeById[conta.id] = conta.nome;
      });

      const wb = XLSX.utils.book_new();
      const appendSheet = (name: string, rows: Record<string, unknown>[]) => {
        const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: "Sem dados" }]);
        XLSX.utils.book_append_sheet(wb, ws, name);
      };

      appendSheet("Resumo", [
        { Indicador: "Período", Valor: `${formatBR(inicio)} a ${formatBR(fim)}` },
        { Indicador: "Receitas recebidas", Valor: receitasValor },
        { Indicador: "Despesas pagas", Valor: despesasValor },
        { Indicador: "Cartão no período", Valor: cartaoValor },
        { Indicador: "Saldo do período", Valor: saldoPeriodo },
        { Indicador: "Saldo total das contas", Valor: saldoAtualContas },
        { Indicador: "Transferências", Valor: transferenciasValor },
        { Indicador: "Pendentes em receitas", Valor: pendReceitas },
        { Indicador: "Pendentes em despesas", Valor: pendDespesas },
        { Indicador: "Pendentes em cartão", Valor: pendCartao },
      ]);

      appendSheet(
        "Receitas",
        receitasPeriodo.map((item) => ({
          Data: item.dataPrevista,
          Descricao: item.descricao,
          Valor: Number(item.valor || 0),
          Categoria: String((item as any).categoria || "Outros"),
          Conta: item.contaId ? contaNomeById[item.contaId] || "Conta não encontrada" : "Sem conta",
          Status: "Recebido",
        }))
      );

      appendSheet(
        "Despesas",
        despesasPeriodo.map((item) => ({
          Data: item.vencimento,
          Descricao: item.descricao,
          Valor: Number(item.valor || 0),
          Categoria: String((item as any).categoria || "Outros"),
          Conta: item.contaId ? contaNomeById[item.contaId] || "Conta não encontrada" : "Sem conta",
          Status: "Pago",
        }))
      );

      appendSheet(
        "Cartão",
        cartaoPeriodo.map((item) => ({
          Vencimento: String(item.vencimento || ""),
          Descricao: item.descricao,
          "Valor parcela": Number(item.valorParcela || 0),
          Parcela: `${Number(item.parcelaAtual || 1)}/${Number(item.totalParcelas || 1)}`,
          "Mês referência": String(item.mesReferencia || ""),
          Status: item.pago ? "Pago" : "Pendente",
        }))
      );

      appendSheet(
        "Transferências",
        transferenciasPeriodo.map((item) => ({
          Data: String(item.data || ""),
          Origem: contaNomeById[String(item.origemId)] || "Conta não encontrada",
          Destino: contaNomeById[String(item.destinoId)] || "Conta não encontrada",
          Valor: Number(item.valor || 0),
        }))
      );

  const nomeArquivo = `relatorio-saldix-${inicio}-${fim}.xls`;

      if (Platform.OS === "web" && typeof document !== "undefined") {
        XLSX.writeFile(wb, nomeArquivo, { bookType: "biff8" });
        return;
      }

      const bytes = XLSX.write(wb, { bookType: "biff8", type: "array" }) as ArrayBuffer;
      const targetDir = await Directory.pickDirectoryAsync();
      const existente = targetDir.list().find((entry) => entry instanceof File && entry.name === nomeArquivo);
      if (existente && existente instanceof File) {
        existente.delete();
      }
      const file = targetDir.createFile(nomeArquivo, "application/vnd.ms-excel");
      file.write(new Uint8Array(bytes));
      Alert.alert("Relatórios", `Arquivo ${nomeArquivo} salvo com sucesso.`);
    } catch {
      Alert.alert("Relatórios", "Não foi possível gerar o arquivo XLS.");
    }
  }

  function abrirCalendario(campo: PickingField) {
    setPickingField(campo);
    setCalendarOpen(true);
  }

  function selecionarData(data: string) {
    if (pickingField === "inicio") {
      setInicio(data);
      if (data > fim) setFim(data);
    } else {
      setFim(data);
      if (data < inicio) setInicio(data);
    }
    setCalendarOpen(false);
  }

  function usarMesAtual() {
    const now = new Date();
    setInicio(toIsoDate(firstDayOfMonth(now)));
    setFim(toIsoDate(lastDayOfMonth(now)));
  }

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          {
            maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760,
            paddingBottom: Math.max(insets.bottom + 84, 110),
          },
        ]}
      >
        <Text style={styles.title}>Relatórios</Text>
        <Text style={styles.subtitle}>Resumo por período com exportação em XLS.</Text>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Período</Text>
          <View style={styles.rangeRow}>
            <Pressable onPress={() => abrirCalendario("inicio")} style={({ pressed }) => [styles.dateBox, pressed && styles.pressed]}>
              <Text style={styles.dateLabel}>Data inicial</Text>
              <Text style={styles.dateValue}>{formatBR(inicio)}</Text>
            </Pressable>
            <Pressable onPress={() => abrirCalendario("fim")} style={({ pressed }) => [styles.dateBox, pressed && styles.pressed]}>
              <Text style={styles.dateLabel}>Data final</Text>
              <Text style={styles.dateValue}>{formatBR(fim)}</Text>
            </Pressable>
          </View>
          <View style={styles.periodActions}>
            <Pressable onPress={usarMesAtual} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryBtnText}>Usar mês atual</Text>
            </Pressable>
            <Pressable onPress={exportarRelatorioXls} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
              <Text style={styles.primaryBtnText}>Exportar XLS</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.grid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Receitas recebidas</Text>
            <Text style={[styles.metricValue, { color: AppUI.color.success }]}>{money(receitasValor)}</Text>
            <Text style={styles.metricHint}>Variação: {percent(receitasValor, receitasAnterior).toFixed(0)}%</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Despesas pagas</Text>
            <Text style={[styles.metricValue, { color: AppUI.color.danger }]}>{money(despesasValor)}</Text>
            <Text style={styles.metricHint}>Variação: {percent(despesasValor, despesasAnterior).toFixed(0)}%</Text>
          </View>
        </View>

        <View style={styles.grid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Cartão no período</Text>
            <Text style={[styles.metricValue, { color: AppUI.color.warning }]}>{money(cartaoValor)}</Text>
            <Text style={styles.metricHint}>Parcelas com vencimento no período</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Saldo do período</Text>
            <Text style={[styles.metricValue, { color: saldoPeriodo >= 0 ? AppUI.color.success : AppUI.color.danger }]}>{money(saldoPeriodo)}</Text>
            <Text style={styles.metricHint}>Receitas - despesas - cartão</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Visão geral</Text>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Saldo total das contas</Text>
            <Text style={styles.rowValue}>{money(saldoAtualContas)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Transferências entre contas</Text>
            <Text style={styles.rowValue}>{money(transferenciasValor)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Pendentes em receitas</Text>
            <Text style={styles.rowValue}>{pendReceitas}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Pendentes em despesas</Text>
            <Text style={styles.rowValue}>{pendDespesas}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Pendentes em cartão</Text>
            <Text style={styles.rowValue}>{pendCartao}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Maiores receitas do período</Text>
          {topReceitas.length === 0 ? (
            <Text style={styles.emptyText}>Sem receitas recebidas neste período.</Text>
          ) : (
            topReceitas.map((item) => (
              <View key={item.id} style={styles.row}>
                <Text style={styles.rowLabel}>{item.descricao || "Receita"}</Text>
                <Text style={[styles.rowValue, { color: AppUI.color.success }]}>{money(Number(item.valor || 0))}</Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Maiores despesas do período</Text>
          {topDespesas.length === 0 ? (
            <Text style={styles.emptyText}>Sem despesas pagas neste período.</Text>
          ) : (
            topDespesas.map((item) => (
              <View key={item.id} style={styles.row}>
                <Text style={styles.rowLabel}>{item.descricao || "Despesa"}</Text>
                <Text style={[styles.rowValue, { color: AppUI.color.danger }]}>{money(Number(item.valor || 0))}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <Modal visible={calendarOpen} transparent animationType="fade" onRequestClose={() => setCalendarOpen(false)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setCalendarOpen(false)} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{pickingField === "inicio" ? "Escolher data inicial" : "Escolher data final"}</Text>
            <Calendar
              onDayPress={(day) => selecionarData(day.dateString)}
              markedDates={{
                [inicio]: { selected: true, selectedColor: AppUI.color.primary },
                [fim]: { selected: true, selectedColor: AppUI.color.primaryDark },
              }}
              theme={{
                calendarBackground: AppUI.color.surface,
                textSectionTitleColor: AppUI.color.textMuted,
                dayTextColor: AppUI.color.text,
                monthTextColor: AppUI.color.text,
                arrowColor: AppUI.color.primaryDark,
                todayTextColor: AppUI.color.primary,
                selectedDayTextColor: "#fff",
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AppUI.color.background,
    paddingTop: 26,
    paddingHorizontal: 16,
  },
  content: {
    width: "100%",
    alignSelf: "center",
  },
  title: {
    color: AppUI.color.text,
    fontSize: 26,
    fontWeight: "800",
  },
  subtitle: {
    marginTop: 4,
    color: AppUI.color.textMuted,
    fontSize: 13,
  },
  card: {
    marginTop: 12,
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 14,
  },
  sectionTitle: {
    color: AppUI.color.text,
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 4,
  },
  rangeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  dateBox: {
    flex: 1,
    backgroundColor: AppUI.color.background,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dateLabel: {
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  dateValue: {
    marginTop: 2,
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 16,
  },
  periodActions: {
    marginTop: 10,
    flexDirection: "row",
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: AppUI.color.background,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  secondaryBtnText: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  primaryBtnText: {
    color: "#fff",
    fontWeight: "700",
  },
  grid: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },
  metricCard: {
    flex: 1,
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 14,
  },
  metricLabel: {
    color: AppUI.color.textMuted,
    fontSize: 13,
  },
  metricValue: {
    marginTop: 4,
    fontSize: 24,
    fontWeight: "800",
  },
  metricHint: {
    marginTop: 6,
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
  },
  rowLabel: {
    flex: 1,
    color: AppUI.color.text,
  },
  rowValue: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  emptyText: {
    marginTop: 8,
    color: AppUI.color.textMuted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: AppUI.color.overlay,
    justifyContent: "center",
    padding: 20,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalCard: {
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.lg,
    padding: 12,
  },
  modalTitle: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 16,
    marginBottom: 8,
  },
  pressed: {
    opacity: 0.85,
  },
});
