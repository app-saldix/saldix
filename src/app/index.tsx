import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { Directory, File } from "expo-file-system";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  BackHandler,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import * as XLSX from "xlsx";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandMark } from "./components/BrandMark";
import { AppUI } from "./constants/ui";
import { listarCompras, type CompraCartao } from "./storage/comprasCartao";
import { listarContas, type ContaPagar } from "./storage/contasPagar";
import { listarContasReceber, type ContaReceber } from "./storage/contasReceber";
import { listarContasBancarias, type ContaBancaria } from "./storage/contasBancarias";
import { DATA_KEYS, ensureDailyBackup, getManualBackupSnapshotMeta, restoreFromValidatedData, restoreManualBackupSnapshot, saveManualBackupSnapshot, validateBackupPayload } from "./storage/reliability";

type Transferencia = {
  id: string;
  origemId: string;
  destinoId: string;
  valor: number;
  data?: string;
};

function monthKey(Date: Date) {
  return `${Date.getFullYear()}-${String(Date.getMonth() + 1).padStart(2, "0")}`;
}

function addMonths(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKey(d);
}

function formatMonthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const namês = [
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
  return `${namês[m - 1]} / ${y}`;
}

function getYMFromAnyDAtéString(value: any): string {
  const s = String(value || "");
  return s.length >= 7 ? s.slice(0, 7) : "";
}

function isMonthOnOrBefore(ym: string, targetYm: string) {
  return !!ym && ym <= targetYm;
}

function money(value: number) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const APP_PASSWORD_KEY = "@app_password";
const HIDE_VALUES_KEY = "@hide_values";

