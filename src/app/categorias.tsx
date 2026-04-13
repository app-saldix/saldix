import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";

import { AppUI } from "./constants/ui";
import { listarCategorias, salvarCategorias, type Categoria } from "./storage/categorias";

export default function Categorias() {
  const { width } = useWindowDimensions();
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<"receita" | "despesa">("despesa");
  const [lista, setLista] = useState<Categoria[]>([]);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const categoriasReceita = useMemo(() => lista.filter((c) => c.tipo === "receita"), [lista]);
  const categoriasDespesa = useMemo(() => lista.filter((c) => c.tipo === "despesa"), [lista]);

  const carregarCategorias = useCallback(async () => {
    setLista(await listarCategorias());
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregarCategorias();
    }, [carregarCategorias])
  );

  async function adicionar() {
    if (!nome.trim()) {
      Alert.alert("Categorias", "Digite um nome.");
      return;
    }

    setSaving(true);
    try {
      const nova: Categoria = {
        id: Date.now().toString(),
        nome: nome.trim(),
        tipo,
      };
      await salvarCategorias([nova, ...lista]);
      setNome("");
      await carregarCategorias();
    } finally {
      setSaving(false);
    }
  }

  async function remover(id: string) {
    setRemovingId(id);
    try {
      await salvarCategorias(lista.filter((c) => c.id !== id));
      await carregarCategorias();
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { maxWidth: width >= 1000 ? AppUI.layout.maxWidth : 760 }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Gerenciar Categorias</Text>

      <View style={styles.formCard}>
        <TextInput
          placeholder="Nome da categoria"
          value={nome}
          onChangeText={setNome}
          style={styles.input}
          placeholderTextColor={AppUI.color.textMuted}
        />

        <View style={styles.typeRow}>
          <Pressable
            onPress={() => setTipo("receita")}
            style={({ pressed }) => [
              styles.typeBtn,
              { backgroundColor: tipo === "receita" ? AppUI.color.success : AppUI.color.background },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.typeText, tipo === "receita" && styles.typeTextActive]}>Receita</Text>
          </Pressable>

          <Pressable
            onPress={() => setTipo("despesa")}
            style={({ pressed }) => [
              styles.typeBtn,
              { backgroundColor: tipo === "despesa" ? AppUI.color.danger : AppUI.color.background },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.typeText, tipo === "despesa" && styles.typeTextActive]}>Despesa</Text>
          </Pressable>
        </View>

        <Pressable disabled={saving} onPress={adicionar} style={({ pressed }) => [styles.addBtn, (pressed || saving) && styles.pressed]}>
          <Text style={styles.addBtnText}>{saving ? "Salvando..." : "Adicionar"}</Text>
        </Pressable>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.sectionTitle}>Receitas</Text>
        {categoriasReceita.length === 0 ? (
          <Text style={styles.empty}>Nenhuma categoria de receita cadastrada.</Text>
        ) : (
          <FlatList
            scrollEnabled={false}
            data={categoriasReceita}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View>
                  <Text style={styles.cardTitle}>{item.nome}</Text>
                  <Text style={styles.cardType}>Receita</Text>
                </View>

                <Pressable disabled={removingId === item.id} onPress={() => remover(item.id)} style={({ pressed }) => [styles.removeBtn, (pressed || removingId === item.id) && styles.pressed]}>
                  <Text style={styles.removeBtnText}>{removingId === item.id ? "Removendo..." : "Remover"}</Text>
                </Pressable>
              </View>
            )}
          />
        )}
      </View>

      <View style={styles.formCard}>
        <Text style={styles.sectionTitle}>Despesas</Text>
        {categoriasDespesa.length === 0 ? (
          <Text style={styles.empty}>Nenhuma categoria de despesa cadastrada.</Text>
        ) : (
          <FlatList
            scrollEnabled={false}
            data={categoriasDespesa}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View>
                  <Text style={styles.cardTitle}>{item.nome}</Text>
                  <Text style={styles.cardType}>Despesa</Text>
                </View>

                <Pressable disabled={removingId === item.id} onPress={() => remover(item.id)} style={({ pressed }) => [styles.removeBtn, (pressed || removingId === item.id) && styles.pressed]}>
                  <Text style={styles.removeBtnText}>{removingId === item.id ? "Removendo..." : "Remover"}</Text>
                </Pressable>
              </View>
            )}
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    width: "100%",
    backgroundColor: AppUI.color.background,
  },
  content: {
    width: "100%",
    alignSelf: "center",
    paddingTop: 26,
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  title: {
    color: AppUI.color.text,
    fontSize: 26,
    fontWeight: "800",
  },
  formCard: {
    marginTop: 12,
    backgroundColor: AppUI.color.surface,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.lg,
    padding: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    borderRadius: AppUI.radius.md,
    padding: 12,
    color: AppUI.color.text,
    backgroundColor: AppUI.color.surface,
  },
  typeRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  typeBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.md,
    paddingVertical: 10,
    alignItems: "center",
  },
  typeText: {
    color: AppUI.color.text,
    fontWeight: "600",
  },
  typeTextActive: {
    color: "white",
  },
  addBtn: {
    marginTop: 12,
    backgroundColor: AppUI.color.primary,
    borderRadius: AppUI.radius.md,
    alignItems: "center",
    paddingVertical: 12,
  },
  addBtnText: {
    color: "white",
    fontWeight: "700",
  },
  sectionTitle: {
    color: AppUI.color.text,
    fontWeight: "800",
    fontSize: 16,
    marginBottom: 6,
  },
  empty: {
    marginTop: 10,
    color: AppUI.color.textMuted,
  },
  card: {
    marginTop: 10,
    backgroundColor: AppUI.color.surface,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: AppUI.radius.md,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    color: AppUI.color.text,
    fontWeight: "700",
  },
  cardType: {
    color: AppUI.color.textMuted,
    textTransform: "capitalize",
    marginTop: 2,
  },
  removeBtn: {
    backgroundColor: AppUI.color.danger,
    borderRadius: AppUI.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  removeBtnText: {
    color: "white",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});
