import AsyncStorage from "@react-native-async-storage/async-storage";
import { Picker } from "@react-native-picker/picker";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppUI } from "./constants/ui";
import { currencyInputToNumber, formatCurrencyInput, numberToCurrencyInput } from "./constants/format";

type Conta = {
  id: string;
  nome: string;
  saldoInicial: number;
};

type ContaPagar = {
  id: string;
  descricao?: string;
  valor: number;
  pago: boolean;
  vencimento?: string;
  dataAtual?: string;
  categoria?: string;
  contaId?: string;
};

type ContaReceber = {
  id: string;
  descricao?: string;
  valor: number;
  recebido: boolean;
  dataPrevista?: string;
  dataAtual?: string;
  categoria?: string;
  contaId?: string;
};

type Transferencia = {
  id: string;
  origemId: string;
  destinoId: string;
  valor: number;
  data?: string;
};

type HistoricoAjuste = {
  id: string;
  tipo: "receita" | "despesa";
  contaNome: string;
  valor: number;
  data: string;
};

const KEY_CONTAS = "@contas_bancarias";
const KEY_PAGAR = "@contas_pagar";
const KEY_RECEBER = "@contas_receber";
const KEY_TRANSFERENCIAS = "@transferencias";

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function parseJsonArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDataBR(dataISO?: string) {
  const value = String(dataISO || "");
  if (value.length < 10) return "-";
  const [y, m, d] = value.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export default function Contas() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [nome, setNome] = useState("");
  const [saldoInicial, setSaldoInicial] = useState("0,00");
  const [contas, setContas] = useState<Conta[]>([]);
  const [transferencias, setTransferencias] = useState<Transferencia[]>([]);
  const [historicoAjustes, setHistoricoAjustes] = useState<HistoricoAjuste[]>([]);
  const [saving, setSaving] = useState(false);

  const [origemId, setOrigemId] = useState("");
  const [destinoId, setDestinoId] = useState("");
  const [valorTransferencia, setValorTransferencia] = useState("0,00");
  const [savingTransfer, setSavingTransfer] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editContaId, setEditContaId] = useState("");
  const [editSaldo, setEditSaldo] = useState("0,00");
  const [savingEdit, setSavingEdit] = useState(false);

  const [ajusteOpen, setAjusteOpen] = useState(false);
  const [ajusteContaId, setAjusteContaId] = useState("");
  const [ajusteSaldoAtual, setAjusteSaldoAtual] = useState(0);
  const [ajusteSaldoBanco, setAjusteSaldoBanco] = useState("0,00");
  const [savingAjuste, setSavingAjuste] = useState(false);

  useEffect(() => {
    carregar();
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [])
  );

  async function carregar() {
    const dadosContas = await AsyncStorage.getItem(KEY_CONTAS);
    const dadosTransferencias = await AsyncStorage.getItem(KEY_TRANSFERENCIAS);
    const dadosPagar = await AsyncStorage.getItem(KEY_PAGAR);
    const dadosReceber = await AsyncStorage.getItem(KEY_RECEBER);

    const listaContas = parseJsonArray(dadosContas) as Conta[];
    const listaTransferencias = parseJsonArray(dadosTransferencias) as Transferencia[];
    const pagar = parseJsonArray(dadosPagar) as ContaPagar[];
    const receber = parseJsonArray(dadosReceber) as ContaReceber[];

    setContas(listaContas);
    setTransferencias(listaTransferencias);

    try {
      const contasMap: Record<string, string> = {};
      for (const conta of listaContas) {
        contasMap[String(conta.id)] = String(conta.nome || "");
      }

      const ajustesReceita: HistoricoAjuste[] = receber
        .filter((r) => String(r.descricao || "").startsWith("Ajuste de saldo - "))
        .map((r) => ({
          id: String(r.id),
          tipo: "receita",
          contaNome:
            contasMap[String(r.contaId || "")] ||
            (String(r.descricao || "").replace("Ajuste de saldo - ", "") || "Conta"),
          valor: Number(r.valor || 0),
          data: String(r.dataAtual || r.dataPrevista || hojeISO()),
        }));

      const ajustesDespesa: HistoricoAjuste[] = pagar
        .filter((p) => String(p.descricao || "").startsWith("Ajuste de saldo - "))
        .map((p) => ({
          id: String(p.id),
          tipo: "despesa",
          contaNome:
            contasMap[String(p.contaId || "")] ||
            (String(p.descricao || "").replace("Ajuste de saldo - ", "") || "Conta"),
          valor: Number(p.valor || 0),
          data: String(p.dataAtual || p.vencimento || hojeISO()),
        }));

      const historico = [...ajustesReceita, ...ajustesDespesa]
        .sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.id).localeCompare(String(a.id)))
        .slice(0, 8);

      setHistoricoAjustes(historico);
    } catch (error) {
      console.log("Erro ao montar historico de ajustes:", error);
      setHistoricoAjustes([]);
    }

    if (!origemId && listaContas.length > 0) setOrigemId(listaContas[0].id);
    if (!destinoId && listaContas.length > 1) setDestinoId(listaContas[1].id);

    if (listaContas.length > 0) {
      await migrarLancamentosSemConta(listaContas[0].id);
    }
  }

  async function migrarLancamentosSemConta(contaPadraoId: string) {
    const dadosPagar = await AsyncStorage.getItem(KEY_PAGAR);
    const dadosReceber = await AsyncStorage.getItem(KEY_RECEBER);

    const pagar = parseJsonArray(dadosPagar) as ContaPagar[];
    const receber = parseJsonArray(dadosReceber) as ContaReceber[];

    const pagarMigrado = pagar.map((p) => (p.contaId ? p : { ...p, contaId: contaPadraoId }));
    const receberMigrado = receber.map((r) => (r.contaId ? r : { ...r, contaId: contaPadraoId }));

    const alterouPagar = pagar.some((p) => !p.contaId);
    const alterouReceber = receber.some((r) => !r.contaId);

    if (alterouPagar) {
      await AsyncStorage.setItem(KEY_PAGAR, JSON.stringify(pagarMigrado));
    }
    if (alterouReceber) {
      await AsyncStorage.setItem(KEY_RECEBER, JSON.stringify(receberMigrado));
    }
  }

  async function salvarContas(lista: Conta[]) {
    setContas(lista);
    await AsyncStorage.setItem(KEY_CONTAS, JSON.stringify(lista));
  }

  async function adicionarConta() {
    if (!nome.trim()) {
      Alert.alert("Informe o nome da conta");
      return;
    }

    setSaving(true);
    try {
      const nova: Conta = {
        id: Date.now().toString(),
        nome: nome.trim(),
        saldoInicial: currencyInputToNumber(saldoInicial),
      };

      const novaLista = [nova, ...contas];
      await salvarContas(novaLista);

      setNome("");
      setSaldoInicial("0,00");

      if (!origemId) setOrigemId(nova.id);
      if (!destinoId && novaLista.length > 1) setDestinoId(novaLista[1].id);

      await migrarLancamentosSemConta(novaLista[0].id);
    } finally {
      setSaving(false);
      await carregar();
    }
  }

  async function removerConta(id: string) {
    const confirmar = await new Promise<boolean>((resolve) => {
      Alert.alert("Remover conta", "Deseja mesmo remover esta conta?", [
        { text: "Nao", style: "cancel", onPress: () => resolve(false) },
        { text: "Sim", style: "destructive", onPress: () => resolve(true) },
      ]);
    });
    if (!confirmar) return;

    const novaLista = contas.filter((c) => c.id !== id);
    await salvarContas(novaLista);

    if (origemId === id) setOrigemId(novaLista[0]?.id || "");
    if (destinoId === id) setDestinoId(novaLista[1]?.id || novaLista[0]?.id || "");
  }

  function abrirEdicao(conta: Conta) {
    setEditContaId(conta.id);
    setEditSaldo(numberToCurrencyInput(conta.saldoInicial));
    setEditOpen(true);
  }

  async function salvarEdicaoSaldo() {
    setSavingEdit(true);
    try {
      const novoSaldo = currencyInputToNumber(editSaldo);
      const novaLista = contas.map((c) =>
        c.id === editContaId ? { ...c, saldoInicial: novoSaldo } : c
      );
      await salvarContas(novaLista);
      setEditOpen(false);
    } finally {
      setSavingEdit(false);
      await carregar();
    }
  }

  async function salvarTransferencia() {
    if (!origemId || !destinoId) {
      Alert.alert("Selecione conta de origem e destino");
      return;
    }
    if (origemId === destinoId) {
      Alert.alert("Origem e destino devem ser diferentes");
      return;
    }

    const valor = currencyInputToNumber(valorTransferencia);
    if (valor <= 0) {
      Alert.alert("Informe um valor valido para transferencia");
      return;
    }

    setSavingTransfer(true);
    try {
      const nova: Transferencia = {
        id: Date.now().toString(),
        origemId,
        destinoId,
        valor,
        data: hojeISO(),
      };

      const novaLista = [nova, ...transferencias];
      setTransferencias(novaLista);
      await AsyncStorage.setItem(KEY_TRANSFERENCIAS, JSON.stringify(novaLista));
      setValorTransferencia("0,00");
    } finally {
      setSavingTransfer(false);
      await carregar();
    }
  }

  async function abrirAjusteSaldo(conta: Conta) {
    const saldoAtual = await calcularSaldo(conta);
    setAjusteContaId(conta.id);
    setAjusteSaldoAtual(saldoAtual);
    setAjusteSaldoBanco(numberToCurrencyInput(saldoAtual));
    setAjusteOpen(true);
  }

  async function aplicarAjusteSaldo() {
    const conta = contas.find((c) => c.id === ajusteContaId);
    if (!conta) return;

    const saldoBanco = currencyInputToNumber(ajusteSaldoBanco);
    const diferenca = saldoBanco - ajusteSaldoAtual;

    if (Math.abs(diferenca) < 0.005) {
      Alert.alert("Sem diferenca para ajustar");
      return;
    }

    setSavingAjuste(true);
    try {
      const hoje = hojeISO();
      const descricaoBase = `Ajuste de saldo - ${conta.nome}`;

      if (diferenca > 0) {
        const dadosReceber = await AsyncStorage.getItem(KEY_RECEBER);
        const receber = parseJsonArray(dadosReceber) as ContaReceber[];

        const novoReceber: ContaReceber = {
          id: Date.now().toString(),
          descricao: descricaoBase,
          valor: Number(diferenca.toFixed(2)),
          recebido: true,
          dataPrevista: hoje,
          dataAtual: hoje,
          categoria: "Outros",
          contaId: conta.id,
        };

        await AsyncStorage.setItem(KEY_RECEBER, JSON.stringify([novoReceber, ...receber]));
      } else {
        const dadosPagar = await AsyncStorage.getItem(KEY_PAGAR);
        const pagar = parseJsonArray(dadosPagar) as ContaPagar[];

        const novoPagar: ContaPagar = {
          id: Date.now().toString(),
          descricao: descricaoBase,
          valor: Number(Math.abs(diferenca).toFixed(2)),
          pago: true,
          vencimento: hoje,
          dataAtual: hoje,
          categoria: "Outros",
          contaId: conta.id,
        };

        await AsyncStorage.setItem(KEY_PAGAR, JSON.stringify([novoPagar, ...pagar]));
      }

      setAjusteOpen(false);
    } finally {
      setSavingAjuste(false);
      await carregar();
    }
  }

  async function calcularSaldo(conta: Conta) {
    const dadosPagar = await AsyncStorage.getItem(KEY_PAGAR);
    const dadosReceber = await AsyncStorage.getItem(KEY_RECEBER);

    const pagar = parseJsonArray(dadosPagar) as ContaPagar[];
    const receber = parseJsonArray(dadosReceber) as ContaReceber[];

    const totalRecebido = receber
      .filter((r) => r.recebido && r.contaId === conta.id)
      .reduce((s, i) => s + Number(i.valor || 0), 0);

    const totalPago = pagar
      .filter((p) => p.pago && p.contaId === conta.id)
      .reduce((s, i) => s + Number(i.valor || 0), 0);

    const saida = transferencias
      .filter((t) => t.origemId === conta.id)
      .reduce((s, i) => s + Number(i.valor || 0), 0);

    const entrada = transferencias
      .filter((t) => t.destinoId === conta.id)
      .reduce((s, i) => s + Number(i.valor || 0), 0);

    return conta.saldoInicial + totalRecebido - totalPago - saida + entrada;
  }

  return (
    <ScrollView style={[styles.screen, { maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760 }]} contentContainerStyle={[styles.pageContent, { paddingBottom: Math.max(insets.bottom + 72, 104) }]}>
      <Text style={styles.title}>Contas Bancarias</Text>

      <TextInput
        placeholder="Nome da conta"
        value={nome}
        onChangeText={setNome}
        style={styles.input}
        placeholderTextColor={AppUI.color.textMuted}
      />

      <TextInput
        placeholder="Saldo inicial"
        value={saldoInicial}
        onChangeText={(v) => setSaldoInicial(formatCurrencyInput(v))}
        keyboardType="numeric" selectTextOnFocus
        style={styles.input}
        placeholderTextColor={AppUI.color.textMuted}
      />

      <Pressable disabled={saving} onPress={adicionarConta} style={({ pressed }) => [styles.button, (pressed || saving) && styles.pressed]}>
        <Text style={styles.buttonText}>{saving ? "Salvando..." : "Adicionar Conta"}</Text>
      </Pressable>

      <View style={styles.cardBox}>
        <Text style={styles.cardTitle}>Transferencia entre contas</Text>

        <Text style={styles.label}>Conta de origem</Text>
        <View style={styles.pickerWrap}>
          <Picker selectedValue={origemId} onValueChange={(v) => setOrigemId(v)} style={styles.picker} dropdownIconColor={AppUI.color.text}>
            <Picker.Item label="Selecione" value="" />
            {contas.map((c) => (
              <Picker.Item key={c.id} label={c.nome} value={c.id} />
            ))}
          </Picker>
        </View>

        <Text style={styles.label}>Conta de destino</Text>
        <View style={styles.pickerWrap}>
          <Picker selectedValue={destinoId} onValueChange={(v) => setDestinoId(v)} style={styles.picker} dropdownIconColor={AppUI.color.text}>
            <Picker.Item label="Selecione" value="" />
            {contas.map((c) => (
              <Picker.Item key={c.id} label={c.nome} value={c.id} />
            ))}
          </Picker>
        </View>

        <TextInput
          placeholder="Valor da transferencia"
          value={valorTransferencia}
          onChangeText={(v) => setValorTransferencia(formatCurrencyInput(v))}
          keyboardType="numeric" selectTextOnFocus
          style={styles.input}
          placeholderTextColor={AppUI.color.textMuted}
        />

        <Pressable
          disabled={savingTransfer}
          onPress={salvarTransferencia}
          style={({ pressed }) => [styles.buttonSecondary, (pressed || savingTransfer) && styles.pressed]}
        >
          <Text style={styles.buttonText}>{savingTransfer ? "Salvando..." : "Transferir"}</Text>
        </Pressable>
      </View>

      <View style={styles.list}>
        {contas.length === 0 ? (
          <Text style={styles.historyEmpty}>Nenhuma conta cadastrada.</Text>
        ) : (
          contas.map((item) => (
            <LinhaConta
              key={item.id}
              conta={item}
              calcularSaldo={calcularSaldo}
              remover={removerConta}
              editarSaldo={abrirEdicao}
              ajustarSaldo={abrirAjusteSaldo}
            />
          ))
        )}

        <View style={styles.historyWrap}>
          <View style={styles.cardBox}>
            <Text style={styles.cardTitle}>Ultimas transferencias</Text>
            {transferencias.length === 0 ? (
              <Text style={styles.historyEmpty}>Nenhuma transferencia registrada.</Text>
            ) : (
              transferencias.slice(0, 8).map((t) => {
                const origem = contas.find((c) => c.id === t.origemId)?.nome || "Conta";
                const destino = contas.find((c) => c.id === t.destinoId)?.nome || "Conta";
                return (
                  <View key={t.id} style={styles.historyRow}>
                    <Text style={styles.historyText}>{origem} -&gt; {destino}</Text>
                    <Text style={styles.historyValue}>{money(Number(t.valor || 0))}</Text>
                  </View>
                );
              })
            )}
          </View>

          <View style={styles.cardBox}>
            <Text style={styles.cardTitle}>Ultimos ajustes de saldo</Text>
            {historicoAjustes.length === 0 ? (
              <Text style={styles.historyEmpty}>Nenhum ajuste registrado.</Text>
            ) : (
              historicoAjustes.map((a) => (
                <View key={a.id + "-" + a.tipo} style={styles.historyRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyText}>Ajuste de saldo - {a.contaNome}</Text>
                    <Text style={styles.historyDate}>{formatDataBR(a.data)}</Text>
                  </View>
                  <Text style={[styles.historyValue, { color: a.tipo === "receita" ? AppUI.color.success : AppUI.color.danger }]}>
                    {a.tipo === "receita" ? "+" : "-"}{money(Number(a.valor || 0))}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      </View>

      <Modal visible={editOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Editar saldo inicial</Text>

            <TextInput
              placeholder="Saldo"
              value={editSaldo}
              onChangeText={(v) => setEditSaldo(formatCurrencyInput(v))}
              keyboardType="numeric" selectTextOnFocus
              style={styles.input}
              placeholderTextColor={AppUI.color.textMuted}
            />

            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditOpen(false)} style={[styles.modalBtn, styles.modalBtnGhost]}>
                <Text style={styles.modalBtnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable disabled={savingEdit} onPress={salvarEdicaoSaldo} style={[styles.modalBtn, styles.modalBtnPrimary, savingEdit && styles.pressed]}>
                <Text style={styles.modalBtnPrimaryText}>{savingEdit ? "Salvando..." : "Salvar"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={ajusteOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Ajuste de saldo</Text>
            <Text style={styles.modalText}>Saldo atual do app: {money(ajusteSaldoAtual)}</Text>

            <TextInput
              placeholder="Saldo atual no banco"
              value={ajusteSaldoBanco}
              onChangeText={(v) => setAjusteSaldoBanco(formatCurrencyInput(v))}
              keyboardType="numeric" selectTextOnFocus
              style={styles.input}
              placeholderTextColor={AppUI.color.textMuted}
            />

            <Text style={styles.modalText}>
              Diferenca sera lancada como receita (positivo) ou despesa (negativo).
            </Text>

            <View style={styles.modalActions}>
              <Pressable onPress={() => setAjusteOpen(false)} style={[styles.modalBtn, styles.modalBtnGhost]}>
                <Text style={styles.modalBtnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable
                disabled={savingAjuste}
                onPress={aplicarAjusteSaldo}
                style={[styles.modalBtn, styles.modalBtnPrimary, savingAjuste && styles.pressed]}
              >
                <Text style={styles.modalBtnPrimaryText}>{savingAjuste ? "Aplicando..." : "Aplicar ajuste"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function LinhaConta({ conta, calcularSaldo, remover, editarSaldo, ajustarSaldo }: any) {
  const [saldo, setSaldo] = useState(0);

  useEffect(() => {
    async function carregarLinha() {
      const valor = await calcularSaldo(conta);
      setSaldo(valor);
    }
    carregarLinha();
  }, [calcularSaldo, conta]);

  return (
    <View style={styles.rowCard}>
      <View style={styles.rowMain}>
        <Text style={styles.rowName}>{conta.nome}</Text>
        <Text style={styles.rowBalance}>{money(saldo)}</Text>
      </View>

      <View style={styles.rowActions}>
        <Pressable onPress={() => editarSaldo(conta)}>
          <Text style={styles.rowAction}>Editar</Text>
        </Pressable>

        <Pressable onPress={() => ajustarSaldo(conta)}>
          <Text style={styles.rowAction}>Ajustar</Text>
        </Pressable>

        <Pressable onPress={() => remover(conta.id)}>
          <Text style={styles.rowRemove}>Remover</Text>
        </Pressable>
      </View>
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
  input: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    backgroundColor: AppUI.color.surface,
    color: AppUI.color.text,
    padding: 12,
    marginTop: 10,
    borderRadius: AppUI.radius.md,
  },
  label: {
    marginTop: 10,
    color: AppUI.color.text,
    fontWeight: "700",
  },
  pickerWrap: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.md,
    marginTop: 6,
  },
  picker: {
    color: AppUI.color.text,
    minHeight: 54,
  },
  cardBox: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.lg,
    padding: 12,
  },
  cardTitle: {
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 16,
  },
  button: {
    backgroundColor: AppUI.color.primary,
    padding: 12,
    borderRadius: AppUI.radius.md,
    marginTop: 10,
    alignItems: "center",
  },
  buttonSecondary: {
    backgroundColor: AppUI.color.accent,
    padding: 12,
    borderRadius: AppUI.radius.md,
    marginTop: 12,
    alignItems: "center",
  },
  buttonText: {
    color: "white",
    fontWeight: "700",
  },
  pageContent: {
    paddingBottom: 24,
  },
  list: {
    marginTop: 12,
  },
  historyWrap: {
    marginTop: 6,
    gap: 10,
  },
  historyRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  historyText: {
    color: AppUI.color.text,
    fontWeight: "600",
  },
  historyDate: {
    color: AppUI.color.textMuted,
    marginTop: 2,
    fontSize: 12,
  },
  historyValue: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  historyEmpty: {
    marginTop: 8,
    color: AppUI.color.textMuted,
  },
  rowCard: {
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.md,
    backgroundColor: AppUI.color.surface,
    gap: 8,
  },
  rowMain: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  rowActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 12,
  },
  rowName: {
    flex: 1,
    fontWeight: "700",
    color: AppUI.color.text,
  },
  rowBalance: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  rowAction: {
    color: AppUI.color.accent,
    fontWeight: "600",
  },
  rowRemove: {
    color: AppUI.color.danger,
    fontWeight: "600",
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
  },
  modalTitle: {
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 18,
  },
  modalText: {
    marginTop: 8,
    color: AppUI.color.text,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  modalBtn: {
    flex: 1,
    borderRadius: AppUI.radius.md,
    paddingVertical: 11,
    alignItems: "center",
  },
  modalBtnGhost: {
    backgroundColor: AppUI.color.background,
    borderWidth: 1,
    borderColor: AppUI.color.border,
  },
  modalBtnGhostText: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  modalBtnPrimary: {
    backgroundColor: AppUI.color.primaryDark,
  },
  modalBtnPrimaryText: {
    color: "white",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});




