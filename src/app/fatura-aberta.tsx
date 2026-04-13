import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppUI } from "./constants/ui";
import { listarCartoes, type Cartao } from "./storage/cartoes";
import { listarCompras, type CompraCartao } from "./storage/comprasCartao";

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

function formatBR(dataISO: string) {
  const [y, m, d] = String(dataISO || "").split("-");
  if (!y || !m || !d) return String(dataISO || "-");
  return `${d}/${m}/${y}`;
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function cartaoLabel(c: Cartao) {
  const sufixo = c.ultimos4 ? ` **** ${c.ultimos4}` : "";
  return `${c.nome} | ${c.banco}${sufixo}`;
}

type Grupo = {
  cartao: Cartao;
  compras: CompraCartao[];
  total: number;
};

export default function FaturaAberta() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams() as { mes?: string };

  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [compras, setCompras] = useState<CompraCartao[]>([]);
  const [mes, setMes] = useState(params.mes || monthKey(new Date()));

  const carregar = useCallback(async () => {
    setCartoes(await listarCartoes());
    setCompras(await listarCompras());
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  const grupos = useMemo(() => {
    const cartoesMap: Record<string, Cartao> = {};
    for (const c of cartoes) cartoesMap[c.id] = c;

    const agrupado: Record<string, CompraCartao[]> = {};
    for (const compra of compras) {
      if (compra.pago) continue;
      if (String(compra.mesReferencia || "") !== mes) continue;
      if (!agrupado[compra.cartaoId]) agrupado[compra.cartaoId] = [];
      agrupado[compra.cartaoId].push(compra);
    }

    return Object.keys(agrupado)
      .map((cartaoId) => {
        const cartao = cartoesMap[cartaoId];
        if (!cartao) return null;

        const comprasOrdenadas = agrupado[cartaoId].sort((a, b) =>
          String(a.vencimento || "").localeCompare(String(b.vencimento || ""))
        );

        return {
          cartao,
          compras: comprasOrdenadas,
          total: comprasOrdenadas.reduce((sum, item) => sum + Number(item.valorParcela || 0), 0),
        };
      })
      .filter((item): item is Grupo => !!item)
      .sort((a, b) => b.total - a.total);
  }, [cartoes, compras, mes]);

  const totalGeral = useMemo(() => grupos.reduce((sum, grupo) => sum + grupo.total, 0), [grupos]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        {
          maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760,
          paddingBottom: Math.max(insets.bottom + 72, 104),
        },
      ]}
    >
      <Text style={styles.title}>Faturas em aberto</Text>

      <View style={styles.monthRow}>
        <Pressable onPress={() => setMes(addMonths(mes, -1))} style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}>
          <Text style={styles.monthBtnText}>{"<"}</Text>
        </Pressable>
        <Text style={styles.monthLabel}>{formatMonthLabel(mes)}</Text>
        <Pressable onPress={() => setMes(addMonths(mes, 1))} style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}>
          <Text style={styles.monthBtnText}>{">"}</Text>
        </Pressable>
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Total a vencer</Text>
        <Text style={styles.summaryValue}>{money(totalGeral)}</Text>
      </View>

      {grupos.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.emptyText}>Sem faturas em aberto neste mês.</Text>
        </View>
      ) : (
        grupos.map((grupo) => (
          <Pressable key={grupo.cartao.id} onPress={() => router.push(`/fatura?cartaoId=${grupo.cartao.id}&mes=${mes}`)} style={({ pressed }) => [styles.card, pressed && styles.pressedCard]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{cartaoLabel(grupo.cartao)}</Text>
              <Text style={styles.headerLinkText}>Abrir fatura</Text>
            </View>

            {grupo.compras.map((item) => (
              <View key={item.id} style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowText}>{item.descricao || "Compra"}</Text>
                  <Text style={styles.rowHint}>Venc.: {formatBR(String(item.vencimento || ""))} | Parcela {item.parcelaAtual}/{item.totalParcelas}</Text>
                </View>
                <Text style={styles.rowValue}>{money(Number(item.valorParcela || 0))}</Text>
              </View>
            ))}

            <View style={[styles.row, styles.totalRow]}>
              <Text style={styles.totalText}>Total a vencer</Text>
              <Text style={styles.totalValue}>{money(grupo.total)}</Text>
            </View>
          </Pressable>
        ))
      )}
    </ScrollView>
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
  content: {
    width: "100%",
    alignSelf: "center",
    paddingBottom: 32,
  },
  title: {
    color: AppUI.color.text,
    fontSize: 26,
    fontWeight: "800",
  },
  monthRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    paddingVertical: 6,
    paddingHorizontal: 8,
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
    fontSize: 20,
  },
  monthLabel: {
    flex: 1,
    textAlign: "center",
    color: AppUI.color.text,
    fontSize: 18,
    fontWeight: "800",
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
  card: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.lg,
    backgroundColor: AppUI.color.surface,
    padding: 14,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  cardTitle: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 15,
    flex: 1,
  },
  headerLinkText: {
    color: AppUI.color.primaryDark,
    fontSize: 12,
    fontWeight: "700",
  },
  pressedCard: {
    opacity: 0.9,
    backgroundColor: "#FFF3E0",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
  },
  rowMain: {
    flex: 1,
    marginRight: 12,
  },
  rowText: {
    color: AppUI.color.text,
  },
  rowHint: {
    color: AppUI.color.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
  rowValue: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  totalRow: {
    marginTop: 4,
  },
  totalText: {
    color: AppUI.color.text,
    fontWeight: "800",
  },
  totalValue: {
    color: AppUI.color.primaryDark,
    fontWeight: "800",
  },
  emptyText: {
    color: AppUI.color.textMuted,
  },
  pressed: {
    opacity: 0.85,
  },
});

