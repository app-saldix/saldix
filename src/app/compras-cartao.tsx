import { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

import { AppUI } from "./constants/ui";
import { currencyInputToNumber, digitsOnly, formatCurrencyInput } from "./constants/format";
import { listarCartoes, type Cartao } from "./storage/cartoes";
import {
  listarCompras,
  salvarCompras,
  type CompraCartao,
} from "./storage/comprasCartao";

export default function ComprasCartao() {
  const { width } = useWindowDimensions();

  const [descricao, setdescricao] = useState("");
  const [valor, setValor] = useState("0,00");
  const [parcelas, setParcelas] = useState("1");
  const [saving, setSaving] = useState(false);

  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [cartaoSelecionado, setCartaoSelecionado] = useState<Cartao | null>(null);
  const [abrirCartao, setAbrirCartao] = useState(false);

  useEffect(() => {
    carregar();
  }, []);

  async function carregar() {
    const lista = await listarCartoes();
    setCartoes(lista);
  }

  async function adicionar() {
    if (!descricao) {
      Alert.alert("Informe a descri\u00E7\u00E3o");
      return;
    }

    const valorTotal = currencyInputToNumber(valor);
    if (valorTotal <= 0) {
      Alert.alert("Informe um valor válido");
      return;
    }

    if (!cartaoSelecionado) {
      Alert.alert("Selecione um cart\u00E3o");
      return;
    }

    const numeroParcelas = Math.max(1, Number(parcelas || 1));
    const valorParcela = valorTotal / numeroParcelas;

    setSaving(true);
    try {
      const comprasExistentes = await listarCompras();
      const novaLista: CompraCartao[] = [...comprasExistentes];

      for (let i = 0; i < numeroParcelas; i++) {
        const data = new Date();
        data.setMonth(data.getMonth() + i);

        const mesReferencia = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;

        novaLista.push({
          id: Date.now().toString() + i,
          cartaoId: cartaoSelecionado.id,
          descricao,
          valorTotal,
          parcelaAtual: i + 1,
          totalParcelas: numeroParcelas,
          valorParcela,
          dataCompra: new Date().toISOString().slice(0, 10),
          mesReferencia,
          pago: false,
        });
      }

      await salvarCompras(novaLista);

      Alert.alert("Compra adicionada com sucesso");

      setdescricao("");
      setValor("0,00");
      setParcelas("1");
      setCartaoSelecionado(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.screen, { maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760 }]}> 
      <Text style={styles.title}>{"Compra no cart\u00E3o"}</Text>

      <TextInput
        placeholder={"Descri\u00E7\u00E3o"}
        value={descricao}
        onChangeText={setdescricao}
        style={styles.input}
        placeholderTextColor={AppUI.color.textMuted}
      />

      <TextInput
        placeholder="Valor total"
        value={valor}
        onChangeText={(v) => setValor(formatCurrencyInput(v))}
        keyboardType="numeric" selectTextOnFocus
        style={styles.input}
        placeholderTextColor={AppUI.color.textMuted}
      />

      <TextInput
        placeholder="Parcelas"
        value={parcelas}
        onChangeText={(v) => setParcelas(digitsOnly(v) || "1")}
        keyboardType="numeric" selectTextOnFocus
        style={styles.input}
        placeholderTextColor={AppUI.color.textMuted}
      />

      <Text style={styles.label}>{"Cart\u00E3o"}</Text>

      <Pressable onPress={() => setAbrirCartao(!abrirCartao)} style={({ pressed }) => [styles.dropdown, pressed && styles.pressed]}>
        <Text style={styles.dropdownText}>{cartaoSelecionado ? cartaoSelecionado.nome : "Selecionar cart\u00E3o"}</Text>
      </Pressable>

      {abrirCartao &&
        cartoes.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => {
              setCartaoSelecionado(c);
              setAbrirCartao(false);
            }}
            style={({ pressed }) => [styles.dropdownItem, pressed && styles.pressed]}
          >
            <Text style={styles.dropdownText}>{`${c.banco}${c.ultimos4 ? ` **** ${c.ultimos4}` : ""}`}</Text>
          </Pressable>
        ))}

      <Pressable disabled={saving} onPress={adicionar} style={({ pressed }) => [styles.button, (pressed || saving) && styles.pressed]}>
        <Text style={styles.buttonText}>{saving ? "Salvando..." : "Adicionar Compra"}</Text>
      </Pressable>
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
    marginTop: 12,
    color: AppUI.color.text,
    fontWeight: "700",
  },
  dropdown: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    backgroundColor: AppUI.color.surface,
    padding: 12,
    borderRadius: AppUI.radius.md,
    marginTop: 6,
  },
  dropdownItem: {
    borderWidth: 1,
    borderColor: AppUI.color.border,
    backgroundColor: AppUI.color.surface,
    padding: 10,
    borderRadius: AppUI.radius.md,
    marginTop: 8,
  },
  dropdownText: {
    color: AppUI.color.text,
  },
  button: {
    backgroundColor: AppUI.color.primary,
    padding: 14,
    borderRadius: AppUI.radius.md,
    marginTop: 15,
    alignItems: "center",
  },
  buttonText: {
    color: "white",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});