export default function Dashboard() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const androidBottomOffset = Platform.OS === "android" ? 42 : 0;
  const isWide = width >= 860;
  const stackOverview = width < 480;

  const [pagar, setPagar] = useState<ContaPagar[]>([]);
  const [receber, setReceber] = useState<ContaReceber[]>([]);
  const [compras, setCompras] = useState<CompraCartao[]>([]);
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [transferencias, setTransferencias] = useState<Transferencia[]>([]);
  const [mês, setmês] = useState(monthKey(new Date()));
  const [configOpen, setConfigOpen] = useState(false);
  const [senhaOpen, setSenhaOpen] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [repetirSenha, setRepetirSenha] = useState("");
  const [temSenhaCadastrada, setTemSenhaCadastrada] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [hideValues, setHideValues] = useState(false);
  const [cardPress, setCardPress] = useState<"receita" | "despesa" | null>(null);
  const isWeb = Platform.OS === "web" && typeof document !== "undefined";

  const carregar = useCallback(async () => {
    setPagar(await listarContas());
    setReceber(await listarContasReceber());
    setCompras(await listarCompras());
    setContas(await listarContasBancarias());
    const rawTransferencias = await AsyncStorage.getItem("@transferencias");
    setTransferencias(rawTransferencias ? (JSON.parse(rawTransferencias) as Transferencia[]) : []);
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
      ensureDailyBackup();
    }, [carregar])
  );

  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem(HIDE_VALUES_KEY).then((v) => setHideValues(v === "1"));
    }, [])
  );

  function displayMoney(value: number) {
    return hideValues ? "R$ ****" : money(value);
  }

  function abrirTela(path: string) {
    setFabOpen(false);
    setTimeout(() => {
      router.push(path as any);
    }, 60);
  }

  async function alternarOcultarValores() {
    const next = !hideValues;
    setHideValues(next);
    await AsyncStorage.setItem(HIDE_VALUES_KEY, next ? "1" : "0");
  }
  async function zerarDadosTeste() {
    const confirmar = async () => {
      if (Platform.OS === "web" && typeof globalThis.confirm === "function") {
        return globalThis.confirm("Todos os dados serão apagados permanentemente tem certeza?");
      }
      return new Promise<boolean>((resolve) => {
        Alert.alert("Reset Default", "Todos os dados serão apagados permanentemente tem certeza?", [
          { text: "Nao", style: "cancel", onPress: () => resolve(false) },
          { text: "Sim", style: "destructive", onPress: () => resolve(true) },
        ]);
      });
    };

    const ok = await confirmar();
    if (!ok) return;

    await AsyncStorage.multiRemove([...DATA_KEYS]);
    setmês(monthKey(new Date()));
    await carregar();
  }

  async function backupDados() {
    const entries = await AsyncStorage.multiGet([...DATA_KEYS]);
    const data: Record<string, string | null> = {};
    for (const [k, v] of entries) data[k] = v;

    const payload = {
      app: "saldix",
      exportedAt: new Date().toISOString(),
      data,
    };

    if (!isWeb) {
      try {
        await saveManualBackupSnapshot();

        const targetDir = await Directory.pickDirectoryAsync();
        const fileName = `backup-saldix-${new Date().toISOString().slice(0, 10)}.json`;
        const existing = targetDir.list().find((entry) => entry instanceof File && entry.name === fileName);
        if (existing && existing instanceof File) {
          existing.delete();
        }
        const file = targetDir.createFile(fileName, "application/json");
        file.write(JSON.stringify(payload, null, 2));

        Alert.alert("Backup", `Backup salvo em ${fileName}. Guarde esse arquivo para restaurar após reinstalar o app.`);
      } catch {
        Alert.alert("Backup", "Backup interno salvo, mas o arquivo externo não foi criado. Tente novamente e escolha uma pasta como Download.");
      }
      return;
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "backup-saldix-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }



  async function exportarXlsDados() {
    if (!isWeb) {
      Alert.alert("XLS", "exportação XLS disponivel apenas no Web por enquanto.");
      return;
    }

    try {
      const parseArray = (raw: string | null): any[] => {
        if (!raw) return [];
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      };

      const parseObject = (raw: string | null): Record<string, any> => {
        if (!raw) return {};
        try {
          const parsed = JSON.parse(raw);
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
          return {};
        }
      };

      const rawPairs = await AsyncStorage.multiGet([
        "@Cartões",
        "@categorias",
        "@metas_mensais",
        "@meta_reserva",
        "@transferencias",
      ]);

      const rawMap: Record<string, string | null> = {};
      rawPairs.forEach(([k, v]) => {
        rawMap[k] = v;
      });

      const Cartões = parseArray(rawMap["@Cartões"] ?? null);
      const categorias = parseArray(rawMap["@categorias"] ?? null);
      const metasMensais = parseObject(rawMap["@metas_mensais"] ?? null);
      const metaReserva = Number(rawMap["@meta_reserva"] || 0) || 0;
      const transferencias = parseArray(rawMap["@transferencias"] ?? null);

      const contaNomeById: Record<string, string> = {};
      contas.forEach((c) => {
        contaNomeById[c.id] = c.nome;
      });

      const CartaoById: Record<string, any> = {};
      Cartões.forEach((c: any) => {
        CartaoById[String(c.id)] = c;
      });

      const wb = XLSX.utils.book_new();

      const appendSheet = (name: string, rows: Record<string, any>[]) => {
        const data = rows.length > 0 ? rows : [{ Info: "Sem dados" }];
        const ws = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, name);
      };

      appendSheet("Resumo", [
        { Indicador: "Data de exportação", Valor: new Date().toISOString().slice(0, 19).replace("T", " ") },
        { Indicador: "mês visualizado no app", Valor: formatMonthLabel(mês) },
        { Indicador: "Saldo do mês", Valor: saldoDomês },
        { Indicador: "Saldo total", Valor: saldoContasCadastradas },
        { Indicador: "Receitas pendentes (mês)", Valor: pendReceitasmês },
        { Indicador: "Despesas pendentes (mês)", Valor: pendDespesasmês },
        { Indicador: "Cartao pendente (mês)", Valor: pendCartaomês },
      ]);

      appendSheet(
        "Contas",
        contas.map((c) => ({
          Conta: c.nome,
          "Saldo inicial": Number(c.saldoInicial || 0),
        }))
      );

      appendSheet(
        "Receitas",
        receber.map((r) => ({
          Descricao: r.descricao,
          Valor: Number(r.valor || 0),
          Recebido: r.recebido ? "Sim" : "Não",
          Data: r.dataPrevista,
          CAtégoria: String((r as any).cAtégoria || "Outros"),
          Conta: r.contaId ? contaNomeById[r.contaId] || "Conta nao encontrada" : "Sem conta",
        }))
      );

      appendSheet(
        "Despesas",
        pagar.map((p) => ({
          Descricao: p.descricao,
          Valor: Number(p.valor || 0),
          Pago: p.pago ? "Sim" : "Não",
          Vencimento: p.vencimento,
          CAtégoria: String((p as any).cAtégoria || "Outros"),
          Conta: p.contaId ? contaNomeById[p.contaId] || "Conta nao encontrada" : "Sem conta",
        }))
      );

      appendSheet(
        "Cartões",
        Cartões.map((c: any) => ({
          Nome: String(c.nome || ""),
          Banco: String(c.banco || ""),
          "Ultimos 4": String(c.ultimos4 || ""),
          "Limite (R$)": Number(c.limite || 0),
          "Dia vencimento": Number(c.diaVencimento || 1),
        }))
      );

      appendSheet(
        "Compras Cartao",
        compras.map((cp: any) => {
          const card = CartaoById[String(cp.CartaoId)] || {};
          return {
            Descricao: String(cp.descricao || "Compra"),
            Cartao: String(card.nome || "Cartao"),
            Banco: String(card.banco || ""),
            Parcela: `${Number(cp.parcelaAtual || 1)}/${Number(cp.totalParcelas || 1)}`,
            "Valor parcela": Number(cp.valorParcela || 0),
            "mês referencia": String(cp.mesReferencia || ""),
            Pago: cp.pago ? "Sim" : "Não",
          };
        })
      );

      appendSheet(
        "Transferencias",
        transferencias.map((t: any) => ({
          Data: String(t.data || ""),
          Origem: contaNomeById[String(t.origemId)] || "Conta nao encontrada",
          Destino: contaNomeById[String(t.destinoId)] || "Conta nao encontrada",
          Valor: Number(t.valor || 0),
        }))
      );

      const metasRows = Object.keys(metasMensais)
        .sort()
        .map((k) => ({
          mês: k,
          "Meta despesa": Number(metasMensais[k]?.metaDespesa || 0),
        }));
      metasRows.push({ mês: "Meta reserva total", "Meta despesa": metaReserva });
      appendSheet("Metas", metasRows);

      appendSheet(
        "categorias",
        categorias.map((c: any) => ({
          Nome: String(c.nome || ""),
          Tipo: String(c.tipo || ""),
        }))
      );

      XLSX.writeFile(wb, `dados-saldix-${new Date().toISOString().slice(0, 10)}.xls`, {
        bookType: "biff8",
      });
    } catch (e) {
      Alert.alert("XLS", "Falha ao gerar arquivo XLS.");
      console.log("Erro ao exportar XLS:", e);
    }
  }

  async function restaurarDados() {
    if (!isWeb) {
      const escolha = await new Promise<"arquivo" | "interno" | "cancelar">((resolve) => {
        Alert.alert(
          "Restaurar backup",
          "Escolha se deseja restaurar um arquivo salvo fora do app ou o backup interno do dispositivo.",
          [
            { text: "Cancelar", style: "cancel", onPress: () => resolve("cancelar") },
            { text: "Backup interno", onPress: () => resolve("interno") },
            { text: "Arquivo", onPress: () => resolve("arquivo") },
          ]
        );
      });
      if (escolha === "cancelar") return;

      try {
        if (escolha === "arquivo") {
          const selected = await File.pickFileAsync(undefined, "application/json");
          const picked = Array.isArray(selected) ? selected[0] : selected;
          if (!picked) return;

          const text = await picked.text();
          const parsed = JSON.parse(text);
          const validAtéd = validateBackupPayload(parsed);
          if (!validAtéd.ok) {
            Alert.alert("Restaurar", "Arquivo de backup invalido.");
            return;
          }

          await restoreFromValidatedData(validAtéd.data);
          setmês(monthKey(new Date()));
          await carregar();
          Alert.alert("Restaurar", "Backup restaurado com sucesso.");
          return;
        }

        const meta = await getManualBackupSnapshotMeta();
        if (!meta) {
          Alert.alert("Restaurar", "Nenhum backup manual foi salvo neste dispositivo.");
          return;
        }

        const confirmado = await new Promise<boolean>((resolve) => {
          Alert.alert(
            "Restaurar backup interno",
            `Restaurar o backup salvo em ${new Date(meta.createdAt).toLocaleString("pt-BR")} vai substituir os dados atuais. Deseja continuar?`,
            [
              { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
              { text: "Restaurar", style: "destructive", onPress: () => resolve(true) },
            ]
          );
        });
        if (!confirmado) return;

        const result = await restoreManualBackupSnapshot();
        if (!result.ok) {
          Alert.alert("Restaurar", result.reason);
          return;
        }

        setmês(monthKey(new Date()));
        await carregar();
        Alert.alert("Restaurar", "Backup restaurado com sucesso.");
      } catch {
        Alert.alert("Restaurar", "Falha ao restaurar o backup.");
      }
      return;
    }

    const confirmado =
      typeof globalThis.confirm === "function"
        ? globalThis.confirm("Restaurar backup vai substituir os dados atuais. Deseja continuar?")
        : true;
    if (!confirmado) return;

    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";

    input.onchange = async () => {
      try {
        const file = input.files?.[0];
        if (!file) return;

        const text = await file.text();
        const parsed = JSON.parse(text);
        const validAtéd = validateBackupPayload(parsed);
        if (!validAtéd.ok) {
          Alert.alert("Restaurar", "Arquivo de backup invalido.");
          return;
        }

        await restoreFromValidatedData(validAtéd.data);

        setmês(monthKey(new Date()));
        await carregar();
        Alert.alert("Restaurar", "Backup restaurado com sucesso.");
      } catch {
        Alert.alert("Restaurar", "Falha ao restaurar o backup.");
      }
    };

    input.click();
  }

  async function abrirSenhaModal() {
    const atual = await AsyncStorage.getItem(APP_PASSWORD_KEY);
    setTemSenhaCadastrada(!!atual);
    setSenhaAtual("");
    setNovaSenha("");
    setRepetirSenha("");
    setSenhaOpen(true);
  }

  async function salvarSenhaApp() {
    const senhaSalva = (await AsyncStorage.getItem(APP_PASSWORD_KEY)) || "";

    if (senhaSalva) {
      if (!senhaAtual.trim()) {
        Alert.alert("Senha", "Informe a senha atual.");
        return;
      }
      if (senhaAtual !== senhaSalva) {
        Alert.alert("Senha", "Senha atual incorreta.");
        return;
      }
    }

    const nova = novaSenha.trim();
    const repetir = repetirSenha.trim();

    if (!nova && !repetir) {
      if (senhaSalva) {
        await AsyncStorage.removeItem(APP_PASSWORD_KEY);
        setSenhaOpen(false);
        Alert.alert("Senha", "Senha removida. O app ficará sem senha.");
      } else {
        setSenhaOpen(false);
        Alert.alert("Senha", "App continua sem senha.");
      }
      return;
    }

    if (nova !== repetir) {
      Alert.alert("Senha", "Nova senha e repetir senha devem ser iguais.");
      return;
    }

    if (!nova) {
      Alert.alert("Senha", "Informe a nNova senha.");
      return;
    }

    await AsyncStorage.setItem(APP_PASSWORD_KEY, nova);
    setSenhaOpen(false);
    Alert.alert("Senha", "Senha salva com sucesso.");
  }

  const receitamês = useMemo(() => {
    return receber
      .filter((r: any) => {
        if (!r.recebido) return false;
        const ym = getYMFromAnyDAtéString(r.dataAtual || r.dataPrevista);
        return ym === mês;
      })
      .reduce((s: number, i: any) => s + (Number(i.valor) || 0), 0);
  }, [receber, mês]);

  const despesamês = useMemo(() => {
    return pagar
      .filter((p: any) => {
        if (!p.pago) return false;
        const ym = getYMFromAnyDAtéString(p.dataAtual || p.vencimento);
        return ym === mês;
      })
      .reduce((s: number, i: any) => s + (Number(i.valor) || 0), 0);
  }, [pagar, mês]);

  const faturamês = useMemo(() => {
    return compras
      .filter((c: any) => c.mesReferencia === mês)
      .reduce((s: number, i: any) => s + (Number(i.valorParcela) || 0), 0);
  }, [compras, mês]);

  const pendReceitasmês = useMemo(() => {
    return receber.filter((r: any) => !r.recebido && getYMFromAnyDAtéString(r.dataPrevista) === mês).length;
  }, [receber, mês]);

  const pendDespesasmês = useMemo(() => {
    return pagar.filter((p: any) => !p.pago && getYMFromAnyDAtéString(p.vencimento) === mês).length;
  }, [pagar, mês]);

  const pendCartaomês = useMemo(() => {
    return compras.filter((c: any) => !c.pago && c.mesReferencia === mês).length;
  }, [compras, mês]);

  const saldoDomês = receitamês - despesamês - faturamês;

  const saldosPorConta = useMemo(() => {
    return contas
      .map((conta) => {
        const recebido = receber
          .filter((r: any) => r.recebido && r.contaId === conta.id)
          .reduce((s: number, i: any) => s + (Number(i.valor) || 0), 0);

        const pago = pagar
          .filter((p: any) => p.pago && p.contaId === conta.id)
          .reduce((s: number, i: any) => s + (Number(i.valor) || 0), 0);

        const saidaTransferencias = transferencias
          .filter((t: any) => t.origemId === conta.id)
          .reduce((s: number, i: any) => s + (Number(i.valor) || 0), 0);

        const entradaTransferencias = transferencias
          .filter((t: any) => t.destinoId === conta.id)
          .reduce((s: number, i: any) => s + (Number(i.valor) || 0), 0);

        return {
          id: conta.id,
          nome: conta.nome,
          saldo: conta.saldoInicial + recebido - pago - saidaTransferencias + entradaTransferencias,
        };
      })
      .sort((a, b) => b.saldo - a.saldo);
  }, [contas, receber, pagar, transferencias]);

  const saldoContasCadastradas = useMemo(() => {
    return saldosPorConta.reduce((s, c) => s + (Number(c.saldo) || 0), 0);
  }, [saldosPorConta]);

  return (
    <View style={styles.screen}>
      <ScrollView scrollEnabled={false} contentContainerStyle={[styles.screenContent, { paddingTop: Math.max(insets.top + 8, 18), paddingBottom: Math.max(insets.bottom + androidBottomOffset + 96, 156) }]}> 
      <View style={[styles.container, { maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760 }]}> 




        <View style={[styles.brandHero, styles.overviewCardAligned]}>
          <BrandMark size={38} showWordmark subtitle="Controle financeiro claro para o dia a dia" light />
        </View>

        <View style={[styles.monthRow, styles.overviewCardAligned]}>
          <View style={styles.monthControls}>
            <Pressable onPress={() => setmês(addMonths(mês, -1))} style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}>
              <Text style={styles.monthBtnText}>{"<"}</Text>
            </Pressable>

            <Text style={styles.monthLabel}>{formatMonthLabel(mês)}</Text>

            <Pressable onPress={() => setmês(addMonths(mês, +1))} style={({ pressed }) => [styles.monthBtn, pressed && styles.pressed]}>
              <Text style={styles.monthBtnText}>{">"}</Text>
            </Pressable>
          </View>

          <Pressable onPress={() => setConfigOpen(true)} style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}>
            <Text style={styles.menuButtonText}>Menu</Text>
          </Pressable>
        </View>


        <View style={[styles.card, styles.overviewCardAligned]}>
          <Text style={styles.sectionTitle}>Receita x Despesa</Text>
          <View style={styles.overviewRow}>
              <Pressable
                onPress={() => router.push(`/receber?mes=${mês}`)}
                onPressIn={() => setCardPress("receita")}
                onPressOut={() => setCardPress(null)}
                style={({ pressed }) => [styles.metricCard, styles.metricCardHalf, styles.metricCardSuccess, (pressed || cardPress === "receita") && styles.metricCardPressed]}
              >
                <Text style={styles.metricLabel}>Receita</Text>
                <Text style={[styles.metricValue, !isWide && styles.metricValueCompact, { color: AppUI.color.success }]}>{displayMoney(receitamês)}</Text>
                <Text style={[styles.metricHint, cardPress === "receita" && styles.metricHintPressed]}>
                  {cardPress === "receita" ? "Abrindo..." : "Abrir detalhes"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => router.push(`/pagar?mes=${mês}`)}
                onPressIn={() => setCardPress("despesa")}
                onPressOut={() => setCardPress(null)}
                style={({ pressed }) => [styles.metricCard, styles.metricCardHalf, styles.metricCardDanger, (pressed || cardPress === "despesa") && styles.metricCardPressed]}
              >
                <Text style={styles.metricLabel}>Despesa</Text>
                <Text style={[styles.metricValue, !isWide && styles.metricValueCompact, { color: AppUI.color.danger }]}>{displayMoney(despesamês + faturamês)}</Text>
                <Text style={[styles.metricHint, cardPress === "despesa" && styles.metricHintPressed]}>
                  {cardPress === "despesa" ? "Abrindo..." : "Abrir detalhes"}
                </Text>
              </Pressable>
            </View>

        </View>

        <View style={styles.saldoInlineBox}>
          <View style={styles.saldoInlineRow}>
            <View style={styles.saldoInlineCol}>
              <Text style={styles.saldoInlineLabel}>Saldo do mês</Text>
            </View>
            <View style={styles.saldoInlineCol}>
              <Text style={styles.saldoInlineLabel}>Saldo Total</Text>
            </View>
          </View>
          <View style={styles.saldoInlineRow}>
            <View style={styles.saldoInlineCol}>
              <Text style={[styles.saldoInlineValue, { color: saldoDomês >= 0 ? AppUI.color.success : AppUI.color.danger }]}>{displayMoney(saldoDomês)}</Text>
            </View>
            <View style={styles.saldoInlineCol}>
              <Text style={[styles.saldoInlineValue, { color: saldoContasCadastradas >= 0 ? AppUI.color.success : AppUI.color.danger }]}>{displayMoney(saldoContasCadastradas)}</Text>
            </View>
          </View>
        </View>
        <View style={[styles.card, styles.cardCompact, styles.overviewCardAligned]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.sectionTitle, styles.sectionTitleCompact]}>Saldos por conta</Text>
            <Pressable onPress={() => router.push("/contas")} style={({ pressed }) => [pressed && styles.pressed]}>
              <Text style={styles.cardHeaderLink}>Ir para contas</Text>
            </Pressable>
          </View>
          {saldosPorConta.length === 0 ? (
            <Text style={styles.mutedText}>Cadastre contas para visualizar.</Text>
          ) : (
            saldosPorConta.slice(0, 3).map((c) => (
              <View key={c.id} style={[styles.accountRow, styles.accountRowCompact]}>
                <Text style={[styles.pendingText, styles.pendingTextCompact]}>{c.nome}</Text>
                <Text style={[styles.pendingText, styles.pendingTextCompact, { fontWeight: '700', color: c.saldo >= 0 ? AppUI.color.success : AppUI.color.danger }]}>
                  {displayMoney(c.saldo)}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={[styles.card, styles.cardCompact, styles.overviewCardAligned]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.sectionTitle, styles.sectionTitleCompact]}>Pendências do mês</Text>
          </View>
          <Pressable onPress={() => router.push(`/receber?pendente=1&mes=${mês}`)} style={({ pressed }) => [styles.pendingRow, styles.pendingRowCompact, pressed && styles.pressed]}>
            <Text style={[styles.pendingText, styles.pendingTextCompact]}>Pendentes em Receitas</Text>
            <View style={[styles.badge, styles.badgeCompact]}><Text style={styles.badgeText}>{pendReceitasmês}</Text></View>
          </Pressable>
          <Pressable onPress={() => router.push(`/pagar?pendente=1&mes=${mês}`)} style={({ pressed }) => [styles.pendingRow, styles.pendingRowCompact, pressed && styles.pressed]}>
            <Text style={[styles.pendingText, styles.pendingTextCompact]}>Pendentes em Despesas</Text>
            <View style={[styles.badge, styles.badgeCompact]}><Text style={styles.badgeText}>{pendDespesasmês}</Text></View>
          </Pressable>
          <Pressable onPress={() => router.push(`/fatura-aberta?mes=${mês}`)} style={({ pressed }) => [styles.pendingRow, styles.pendingRowCompact, pressed && styles.pressed]}>
            <Text style={[styles.pendingText, styles.pendingTextCompact]}>Pendentes em Cartão de Crédito</Text>
            <View style={[styles.badge, styles.badgeCompact]}><Text style={styles.badgeText}>{pendCartaomês}</Text></View>
          </Pressable>
        </View>



        </View>

      <Modal visible={configOpen} transparent animationType="fade" onRequestClose={() => setConfigOpen(false)}>
        <View style={styles.menuOverlay}>
          <Pressable style={styles.menuBackdrop} onPress={() => setConfigOpen(false)} />
          <View style={styles.menuSheet}>
                        <Pressable
              onPress={async () => {
                setConfigOpen(false);
                await backupDados();
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={styles.menuItemText}>Backup de dados</Text>
            </Pressable>

            {isWeb ? (
              <>
                <Pressable
                  onPress={async () => {
                    setConfigOpen(false);
                    await exportarXlsDados();
                  }}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <Text style={styles.menuItemText}>Exportar XLS</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setConfigOpen(false);
                    router.push("/importar");
                  }}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <Text style={styles.menuItemText}>Importar XLS</Text>
                </Pressable>
              </>
            ) : null}

            <Pressable
              onPress={async () => {
                setConfigOpen(false);
                await restaurarDados();
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={styles.menuItemText}>Restaurar backup</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setConfigOpen(false);
                router.push("/auditoria");
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={styles.menuItemText}>Auditoria de alterações</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setConfigOpen(false);
                router.push("/suporte" as any);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={styles.menuItemText}>Suporte</Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                await alternarOcultarValores();
                setConfigOpen(false);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={styles.menuItemText}>{hideValues ? "Mostrar valores" : "Ocultar valores"}</Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                setConfigOpen(false);
                await abrirSenhaModal();
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={styles.menuItemText}>Criar ou alterar senha</Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                setConfigOpen(false);
                await zerarDadosTeste();
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
            >
              <Text style={[styles.menuItemText, { color: AppUI.color.danger }]}>Reset Default</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={senhaOpen} transparent animationType="fade" onRequestClose={() => setSenhaOpen(false)}>
        <View style={styles.menuOverlay}>
          <Pressable style={styles.menuBackdrop} onPress={() => setSenhaOpen(false)} />
          <View style={styles.passwordSheet}>
            <Text style={styles.passwordTitle}>Criar ou alterar senha</Text>
            <Text style={styles.passwordHint}>Sem senha: deixe "Senha atual" em branco e preencha nova/repetir. Para remover senha: informe a senha atual e deixe nova/repetir em branco.</Text>

            <TextInput
              style={styles.passwordInput}
              placeholder="Senha atual"
              placeholderTextColor={AppUI.color.textMuted}
              value={senhaAtual}
              onChangeText={setSenhaAtual}
              secureTextEntry
            />

            <TextInput
              style={styles.passwordInput}
              placeholder="Nova senha"
              placeholderTextColor={AppUI.color.textMuted}
              value={novaSenha}
              onChangeText={setNovaSenha}
              secureTextEntry
            />

            <TextInput
              style={styles.passwordInput}
              placeholder="Repetir senha"
              placeholderTextColor={AppUI.color.textMuted}
              value={repetirSenha}
              onChangeText={setRepetirSenha}
              secureTextEntry
            />

            <View style={styles.passwordActions}>
              <Pressable onPress={() => setSenhaOpen(false)} style={({ pressed }) => [styles.passwordBtnGhost, pressed && styles.pressed]}>
                <Text style={styles.passwordBtnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={salvarSenhaApp} style={({ pressed }) => [styles.passwordBtnPrimary, pressed && styles.pressed]}>
                <Text style={styles.passwordBtnPrimaryText}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      </ScrollView>

      {fabOpen && <Pressable style={styles.fabBackdrop} onPress={() => setFabOpen(false)} />}

      {fabOpen && (
        <View style={[styles.fabMenu, { bottom: Math.max(insets.bottom + androidBottomOffset + 72, 124) }]}>
          <Pressable
            onPress={() => abrirTela("/pagar")}
            style={({ pressed }) => [styles.fabItem, styles.fabDanger, pressed && styles.pressed]}
          >
            <Text style={styles.fabItemText}>Despesas</Text>
          </Pressable>
          <Pressable
            onPress={() => abrirTela("/receber")}
            style={({ pressed }) => [styles.fabItem, styles.fabSuccess, pressed && styles.pressed]}
          >
            <Text style={styles.fabItemText}>Receitas</Text>
          </Pressable>
          <Pressable
            onPress={() => abrirTela("/cartoes")}
            style={({ pressed }) => [styles.fabItem, styles.fabAccent, pressed && styles.pressed]}
          >
            <Text style={styles.fabItemText}>Cartões</Text>
          </Pressable>
          <Pressable
            onPress={() => abrirTela("/contas")}
            style={({ pressed }) => [styles.fabItem, styles.fabPrimary, pressed && styles.pressed]}
          >
            <Text style={styles.fabItemText}>Contas</Text>
          </Pressable>
          <Pressable
            onPress={() => abrirTela("/categorias")}
            style={({ pressed }) => [styles.fabItem, styles.fabMuted, pressed && styles.pressed]}
          >
            <Text style={styles.fabItemText}>Categorias</Text>
          </Pressable>
          <Pressable
            onPress={() => abrirTela("/relatorios")}
            style={({ pressed }) => [styles.fabItem, styles.fabPrimary, pressed && styles.pressed]}
          >
            <Text style={styles.fabItemText}>Relatórios</Text>
          </Pressable>
        </View>
      )}

      <Pressable onPress={() => setFabOpen((v) => !v)} style={({ pressed }) => [styles.fabButton, { bottom: Math.max(insets.bottom + androidBottomOffset - 24, 30) }, pressed && styles.pressed]}>
        <Text style={styles.fabButtonText}>{fabOpen ? "x" : "+"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AppUI.color.background,
  },
  screenContent: {
    paddingHorizontal: 10,
    paddingTop: 18,
    paddingBottom: 120,
    alignItems: "center",
  },
  container: {
    width: "100%",
    gap: 6,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: AppUI.color.text,
  },
  brandHero: {
    backgroundColor: AppUI.color.primaryDark,
    borderColor: "#2A5B64",
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
    shadowColor: AppUI.color.primaryDark,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  menuButton: {
    minWidth: 70,
    height: 38,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    backgroundColor: AppUI.color.surface,
    borderWidth: 1,
    borderColor: AppUI.color.border,
  },
  menuButtonText: {
    color: AppUI.color.text,
    fontSize: 13,
    fontWeight: "700",
  },
  monthRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  monthControls: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
    fontSize: 16,
    fontWeight: "700",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  gridStack: {
    flexDirection: "column",
  },
  saldoInlineBox: {
    width: "100%",
    alignSelf: "center",
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 6,
  },
  saldoInlineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  saldoInlineCol: {
    width: "48%",
    alignItems: "center",
    justifyContent: "center",
  },
  saldoInlineLabel: {
    fontSize: 13,
    color: AppUI.color.textMuted,
    fontWeight: "700",
    textAlign: "center",
  },
  saldoInlineValue: {
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  metricCard: {
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 8,
  },
  metricCardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
    backgroundColor: "#FFF3E0",
    borderColor: AppUI.color.borderStrong,
  },
  metricCardHalf: {
    width: "48%",
    minWidth: 0,
  },
  saldoCardCompact: {
    paddingVertical: 8,
    paddingHorizontal: 7,
  },
  metricCardSuccess: {
    borderLeftWidth: 5,
    borderLeftColor: AppUI.color.success,
  },
  metricCardDanger: {
    borderLeftWidth: 5,
    borderLeftColor: AppUI.color.danger,
  },
  metricLabel: {
    fontSize: 13,
    color: AppUI.color.textMuted,
  },
  metricValue: {
    fontSize: 19,
    fontWeight: "800",
    marginTop: 3,
  },
  metricValueCompact: {
    fontSize: 16,
  },
  metricHint: {
    marginTop: 6,
    color: AppUI.color.textMuted,
    fontSize: 11,
  },
  metricHintPressed: {
    color: AppUI.color.primaryDark,
    fontWeight: "700",
  },
  card: {
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 8,
  },
  cardCompact: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  overviewCardAligned: {
    width: "100%",
    
    alignSelf: "center",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: AppUI.color.text,
  },
  sectionTitleCompact: {
    fontSize: 14,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  cardHeaderLink: {
    color: AppUI.color.primaryDark,
    fontSize: 12,
    fontWeight: "700",
  },
  balanceValue: {
    marginTop: 6,
    fontSize: 30,
    fontWeight: "800",
  },
  mutedText: {
    marginTop: 6,
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  overviewRow: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  overviewRowStack: {
    flexDirection: "column",
    alignItems: "center",
  },
  metricColumn: {
    width: "100%",
    maxWidth: 210,
    gap: 6,
  },
  metricColumnCompact: {
    maxWidth: 185,
  },
  metricColumnFull: {
    marginTop: 6,
    width: "100%",
    gap: 6,
  },
  pendingRow: {
    marginTop: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pendingRowCompact: {
    marginTop: 2,
    paddingVertical: 4,
  },
  accountRow: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  accountRowCompact: {
    marginTop: 1,
    paddingTop: 4,
  },
  pendingText: {
    color: AppUI.color.text,
    fontSize: 14,
  },
  pendingTextCompact: {
    fontSize: 13,
  },
  badge: {
    minWidth: 34,
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: AppUI.radius.pill,
    backgroundColor: AppUI.color.primary,
  },
  badgeCompact: {
    minWidth: 30,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeText: {
    color: "#fff",
    fontWeight: "700",
  },
  fabBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.18)",
  },
  fabMenu: {
    position: "absolute",
    right: 18,
    bottom: 82,
    gap: 8,
    alignItems: "flex-end",
  },
  fabItem: {
    minWidth: 160,
    borderRadius: AppUI.radius.md,
    paddingVertical: 9,
    paddingHorizontal: 10,
    backgroundColor: AppUI.color.primaryDark,
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
  },
  fabDanger: { backgroundColor: AppUI.color.danger },
  fabSuccess: { backgroundColor: AppUI.color.success },
  fabAccent: { backgroundColor: AppUI.color.accent },
  fabPrimary: { backgroundColor: AppUI.color.primary },
  fabMuted: { backgroundColor: AppUI.color.textMuted },
  fabItemText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 13,
  },
  fabButton: {
    position: "absolute",
    right: 18,
    bottom: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: AppUI.color.primaryDark,
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
  },
  fabButtonText: {
    color: "#fff",
    fontSize: 30,
    lineHeight: 30,
    fontWeight: "600",
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: AppUI.color.overlay,
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 70,
    paddingRight: 18,
  },
  menuBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  menuSheet: {
    minWidth: 190,
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: AppUI.radius.md,
    borderWidth: 1,
    borderColor: "#2A5B64",
    overflow: "hidden",
  },
  menuItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255, 248, 238, 0.04)",
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 248, 238, 0.08)",
  },
  menuItemText: {
    color: "#FFF8EE",
    fontWeight: "700",
  },
  passwordSheet: {
    minWidth: 300,
    maxWidth: 360,
    width: "100%",
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.md,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    padding: 8,
  },
  passwordTitle: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 16,
  },
  passwordHint: {
    color: AppUI.color.textMuted,
    fontSize: 12,
    marginTop: 6,
  },
  passwordInput: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    borderRadius: AppUI.radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: AppUI.color.text,
    backgroundColor: AppUI.color.background,
  },
  passwordActions: {
    marginTop: 12,
    flexDirection: "row",
    gap: 6,
  },
  passwordBtnGhost: {
    flex: 1,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.md,
    paddingVertical: 8,
    alignItems: "center",
    backgroundColor: AppUI.color.background,
  },
  passwordBtnGhostText: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  passwordBtnPrimary: {
    flex: 1,
    borderRadius: AppUI.radius.md,
    paddingVertical: 8,
    alignItems: "center",
    backgroundColor: AppUI.color.primaryDark,
  },
  passwordBtnPrimaryText: {
    color: "#fff",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});

























































