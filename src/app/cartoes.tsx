import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppUI } from "./constants/ui";
import { currencyInputToNumber, digitsOnly, formatCurrencyInput, numberToCurrencyInput } from "./constants/format";
import { listarCartoes, salvarCartoes, type Cartao } from "./storage/cartoes";
import { listarCompras, type CompraCartao } from "./storage/comprasCartao";

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function cartaoLabel(cartao: Cartao) {
  const sufixo = cartao.ultimos4 ? ` **** ${cartao.ultimos4}` : "";
  return `${cartao.banco} ${sufixo}`.trim();
}

function formatUltimos4Input(value: string) {
  const digits = digitsOnly(value).slice(-4);
  return digits ? `**** ${digits}` : "";
}

export default function Cartoes() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWide = width >= 860;

  const [nome, setNome] = useState("");
  const [banco, setBanco] = useState("");
  const [ultimos4, setUltimos4] = useState("");
  const [limite, setLimite] = useState("");
  const [diaFechamento, setDiaFechamento] = useState("");
  const [diaVencimento, setDiaVencimento] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState("");
  const [editNome, setEditNome] = useState("");
  const [editBanco, setEditBanco] = useState("");
  const [editUltimos4, setEditUltimos4] = useState("");
  const [editLimite, setEditLimite] = useState("0,00");
  const [editDiaFechamento, setEditDiaFechamento] = useState("");
  const [editDiaVencimento, setEditDiaVencimento] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [compras, setCompras] = useState<CompraCartao[]>([]);

  const carregar = useCallback(async () => {
    setCartoes(await listarCartoes());
    setCompras(await listarCompras());
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  async function adicionar() {
    if (!nome || !banco) return;

    const ultimos4Digits = digitsOnly(ultimos4).slice(-4);
    if (ultimos4Digits.length !== 4) return;

    const limiteNumber = currencyInputToNumber(limite);
    if (limiteNumber <= 0) return;

    const diaFechamentoNumber = Math.min(31, Math.max(1, Number(digitsOnly(diaFechamento) || "1")));
    const diaVencimentoNumber = Math.min(31, Math.max(1, Number(digitsOnly(diaVencimento) || "1")));

    setSaving(true);
    try {
      const novo: Cartao = {
        id: Date.now().toString(),
        nome,
        banco,
        ultimos4: ultimos4Digits,
        limite: limiteNumber,
        diaVencimento: diaVencimentoNumber,
        melhorDiaCompra: diaFechamentoNumber,
      };

      const novaLista = [novo, ...cartoes];
      setCartoes(novaLista);
      await salvarCartoes(novaLista);

      setNome("");
      setBanco("");
      setUltimos4("");
      setLimite("");
      setDiaFechamento("");
      setDiaVencimento("");
    } finally {
      setSaving(false);
    }
  }

  function abrirEdicao(cartao: Cartao) {
    setEditId(cartao.id);
    setEditNome(cartao.nome);
    setEditBanco(cartao.banco);
    setEditUltimos4(cartao.ultimos4 || "");
    setEditLimite(numberToCurrencyInput(cartao.limite || 0));
    setEditDiaFechamento(String(cartao.melhorDiaCompra || ""));
    setEditDiaVencimento(String(cartao.diaVencimento || ""));
    setEditOpen(true);
  }

  async function salvarEdicao() {
    if (!editNome || !editBanco) return;

    const ultimos4Digits = digitsOnly(editUltimos4).slice(-4);
    if (ultimos4Digits.length !== 4) return;

    const limiteNumber = currencyInputToNumber(editLimite);
    if (limiteNumber <= 0) return;

    const diaFechamentoNumber = Math.min(31, Math.max(1, Number(digitsOnly(editDiaFechamento) || "1")));
    const diaVencimentoNumber = Math.min(31, Math.max(1, Number(digitsOnly(editDiaVencimento) || "1")));

    setSavingEdit(true);
    try {
      const novaLista = cartoes.map((c) =>
        c.id === editId
          ? {
              ...c,
              nome: editNome,
              banco: editBanco,
              ultimos4: ultimos4Digits,
              limite: limiteNumber,
              melhorDiaCompra: diaFechamentoNumber,
              diaVencimento: diaVencimentoNumber,
            }
          : c
      );
      setCartoes(novaLista);
      await salvarCartoes(novaLista);
      setEditOpen(false);
    } finally {
      setSavingEdit(false);
    }
  }

  async function remover(id: string) {
    const confirmar = await new Promise<boolean>((resolve) => {
      Alert.alert("Remover cartao", "Deseja mesmo remover este cartao?", [
        { text: "Nao", style: "cancel", onPress: () => resolve(false) },
        { text: "Sim", style: "destructive", onPress: () => resolve(true) },
      ]);
    });
    if (!confirmar) return;

    setRemovingId(id);
    try {
      const novaLista = cartoes.filter((c) => c.id !== id);
      setCartoes(novaLista);
      await salvarCartoes(novaLista);
    } finally {
      setRemovingId(null);
    }
  }

  function calcularUsado(cartaoId: string) {
    return compras
      .filter((c) => c.cartaoId === cartaoId && !c.pago)
      .reduce((s, i) => s + i.valorParcela, 0);
  }

  function corPercentual(p: number) {
    if (p < 50) return AppUI.color.success;
    if (p < 80) return AppUI.color.warning;
    return AppUI.color.danger;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.screenContent, { paddingBottom: Math.max(insets.bottom + 72, 112) }]}>
      <View style={[styles.container, { maxWidth: AppUI.layout.maxWidth }]}>
        <Text style={styles.title}>Cartoes de Credito</Text>

        <View style={styles.formCard}>
          <TextInput placeholder="Nome do Cartao" value={nome} onChangeText={setNome} style={styles.input} placeholderTextColor={AppUI.color.textMuted} />
          <TextInput placeholder="Banco" value={banco} onChangeText={setBanco} style={styles.input} placeholderTextColor={AppUI.color.textMuted} />
          <TextInput
            placeholder="**** 1234"
            value={formatUltimos4Input(ultimos4)}
            onChangeText={(v) => setUltimos4(digitsOnly(v).slice(0, 4))}
            keyboardType="numeric"
            selectTextOnFocus
            maxLength={9}
            style={styles.input}
            placeholderTextColor={AppUI.color.textMuted}
          />
          <TextInput
            placeholder="Dia do fechamento"
            value={diaFechamento}
            onChangeText={(v) => setDiaFechamento(digitsOnly(v).slice(0, 2))}
            keyboardType="numeric"
            selectTextOnFocus
            maxLength={2}
            style={styles.input}
            placeholderTextColor={AppUI.color.textMuted}
          />
          <TextInput
            placeholder="Dia do vencimento"
            value={diaVencimento}
            onChangeText={(v) => setDiaVencimento(digitsOnly(v).slice(0, 2))}
            keyboardType="numeric"
            selectTextOnFocus
            maxLength={2}
            style={styles.input}
            placeholderTextColor={AppUI.color.textMuted}
          />
          <TextInput
            placeholder="Limite em R$"
            value={limite}
            onChangeText={(v) => setLimite(formatCurrencyInput(v))}
            keyboardType="numeric"
            selectTextOnFocus
            style={styles.input}
            placeholderTextColor={AppUI.color.textMuted}
          />

          <Pressable disabled={saving} onPress={adicionar} style={({ pressed }) => [styles.primaryBtn, (pressed || saving) && styles.pressed]}>
            <Text style={styles.primaryBtnText}>{saving ? "Salvando..." : "Adicionar Cartao"}</Text>
          </Pressable>
        </View>

        <View style={[styles.grid, !isWide && styles.gridStack]}>
          {cartoes.map((item) => {
            const usado = calcularUsado(item.id);
            const disponivel = item.limite - usado;
            const percentualRaw = item.limite > 0 ? (usado / item.limite) * 100 : 0;
            const percentual = Math.max(0, Math.min(100, percentualRaw));
            const cor = corPercentual(percentual);

            return (
              <View key={item.id} style={[styles.card, !isWide && styles.cardStack]}>
                <Text style={styles.cardTitle}>{item.nome}</Text>
                <Text style={styles.rowText}>{cartaoLabel(item)}</Text>
                <Text style={styles.rowText}>Limite: {money(item.limite)}</Text>
                <Text style={styles.rowText}>Fechamento: dia {item.melhorDiaCompra}</Text>
                <Text style={styles.rowText}>Vencimento: dia {item.diaVencimento}</Text>
                <Text style={styles.rowText}>Utilizado: {money(usado)} ({percentual.toFixed(0)}%)</Text>

                <View style={styles.barBg}>
                  <View style={[styles.barFill, { width: `${percentual}%`, backgroundColor: cor }]} />
                </View>

                <Text style={[styles.available, { color: disponivel >= 0 ? AppUI.color.success : AppUI.color.danger }]}>
                  Disponivel: {money(disponivel)}
                </Text>

                <Pressable
                  onPress={() => router.push(`/fatura?cartaoId=${item.id}`)}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.secondaryBtnText}>Ver Fatura</Text>
                </Pressable>

                <View style={styles.actionsRow}>
                  <Pressable onPress={() => abrirEdicao(item)} style={({ pressed }) => [styles.editBtn, pressed && styles.pressed]}>
                    <Text style={styles.editBtnText}>Editar</Text>
                  </Pressable>
                  <Pressable disabled={removingId === item.id} onPress={() => remover(item.id)} style={({ pressed }) => [styles.removeBtn, (pressed || removingId === item.id) && styles.pressed]}>
                    <Text style={styles.removeBtnText}>{removingId === item.id ? "Removendo..." : "Remover"}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <Modal visible={editOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Editar Cartao</Text>

            <TextInput placeholder="Nome do Cartao" value={editNome} onChangeText={setEditNome} style={styles.input} placeholderTextColor={AppUI.color.textMuted} />
            <TextInput placeholder="Banco" value={editBanco} onChangeText={setEditBanco} style={styles.input} placeholderTextColor={AppUI.color.textMuted} />
            <TextInput
              placeholder="**** 1234"
              value={formatUltimos4Input(editUltimos4)}
              onChangeText={(v) => setEditUltimos4(digitsOnly(v).slice(0, 4))}
              keyboardType="numeric"
              selectTextOnFocus
              maxLength={9}
              style={styles.input}
              placeholderTextColor={AppUI.color.textMuted}
            />
            <TextInput
              placeholder="Dia do fechamento"
              value={editDiaFechamento}
              onChangeText={(v) => setEditDiaFechamento(digitsOnly(v).slice(0, 2))}
              keyboardType="numeric"
              selectTextOnFocus
              maxLength={2}
              style={styles.input}
              placeholderTextColor={AppUI.color.textMuted}
            />
            <TextInput
              placeholder="Dia do vencimento"
              value={editDiaVencimento}
              onChangeText={(v) => setEditDiaVencimento(digitsOnly(v).slice(0, 2))}
              keyboardType="numeric"
              selectTextOnFocus
              maxLength={2}
              style={styles.input}
              placeholderTextColor={AppUI.color.textMuted}
            />
            <TextInput
              placeholder="Limite em R$"
              value={editLimite}
              onChangeText={(v) => setEditLimite(formatCurrencyInput(v))}
              keyboardType="numeric"
              selectTextOnFocus
              style={styles.input}
              placeholderTextColor={AppUI.color.textMuted}
            />

            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditOpen(false)} style={styles.modalCancelBtn}>
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable disabled={savingEdit} onPress={salvarEdicao} style={({ pressed }) => [styles.modalSaveBtn, (pressed || savingEdit) && styles.pressed]}>
                <Text style={styles.modalSaveText}>{savingEdit ? "Salvando..." : "Salvar"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AppUI.color.background,
  },
  screenContent: {
    alignItems: "center",
    paddingTop: 26,
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  container: {
    width: "100%",
    gap: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: AppUI.color.text,
  },
  formCard: {
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    backgroundColor: AppUI.color.surface,
    color: AppUI.color.text,
    padding: 12,
    marginTop: 10,
    borderRadius: AppUI.radius.md,
  },
  primaryBtn: {
    marginTop: 14,
    backgroundColor: AppUI.color.primary,
    paddingVertical: 14,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "white",
    fontWeight: "700",
  },
  grid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  gridStack: {
    flexDirection: "column",
  },
  card: {
    flex: 1,
    minWidth: 260,
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 14,
  },
  cardStack: {
    width: "100%",
    minWidth: 0,
  },
  cardTitle: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 16,
  },
  rowText: {
    color: AppUI.color.text,
    marginTop: 4,
  },
  barBg: {
    height: 10,
    backgroundColor: AppUI.color.border,
    borderRadius: AppUI.radius.pill,
    marginTop: 10,
    overflow: "hidden",
  },
  barFill: {
    height: 10,
    borderRadius: AppUI.radius.pill,
  },
  available: {
    marginTop: 8,
    fontWeight: "700",
  },
  secondaryBtn: {
    marginTop: 12,
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 12,
  },
  secondaryBtnText: {
    color: "white",
    fontWeight: "700",
  },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  editBtn: {
    flex: 1,
    backgroundColor: AppUI.color.accent,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 12,
  },
  editBtnText: {
    color: "white",
    fontWeight: "700",
  },
  removeBtn: {
    flex: 1,
    backgroundColor: AppUI.color.danger,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 12,
  },
  removeBtnText: {
    color: "white",
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: AppUI.color.overlay,
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: AppUI.color.border,
  },
  modalTitle: {
    color: AppUI.color.text,
    fontSize: 18,
    fontWeight: "800",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  modalCancelBtn: {
    flex: 1,
    borderRadius: AppUI.radius.md,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    backgroundColor: AppUI.color.background,
    alignItems: "center",
    paddingVertical: 12,
  },
  modalCancelText: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  modalSaveBtn: {
    flex: 1,
    borderRadius: AppUI.radius.md,
    backgroundColor: AppUI.color.primaryDark,
    alignItems: "center",
    paddingVertical: 12,
  },
  modalSaveText: {
    color: "white",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});


