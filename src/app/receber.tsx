import { Picker } from "@react-native-picker/picker";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Calendar } from "react-native-calendars";

import {
  listarContasReceber,
  salvarContasReceber,
  type ContaReceber,
} from "./storage/contasReceber";

import { listarCategorias, type Categoria } from "./storage/categorias";
import { listarContasBancarias, type ContaBancaria } from "./storage/contasBancarias";
import { AppUI } from "./constants/ui";
import { currencyInputToNumber, formatCurrencyInput, numberToCurrencyInput } from "./constants/format";

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatBR(dataISO: string) {
  const [y, m, d] = String(dataISO || "").split("-");
  if (!y || !m || !d) return String(dataISO || "");
  return `${d}/${m}/${y}`;
}

function isOverdue(dateISO: string) {
  return String(dateISO || "") < hojeISO();
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

function CalendarModal({
  visible,
  title,
  value,
  onClose,
  onSelect,
}: {
  visible: boolean;
  title: string;
  value: string;
  onClose: () => void;
  onSelect: (dateISO: string) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View
        style={{
          flex: 1,
          backgroundColor: AppUI.color.overlay,
          justifyContent: "center",
          padding: 20,
        }}
      >
        <View style={{ backgroundColor: AppUI.color.surface, borderRadius: 12, padding: 12 }}>
          <Text style={{ fontSize: 16, fontWeight: "bold", marginBottom: 10 }}>
            {title}
          </Text>

          <Calendar
            markedDates={{
              [value]: { selected: true, selectedColor: AppUI.color.primaryDark },
            }}
            onDayPress={(day) => {
              onSelect(day.dateString);
              onClose();
            }}
          />

          <Pressable onPress={onClose} style={{ marginTop: 10, padding: 12 }}>
            <Text style={{ textAlign: "center", fontWeight: "bold" }}>Fechar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export default function Receber() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isCompact = width < 640;
  const params = useLocalSearchParams() as any;
  const pendente = params.pendente;
  const mes = params.mes as string | undefined;

  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("0,00");

  const [categoria, setCategoria] = useState("");
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([]);
  const [contaId, setContaId] = useState("");

  const [dataAtual, setDataAtual] = useState(hojeISO());
  const [dataPrevista, setDataPrevista] = useState(hojeISO());

  const [showAtual, setShowAtual] = useState(false);
  const [showPrev, setShowPrev] = useState(false);

  // filtro por periodo
  const [rangeStart, setRangeStart] = useState<string>("");
  const [rangeEnd, setRangeEnd] = useState<string>("");

  const [showStart, setShowStart] = useState(false);
  const [showEnd, setShowEnd] = useState(false);

  const [lista, setLista] = useState<ContaReceber[]>([]);

  // edicao
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<string>("");
  const [editDescricao, setEditDescricao] = useState("");
  const [editValor, setEditValor] = useState("0,00");
  const [editCategoria, setEditCategoria] = useState("");
  const [editContaId, setEditContaId] = useState("");
  const [editDataAtual, setEditDataAtual] = useState(hojeISO());
  const [editDataPrevista, setEditDataPrevista] = useState(hojeISO());
  const [editShowAtual, setEditShowAtual] = useState(false);
  const [editShowPrev, setEditShowPrev] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);
  const [recebidoNoCadastro, setRecebidoNoCadastro] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [pendente, mes])
  );

  async function carregar() {
    const dados = await listarContasReceber();
    const listaCategorias = await listarCategorias();
    const listaContasBancarias = await listarContasBancarias();

    const cats = listaCategorias.filter((c) => c.tipo === "receita");
    setCategorias(cats);
    if (!categoria && cats.length > 0) setCategoria(cats[0].nome);
    setContasBancarias(listaContasBancarias);
    if (!contaId && listaContasBancarias.length > 0) setContaId(listaContasBancarias[0].id);

    if (mes) {
      const r = monthRange(mes);
      setRangeStart(r.start);
      setRangeEnd(r.end);
    }

    setLista(dados);
  }

  const listaFiltradaOrdenada = useMemo(() => {
    let out: any[] = [...(lista as any[])];

    if (pendente) out = out.filter((r) => !r.recebido);

    if (rangeStart && rangeEnd) {
      out = out.filter((r) => {
        const dv = String(r.dataPrevista || "");
        return dv >= rangeStart && dv <= rangeEnd;
      });
    }

    out.sort((a, b) => {
      const av = String(a.dataPrevista || "");
      const bv = String(b.dataPrevista || "");
      const ao = !a.recebido && isOverdue(av);
      const bo = !b.recebido && isOverdue(bv);
      if (ao !== bo) return ao ? -1 : 1;
      if (av !== bv) return av < bv ? -1 : 1;
      return String(a.descricao || "").localeCompare(String(b.descricao || ""));
    });

    return out as any[];
  }, [lista, pendente, rangeStart, rangeEnd]);

  const resumoPeriodo = useMemo(() => {
    return listaFiltradaOrdenada.reduce(
      (acc, item: any) => {
        const valorItem = Number(item.valor || 0);
        acc.total += valorItem;

        if (item.recebido) {
          acc.recebido += valorItem;
          return acc;
        }

        acc.pendente += valorItem;
        if (isOverdue(item.dataPrevista)) {
          acc.vencido += valorItem;
        } else {
          acc.aVencer += valorItem;
        }
        return acc;
      },
      { pendente: 0, aVencer: 0, vencido: 0, recebido: 0, total: 0 }
    );
  }, [listaFiltradaOrdenada]);

  async function adicionar() {
    const valorNumero = currencyInputToNumber(valor);
    if (!descricao || valorNumero <= 0) {
      Alert.alert("Preencha descri\u00E7\u00E3o e valor");
      return;
    }
    if (!categoria) {
      Alert.alert("Cadastre categorias de receita em Gerenciar Categorias");
      return;
    }

    setSavingAdd(true);
    try {
      const todas: any[] = await listarContasReceber();

      const nova: any = {
        id: Date.now().toString(),
        descricao,
        valor: valorNumero,
        categoria,
        contaId,
        dataAtual,
        dataPrevista,
        recebido: recebidoNoCadastro,
      };

      await salvarContasReceber([nova, ...todas]);

      setDescricao("");
      setValor("0,00");
      setDataAtual(hojeISO());
      setDataPrevista(hojeISO());
      setRecebidoNoCadastro(false);
      setLista(await listarContasReceber());
    } finally {
      setSavingAdd(false);
    }
  }

  async function toggleStatus(id: string) {
    const todas: any[] = await listarContasReceber();
    const hoje = hojeISO();
    const novaLista = todas.map((it) => {
      if (it.id !== id) return it;

      const proximoRecebido = !it.recebido;
      if (proximoRecebido) {
        return { ...it, recebido: true, dataAtual: hoje };
      }

      return { ...it, recebido: false };
    });

    await salvarContasReceber(novaLista);
    setLista(await listarContasReceber());
  }

  function abrirEdicao(item: any) {
    setEditId(item.id);
    setEditDescricao(String(item.descricao || ""));
    setEditValor(numberToCurrencyInput(Number(item.valor ?? 0)));
    setEditCategoria(String(item.categoria || categoria || ""));
    setEditContaId(String(item.contaId || contaId || ""));
    setEditDataAtual(String(item.dataAtual || hojeISO()));
    setEditDataPrevista(String(item.dataPrevista || hojeISO()));
    setEditOpen(true);
  }

  async function salvarEdicao() {
    const valorEditado = currencyInputToNumber(editValor);
    if (!editDescricao || valorEditado <= 0) {
      Alert.alert("Preencha descri\u00E7\u00E3o e valor");
      return;
    }
    setSavingEdit(true);
    try {
      const todas: any[] = await listarContasReceber();
      const novaLista = todas.map((it) =>
        it.id === editId ? {
              ...it,
              descricao: editDescricao,
              valor: valorEditado,
              categoria: editCategoria,
              contaId: editContaId,
              dataAtual: editDataAtual,
              dataPrevista: editDataPrevista,
            }
          : it
      );
      await salvarContasReceber(novaLista);
      setEditOpen(false);
      setLista(await listarContasReceber());
    } finally {
      setSavingEdit(false);
    }
  }

  async function apagar(id: string) {
    const confirmar = () => {
      if (Platform.OS === "web" && typeof globalThis.confirm === "function") {
        return globalThis.confirm("Tem certeza que deseja apagar este item?");
      }
      return true;
    };

    if (Platform.OS === "web") {
      if (!confirmar()) return;
      const todas: any[] = await listarContasReceber();
      const novaLista = todas.filter((it) => it.id !== id);
      await salvarContasReceber(novaLista);
      setLista(await listarContasReceber());
      return;
    }

    Alert.alert("Apagar", "Tem certeza que deseja apagar este item?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: async () => {
          const todas: any[] = await listarContasReceber();
          const novaLista = todas.filter((it) => it.id !== id);
          await salvarContasReceber(novaLista);
          setLista(await listarContasReceber());
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760, paddingBottom: Math.max(insets.bottom + 72, 104) }]}>
      <Text style={{ fontSize: 24, fontWeight: "bold" }}>
        {pendente ? "Receitas Pendentes" : "Receitas"}
      </Text>

      {/* Formulario (some quando pendente=1) */}
      {!pendente && (
        <>
          <TextInput placeholder={"Descri\u00E7\u00E3o"} value={descricao} onChangeText={setDescricao} style={input} />
          <TextInput placeholder="Valor" value={valor} onChangeText={(v) => setValor(formatCurrencyInput(v))} keyboardType="numeric" selectTextOnFocus style={input} />

          <Text style={label}>Categoria</Text>
          <View style={pickerContainer}>
            <Picker selectedValue={categoria} onValueChange={(v) => setCategoria(v)} style={styles.picker} dropdownIconColor={AppUI.color.text}>
              {categorias.map((c) => (
                <Picker.Item key={c.id} label={c.nome} value={c.nome} />
              ))}
            </Picker>
          </View>

          <Text style={label}>Conta</Text>
          <View style={pickerContainer}>
            <Picker selectedValue={contaId} onValueChange={(v) => setContaId(v)} style={styles.picker} dropdownIconColor={AppUI.color.text}>
              <Picker.Item label="Sem conta" value="" />
              {contasBancarias.map((cb) => (
                <Picker.Item key={cb.id} label={cb.nome} value={cb.id} />
              ))}
            </Picker>
          </View>

          <Pressable onPress={() => setShowAtual(true)} style={inputLike}>
            <Text>Data Atual: {formatBR(dataAtual)}</Text>
          </Pressable>

          <Pressable onPress={() => setShowPrev(true)} style={inputLike}>
            <Text>Data prevista: {formatBR(dataPrevista)}</Text>
          </Pressable>


          <View style={{ flexDirection: isCompact ? "column" : "row", alignItems: isCompact ? "flex-start" : "center", marginTop: 14, gap: isCompact ? 8 : 0 }}>
            <Text style={{ fontWeight: "bold" }}>Marcar como recebido</Text>
            <View style={{ width: 12 }} />
            <Switch value={recebidoNoCadastro} onValueChange={setRecebidoNoCadastro} />
          </View>
          <Pressable onPress={adicionar} style={btnGreen}>
            <Text style={{ color: "white", fontWeight: "bold" }}>Adicionar</Text>
          </Pressable>
        </>
      )}

      {/* Filtro por per\u00EDodo */}
      <View style={[box, { marginTop: 12 }]}>
        <Text style={{ fontWeight: "bold" }}>{"Filtro por per\u00EDodo"}</Text>

        <View style={{ flexDirection: isCompact ? "column" : "row", gap: 10, marginTop: 10 }}>
          <Pressable onPress={() => setShowStart(true)} style={[inputLike, { flex: 1 }]}>
            <Text>De: {rangeStart ? formatBR(rangeStart) : "-"}</Text>
          </Pressable>
          <Pressable onPress={() => setShowEnd(true)} style={[inputLike, { flex: 1 }]}>
            <Text>{"At\u00E9"}: {rangeEnd ? formatBR(rangeEnd) : "-"}</Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: isCompact ? "column" : "row", gap: 10, marginTop: 10 }}>
          <Pressable
            onPress={() => {
              const r = monthRange(monthKey(new Date()));
              setRangeStart(r.start);
              setRangeEnd(r.end);
            }}
            style={[miniBtn, { backgroundColor: AppUI.color.background }]}
          >
            <Text style={{ fontWeight: "bold" }}>{"Este m\u00EAs"}</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setRangeStart("");
              setRangeEnd("");
            }}
            style={[miniBtn, { backgroundColor: AppUI.color.background }]}
          >
            <Text style={{ fontWeight: "bold" }}>Limpar</Text>
          </Pressable>
        </View>
      </View>

      <View style={[box, styles.summaryBox]}>
        <Text style={styles.summaryTitle}>Resumo do período</Text>
        <View style={styles.summaryGrid}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Pendente</Text>
            <Text style={[styles.summaryValue, { color: AppUI.color.warning }]}>{money(resumoPeriodo.pendente)}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>A vencer</Text>
            <Text style={[styles.summaryValue, { color: AppUI.color.primaryDark }]}>{money(resumoPeriodo.aVencer)}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Vencido</Text>
            <Text style={[styles.summaryValue, { color: AppUI.color.danger }]}>{money(resumoPeriodo.vencido)}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Recebido</Text>
            <Text style={[styles.summaryValue, { color: AppUI.color.success }]}>{money(resumoPeriodo.recebido)}</Text>
          </View>
        </View>
        <View style={styles.summaryTotalRow}>
          <Text style={styles.summaryTotalLabel}>Total do período</Text>
          <Text style={styles.summaryTotalValue}>{money(resumoPeriodo.total)}</Text>
        </View>
      </View>


      {/* Lista */}
      {listaFiltradaOrdenada.length === 0 ? (
        <Text style={{ marginTop: 12, color: AppUI.color.textMuted }}>Nenhuma receita encontrada.</Text>
      ) : (
        <View style={{ marginTop: 12 }}>
          {listaFiltradaOrdenada.map((item: any) => {
            const overdue = !item.recebido && isOverdue(item.dataPrevista);
            const bg = item.recebido ? AppUI.color.successSoft : overdue ? AppUI.color.dangerSoft : AppUI.color.warningSoft;
            const contaNome = contasBancarias.find((cb) => cb.id === item.contaId)?.nome || "Sem conta";

            return (
              <View key={item.id} style={[card, { backgroundColor: bg }]}>
                <Text numberOfLines={2} style={styles.itemTitle}>
                  {item.descricao} - {item.categoria}
                </Text>
                <Text numberOfLines={1} style={styles.itemMeta}>R$ {Number(item.valor || 0).toFixed(2)} | Conta: {contaNome}</Text>
                <Text>
                  {item.recebido ? "Recebido" : overdue ? "Vencida" : "Pendente"} - Prevista:{" "}
                  {formatBR(item.dataPrevista)}
                </Text>
                <View style={styles.actionRow}>
                  <Pressable onPress={() => toggleStatus(item.id)}>
                    <Text style={styles.actionLink}>
                      {item.recebido ? "Desmarcar" : "Marcar recebido"}
                    </Text>
                  </Pressable>
                  <Text style={styles.actionDivider}>|</Text>
                  <Pressable onPress={() => abrirEdicao(item)}>
                    <Text style={styles.actionLink}>Editar</Text>
                  </Pressable>
                  <Text style={styles.actionDivider}>|</Text>
                  <Pressable onPress={() => apagar(item.id)}>
                    <Text style={[styles.actionLink, styles.actionDanger]}>Apagar</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Calendarios do Formulario */}
      <CalendarModal
        visible={showAtual}
        title="Selecionar Data Atual"
        value={dataAtual}
        onClose={() => setShowAtual(false)}
        onSelect={setDataAtual}
      />
      <CalendarModal
        visible={showPrev}
        title="Selecionar Data a vencer"
        value={dataPrevista}
        onClose={() => setShowPrev(false)}
        onSelect={setDataPrevista}
      />
      <CalendarModal
        visible={showStart}
        title="Filtro: Data inicial"
        value={rangeStart || hojeISO()}
        onClose={() => setShowStart(false)}
        onSelect={setRangeStart}
      />
      <CalendarModal
        visible={showEnd}
        title="Filtro: Data final"
        value={rangeEnd || hojeISO()}
        onClose={() => setShowEnd(false)}
        onSelect={setRangeEnd}
      />

      {/* Modal de edicao */}
      <Modal visible={editOpen} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: AppUI.color.overlay, justifyContent: "center", padding: 20 }}>
          <View style={{ backgroundColor: AppUI.color.surface, borderRadius: 12, padding: 14 }}>
            <Text style={{ fontSize: 18, fontWeight: "bold" }}>Editar Receita</Text>

            <TextInput
              placeholder={"Descri\u00E7\u00E3o"}
              value={editDescricao}
              onChangeText={setEditDescricao}
              style={input}
            />

            <TextInput
              placeholder="Valor"
              value={editValor}
              onChangeText={setEditValor}
              keyboardType="numeric" selectTextOnFocus
              style={input}
            />

            <Text style={label}>Categoria</Text>
            <View style={pickerContainer}>
              <Picker selectedValue={editCategoria} onValueChange={(v) => setEditCategoria(v)} style={styles.picker} dropdownIconColor={AppUI.color.text}>
                {categorias.map((c) => (
                  <Picker.Item key={c.id} label={c.nome} value={c.nome} />
                ))}
              </Picker>
            </View>

            <Text style={label}>Conta</Text>
            <View style={pickerContainer}>
              <Picker selectedValue={editContaId} onValueChange={(v) => setEditContaId(v)} style={styles.picker} dropdownIconColor={AppUI.color.text}>
                <Picker.Item label="Sem conta" value="" />
                {contasBancarias.map((cb) => (
                  <Picker.Item key={cb.id} label={cb.nome} value={cb.id} />
                ))}
              </Picker>
            </View>

            <Pressable onPress={() => setEditShowAtual(true)} style={inputLike}>
              <Text>Data Atual: {formatBR(editDataAtual)}</Text>
            </Pressable>

            <Pressable onPress={() => setEditShowPrev(true)} style={inputLike}>
              <Text>Data prevista: {formatBR(editDataPrevista)}</Text>
            </Pressable>

            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <Pressable onPress={() => setEditOpen(false)} style={[miniBtn, { flex: 1, backgroundColor: AppUI.color.background }]}>
                <Text style={{ fontWeight: "bold", textAlign: "center" }}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={salvarEdicao} style={[miniBtn, { flex: 1, backgroundColor: AppUI.color.primaryDark }]}>
                <Text style={{ fontWeight: "bold", textAlign: "center", color: "white" }}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <CalendarModal
        visible={editShowAtual}
        title="Editar: Data Atual"
        value={editDataAtual}
        onClose={() => setEditShowAtual(false)}
        onSelect={setEditDataAtual}
      />
      <CalendarModal
        visible={editShowPrev}
        title="Editar: Data a vencer"
        value={editDataPrevista}
        onClose={() => setEditShowPrev(false)}
        onSelect={setEditDataPrevista}
      />
    </ScrollView>
  );
}

const input = {
  borderWidth: 1,
  borderColor: AppUI.color.borderStrong,
  backgroundColor: AppUI.color.surface,
  color: AppUI.color.text,
  padding: 14,
  marginTop: 12,
  borderRadius: AppUI.radius.md,
};

const inputLike = {
  borderWidth: 1,
  borderColor: AppUI.color.borderStrong,
  backgroundColor: AppUI.color.surface,
  padding: 14,
  marginTop: 12,
  borderRadius: AppUI.radius.md,
};

const pickerContainer = {
  borderWidth: 1,
  borderColor: AppUI.color.borderStrong,
  backgroundColor: AppUI.color.surface,
  borderRadius: AppUI.radius.md,
  marginTop: 12,
};

const label = { marginTop: 10, fontWeight: "bold" as const, color: AppUI.color.text };

const btnGreen = {
  backgroundColor: AppUI.color.success,
  padding: 16,
  borderRadius: AppUI.radius.md,
  marginTop: 16,
  alignItems: "center" as const,
};

const card = {
  padding: 14,
  marginTop: 12,
  borderRadius: AppUI.radius.md,
  borderWidth: 1,
  borderColor: AppUI.color.border,
};

const box = {
  borderWidth: 1,
  borderColor: AppUI.color.border,
  backgroundColor: AppUI.color.surface,
  borderRadius: AppUI.radius.lg,
  padding: 12,
};

const miniBtn = {
  paddingVertical: 12,
  paddingHorizontal: 12,
  borderRadius: AppUI.radius.md,
  alignItems: "center" as const,
  borderWidth: 1,
  borderColor: AppUI.color.border,
};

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
  },
  picker: {
    color: AppUI.color.text,
    minHeight: 54,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  actionLink: {
    color: AppUI.color.primaryDark,
    fontSize: 12,
    fontWeight: "700",
  },
  actionDanger: {
    color: AppUI.color.danger,
  },
  actionDivider: {
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  itemTitle: {
    fontWeight: "700",
    color: AppUI.color.text,
    lineHeight: 19,
  },
  itemMeta: {
    marginTop: 4,
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  summaryBox: {
    marginTop: 12,
  },
  summaryTitle: {
    color: AppUI.color.text,
    fontSize: 15,
    fontWeight: "800",
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  summaryItem: {
    flexGrow: 1,
    flexBasis: "48%",
    backgroundColor: AppUI.color.background,
    borderRadius: AppUI.radius.md,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    padding: 10,
  },
  summaryLabel: {
    color: AppUI.color.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  summaryValue: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: "800",
  },
  summaryTotalRow: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  summaryTotalLabel: {
    color: AppUI.color.text,
    fontWeight: "800",
  },
  summaryTotalValue: {
    color: AppUI.color.text,
    fontWeight: "800",
  },
});






























































