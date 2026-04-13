import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { AppUI } from "./constants/ui";

const SUPPORT_EMAIL = "suporte.saldix@gmail.com";

function encodeMailto(value: string) {
  return encodeURIComponent(value);
}

export default function SuporteScreen() {
  const [tipo, setTipo] = useState<"Duvida" | "Sugestao" | "Erro">("Duvida");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [assunto, setAssunto] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [limparAoVoltar, setLimparAoVoltar] = useState(false);

  const assuntoFinal = useMemo(() => {
    const trimmed = assunto.trim();
    return trimmed ? `Saldix - ${tipo} - ${trimmed}` : `Saldix - ${tipo}`;
  }, [assunto, tipo]);

  function limparFormulario() {
    setTipo("Duvida");
    setNome("");
    setEmail("");
    setAssunto("");
    setMensagem("");
  }

  useFocusEffect(
    useCallback(() => {
      if (limparAoVoltar) {
        limparFormulario();
        setLimparAoVoltar(false);
      }
    }, [limparAoVoltar])
  );

  async function enviarEmail() {
    const mensagemLimpa = mensagem.trim();
    if (!mensagemLimpa) {
      Alert.alert("Suporte", "Escreva a mensagem antes de enviar.");
      return;
    }

    const body = [
      `Tipo: ${tipo}`,
      `Nome: ${nome.trim() || "-"}`,
      `E-mail para resposta: ${email.trim() || "-"}`,
      `Plataforma: ${Platform.OS}`,
      "",
      "Mensagem:",
      mensagemLimpa,
    ].join("\n");

    const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeMailto(assuntoFinal)}&body=${encodeMailto(body)}`;

    try {
      const canOpen = await Linking.canOpenURL(mailto);
      if (!canOpen) {
        Alert.alert("Suporte", `Nenhum app de e-mail disponível. Envie para ${SUPPORT_EMAIL}.`);
        return;
      }
      setLimparAoVoltar(true);
      await Linking.openURL(mailto);
    } catch {
      setLimparAoVoltar(false);
      Alert.alert("Suporte", `Não foi possível abrir o e-mail. Envie para ${SUPPORT_EMAIL}.`);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Fale com o suporte</Text>
          <Text style={styles.subtitle}>
            Use este formulário para tirar dúvidas, sugerir melhorias ou reportar erros. O app abre seu e-mail já preenchido para envio.
          </Text>

          <Text style={styles.label}>Tipo</Text>
          <View style={styles.typeRow}>
            {(["Duvida", "Sugestao", "Erro"] as const).map((item) => (
              <Pressable
                key={item}
                onPress={() => setTipo(item)}
                style={({ pressed }) => [styles.typeChip, tipo === item && styles.typeChipActive, pressed && styles.pressed]}
              >
                <Text style={[styles.typeChipText, tipo === item && styles.typeChipTextActive]}>{item}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Nome</Text>
          <TextInput
            style={styles.input}
            placeholder="Seu nome"
            placeholderTextColor={AppUI.color.textMuted}
            value={nome}
            onChangeText={setNome}
          />

          <Text style={styles.label}>E-mail para resposta</Text>
          <TextInput
            style={styles.input}
            placeholder="seuemail@exemplo.com"
            placeholderTextColor={AppUI.color.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />

          <Text style={styles.label}>Assunto</Text>
          <TextInput
            style={styles.input}
            placeholder="Resumo do assunto"
            placeholderTextColor={AppUI.color.textMuted}
            value={assunto}
            onChangeText={setAssunto}
          />

          <Text style={styles.label}>Mensagem</Text>
          <TextInput
            style={[styles.input, styles.messageInput]}
            placeholder="Descreva sua dúvida, sugestão ou erro"
            placeholderTextColor={AppUI.color.textMuted}
            multiline
            textAlignVertical="top"
            value={mensagem}
            onChangeText={setMensagem}
          />

          <View style={styles.infoBox}>
            <Text style={styles.infoText}>Destino: {SUPPORT_EMAIL}</Text>
            <Text style={styles.infoText}>Assunto gerado: {assuntoFinal}</Text>
          </View>

          <Pressable onPress={enviarEmail} style={({ pressed }) => [styles.submitBtn, pressed && styles.pressed]}>
            <Text style={styles.submitBtnText}>Enviar e-mail</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 120,
    alignItems: "center",
  },
  container: {
    width: "100%",
    maxWidth: 760,
  },
  card: {
    backgroundColor: AppUI.color.surface,
    borderRadius: AppUI.radius.lg,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    padding: 16,
    gap: 10,
  },
  title: {
    color: AppUI.color.text,
    fontSize: 22,
    fontWeight: "800",
  },
  subtitle: {
    color: AppUI.color.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 4,
  },
  label: {
    color: AppUI.color.text,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: AppUI.color.text,
    backgroundColor: "#FFF8EE",
    fontSize: 15,
  },
  messageInput: {
    minHeight: 140,
  },
  typeRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  typeChip: {
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    backgroundColor: "#FFF8EE",
    borderRadius: AppUI.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  typeChipActive: {
    backgroundColor: AppUI.color.primaryDark,
    borderColor: AppUI.color.primaryDark,
  },
  typeChipText: {
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 13,
  },
  typeChipTextActive: {
    color: "#FFF8EE",
  },
  infoBox: {
    marginTop: 4,
    backgroundColor: AppUI.color.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    padding: 12,
    gap: 4,
  },
  infoText: {
    color: AppUI.color.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  submitBtn: {
    marginTop: 6,
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  submitBtnText: {
    color: "#FFF8EE",
    fontWeight: "800",
    fontSize: 15,
  },
  pressed: {
    opacity: 0.85,
  },
});
