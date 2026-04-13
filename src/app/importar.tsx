import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as XLSX from "xlsx";

import { AppUI } from "./constants/ui";
import { listarContas, salvarContas, type ContaPagar } from "./storage/contasPagar";
import { listarContasReceber, salvarContasReceber, type ContaReceber } from "./storage/contasReceber";
import { listarContasBancarias, type ContaBancaria } from "./storage/contasBancarias";

type ImportRow = {
  tipo: "receita" | "despesa";
  descricao: string;
  valor: number;
  data: string;
  categoria: string;
  contaNome?: string;
  status?: string;
  line: number;
};

function normalize(v: string) {
  return v
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseMoney(value: string) {
  const raw = (value || "").trim();
  if (!raw) return 0;
  const normalized = raw.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

function isIsoDate(v: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function getCell(row: any, key: string) {
  const keys = Object.keys(row || {});
  const hit = keys.find((k) => normalize(k) === normalize(key));
  return hit ? row[hit] : "";
}

export default function ImportarXls() {
  const insets = useSafeAreaInsets();
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([]);
  const [validRows, setValidRows] = useState<ImportRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [importando, setImportando] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listarContasBancarias().then(setContasBancarias);
    }, [])
  );

  const resumo = useMemo(() => {
    const receitas = validRows.filter((r) => r.tipo === "receita").length;
    const despesas = validRows.filter((r) => r.tipo === "despesa").length;
    const total = validRows.reduce((s, i) => s + i.valor, 0);
    return { receitas, despesas, total };
  }, [validRows]);

  function baixarModeloXls() {
    if (Platform.OS !== "web") {
      Alert.alert("Importação", "Download do modelo disponivel apenas no Web.");
      return;
    }
    const rows = [
      { tipo: "receita", descricao: "Salario", valor: 2500.0, data: "2026-03-05", categoria: "Trabalho", conta: "Nubank", status: "recebido" },
      { tipo: "despesa", descricao: "Mercado", valor: 320.4, data: "2026-03-06", categoria: "Alimentacao", conta: "Nubank", status: "pago" },
      { tipo: "despesa", descricao: "Internet", valor: 119.9, data: "2026-03-20", categoria: "Casa", conta: "Bradesco", status: "pendente" },
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Lançamentos");
    XLSX.writeFile(wb, "modelo-Importação-Lançamentos.xls", { bookType: "biff8" });
  }

  function parseRows(rows: any[]) {
    const ok: ImportRow[] = [];
    const errs: string[] = [];

    rows.forEach((raw, idx) => {
      const line = idx + 2;
      const tipoRaw = normalize(String(getCell(raw, "tipo") || ""));
      const tipo = tipoRaw === "receita" ? "receita" : tipoRaw === "despesa" ? "despesa" : null;
      const descricao = String(getCell(raw, "descricao") || "").trim();
      const valor = parseMoney(String(getCell(raw, "valor") || ""));
      const data = String(getCell(raw, "data") || "").trim();
      const categoria = String(getCell(raw, "categoria") || "").trim() || "Outros";
      const contaNome = String(getCell(raw, "conta") || "").trim();
      const status = String(getCell(raw, "status") || "").trim();

      if (!tipo) {
        errs.push(`Linha ${line}: tipo inválido (use receita ou despesa).`);
        return;
      }
      if (!descricao) {
        errs.push(`Linha ${line}: descricao obrigatoria.`);
        return;
      }
      if (!Number.isFinite(valor) || valor <= 0) {
        errs.push(`Linha ${line}: valor inválido.`);
        return;
      }
      if (!isIsoDate(data)) {
        errs.push(`Linha ${line}: data inválida (use YYYY-MM-DD).`);
        return;
      }

      ok.push({
        tipo,
        descricao,
        valor,
        data,
        categoria,
        contaNome: contaNome || undefined,
        status: status || undefined,
        line,
      });
    });

    setValidRows(ok);
    setErrors(errs);
  }

  async function escolherArquivo() {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      Alert.alert("Importação", "Importação .xls disponivel apenas no Web.");
      return;
    }

    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xls,.xlsx,.csv,application/vnd.s-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", cellDates: false });
      const wsName = wb.SheetNames[0];
      if (!wsName) {
        setValidRows([]);
        setErrors(["Arquivo sem planilha."]);
        return;
      }

      const ws = wb.Sheets[wsName];
      const rows = XLSX.utils.sheet_to_json<any>(ws, { defval: "" });
      if (!rows.length) {
        setValidRows([]);
        setErrors(["Arquivo vazio ou sem linhas de dados."]);
        return;
      }

      parseRows(rows);
    };

    input.click();
  }

  async function importarLançamentos() {
    if (validRows.length === 0) {
      Alert.alert("Importação", "Nenhuma linha válida para importar.");
      return;
    }

    setImportando(true);
    try {
      const contasMap: Record<string, string> = {};
      contasBancarias.forEach((c) => {
        contasMap[normalize(c.nome)] = c.id;
      });

      const hoje = new Date().toISOString().slice(0, 10);
      const receitas = await listarContasReceber();
      const despesas = await listarContas();

      const novasReceitas: ContaReceber[] = [];
      const novasDespesas: ContaPagar[] = [];

      validRows.forEach((row, idx) => {
        const contaId = row.contaNome ? contasMap[normalize(row.contaNome)] : undefined;
        const status = normalize(row.status || "");
        const efetivado =
          status === "recebido" ||
          status === "pago" ||
          status === "sim" ||
          status === "ok" ||
          (status !== "pendente" && row.data <= hoje);

        if (row.tipo === "receita") {
          novasReceitas.push({
            id: `${Date.now()}_imp_r_${idx}`,
            descricao: row.descricao,
            valor: row.valor,
            recebido: efetivado,
            dataPrevista: row.data,
            categoria: row.categoria as any,
            contaId,
          });
          return;
        }

        novasDespesas.push({
          id: `${Date.now()}_imp_d_${idx}`,
          descricao: row.descricao,
          valor: row.valor,
          pago: efetivado,
          vencimento: row.data,
          categoria: row.categoria as any,
          contaId,
        });
      });

      await salvarContasReceber([...receitas, ...novasReceitas]);
      await salvarContas([...despesas, ...novasDespesas]);

      Alert.alert("Importação concluida", `Receitas: ${novasReceitas.length} | Despesas: ${novasDespesas.length}`);
      setValidRows([]);
      setErrors([]);
    } finally {
      setImportando(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom + 72, 104) }]}>
      <Text style={styles.title}>Importar Lançamentos (.xls)</Text>
      <Text style={styles.hint}>Cabeçalho esperado: tipo, descricao, valor, data, categoria, conta, status.</Text>

      <View style={styles.actions}>
        <Pressable onPress={baixarModeloXls} style={({ pressed }) => [styles.btnGhost, pressed && styles.pressed]}>
          <Text style={styles.btnGhostText}>Baixar modelo .xls</Text>
        </Pressable>
        <Pressable onPress={escolherArquivo} style={({ pressed }) => [styles.btnPrimary, pressed && styles.pressed]}>
          <Text style={styles.btnPrimaryText}>Selecionar arquivo .xls</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Preview</Text>
        <Text style={styles.info}>Linhas válidas: {validRows.length}</Text>
        <Text style={styles.info}>Receitas: {resumo.receitas} | Despesas: {resumo.despesas}</Text>
        <Text style={styles.info}>Total bruto: {resumo.total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</Text>

        {errors.length > 0 && (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Linhas com erro</Text>
            {errors.slice(0, 20).map((e, idx) => (
              <Text key={`${e}-${idx}`} style={styles.errorText}>{e}</Text>
            ))}
            {errors.length > 20 && <Text style={styles.errorText}>... e mais {errors.length - 20}</Text>}
          </View>
        )}
      </View>

      <Pressable
        disabled={importando || validRows.length === 0}
        onPress={importarLançamentos}
        style={({ pressed }) => [
          styles.btnImport,
          (importando || validRows.length === 0) && styles.btnDisabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.btnImportText}>{importando ? "Importando..." : "Confirmar importação"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AppUI.color.background,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  title: {
    color: AppUI.color.text,
    fontSize: 24,
    fontWeight: "800",
  },
  hint: {
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  actions: {
    gap: 8,
  },
  card: {
    backgroundColor: AppUI.color.surface,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.lg,
    padding: 12,
  },
  sectionTitle: {
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 15,
  },
  info: {
    marginTop: 6,
    color: AppUI.color.text,
    fontSize: 13,
  },
  btnGhost: {
    backgroundColor: AppUI.color.surface,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 11,
  },
  btnGhostText: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  btnPrimary: {
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 12,
  },
  btnPrimaryText: {
    color: "#fff",
    fontWeight: "700",
  },
  btnImport: {
    backgroundColor: AppUI.color.success,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 13,
  },
  btnImportText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  errorBox: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
    paddingTop: 8,
  },
  errorTitle: {
    color: AppUI.color.danger,
    fontWeight: "700",
    fontSize: 13,
  },
  errorText: {
    marginTop: 4,
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  pressed: {
    opacity: 0.85,
  },
});





