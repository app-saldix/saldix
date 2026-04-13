import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandMark } from "./components/BrandMark";
import { AppUI } from "./constants/ui";

const APP_PASSWORD_KEY = "@app_password";
const SESSION_TIMEOUT_MS = 5 * 60 * 1000;

export default function Layout() {
  const insets = useSafeAreaInsets();
  const androidNavGuard = Platform.OS === "android" ? 58 : 0;
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [senhaSalva, setSenhaSalva] = useState("");
  const [senhaDigitada, setSenhaDigitada] = useState("");

  const lastActivityARef = useRef<number>(Date.now());
  const backgroundARef = useRef<number | null>(null);

  useEffect(() => {
    carregarSenha();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (!senhaSalva || !unlocked) return;

      if (state === "background" || state === "inactive") {
        backgroundARef.current = Date.now();
        return;
      }

      if (state === "active") {
        const bgA = backgroundARef.current;
        backgroundARef.current = null;
        if (bgA && Date.now() - bgA >= SESSION_TIMEOUT_MS) {
          bloquearPorInatividade();
        } else {
          marcarAividade();
        }
      }
    });

    return () => sub.remove();
  }, [senhaSalva, unlocked]);

  useEffect(() => {
    if (!senhaSalva || !unlocked) return;

    const timer = setInterval(() => {
      if (Date.now() - lastActivityARef.current >= SESSION_TIMEOUT_MS) {
        bloquearPorInatividade();
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [senhaSalva, unlocked]);

  function marcarAividade() {
    lastActivityARef.current = Date.now();
  }

  function bloquearPorInatividade() {
    setUnlocked(false);
    setSenhaDigitada("");
    lastActivityARef.current = Date.now();
  }

  async function carregarSenha() {
    const saved = (await AsyncStorage.getItem(APP_PASSWORD_KEY)) || "";
    setSenhaSalva(saved);
    setUnlocked(!saved);
    setReady(true);
    marcarAividade();
  }

  function entrar() {
    if (!senhaSalva) {
      setUnlocked(true);
      marcarAividade();
      return;
    }
    if (senhaDigitada === senhaSalva) {
      setUnlocked(true);
      setSenhaDigitada("");
      marcarAividade();
      return;
    }
    Alert.alert("Senha", "Senha incorreta.");
  }

  if (!ready) {
    return (
      <View style={styles.lockScreen}>
        <BrandMark size={52} showWordmark subtitle="Inicializando ambiente" />
      </View>
    );
  }

  if (!unlocked) {
    return (
      <View style={styles.lockScreen}>
        <View style={styles.lockCard}>
          <BrandMark size={52} showWordmark subtitle="Acesso protegido ao seu financeiro" />
          <Text style={styles.lockHint}>Digite a senha do app para continuar.</Text>

          <TextInput
            style={styles.lockInput}
            placeholder="Senha"
            placeholderTextColor={AppUI.color.textMuted}
            value={senhaDigitada}
            onChangeText={setSenhaDigitada}
            secureTextEntry
            autoFocus
          />

          <Pressable onPress={entrar} style={({ pressed }) => [styles.lockBtn, pressed && styles.pressed]}>
            <Text style={styles.lockBtnText}>Entrar</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.appRoot, { paddingBottom: Math.max(insets.bottom + androidNavGuard, 14) }]}
      onStartShouldSetResponderCapture={() => {
        if (senhaSalva) marcarAividade();
        return false;
      }}
    >
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: AppUI.color.background,
          },
          headerShadowVisible: false,
          headerTintColor: AppUI.color.text,
          headerTitleStyle: {
            color: AppUI.color.text,
            fontWeight: "700",
          },
          contentStyle: {
            backgroundColor: AppUI.color.background,
          },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="pagar" options={{ title: "Contas a Pagar" }} />
        <Stack.Screen name="receber" options={{ title: "Contas a Receber" }} />
        <Stack.Screen name="fatura-aberta" options={{ title: "Faturas em Aberto" }} />
        <Stack.Screen name="fatura" options={{ title: "Fatura do Cartão" }} />
        <Stack.Screen name="relatorios" options={{ title: "Relatórios" }} />
        <Stack.Screen name="auditoria" options={{ title: "Auditoria" }} />
        <Stack.Screen name="importar" options={{ title: "Importar XLS" }} />
        <Stack.Screen name="suporte" options={{ title: "Suporte" }} />
      </Stack>
      {Platform.OS === "android" ? <View pointerEvents="none" style={[styles.androidNavGuard, { height: androidNavGuard }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
    backgroundColor: AppUI.color.background,
  },
  androidNavGuard: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#202124",
  },
  lockScreen: {
    flex: 1,
    backgroundColor: AppUI.color.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  lockCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: AppUI.color.surface,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    borderRadius: 18,
    padding: 18,
    shadowColor: AppUI.color.primaryDark,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  lockHint: {
    marginTop: 12,
    color: AppUI.color.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  lockInput: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: AppUI.color.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: AppUI.color.text,
    backgroundColor: "#FFF8EE",
  },
  lockBtn: {
    marginTop: 14,
    backgroundColor: AppUI.color.primaryDark,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  lockBtnText: {
    color: "#FFF8EE",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
  },
});

