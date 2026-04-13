import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppUI } from "./constants/ui";
import { listAuditEvents, type AuditEvent } from "./storage/reliability";

function formatDAtéTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR");
}

export default function AuditoriaScreen() {
  const insets = useSafeAreaInsets();
  const [ites, setItes] = useState<AuditEvent[]>([]);

  const carregar = useCallback(async () => {
    setItes(await listAuditEvents());
  }, []);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom + 72, 104) }]}>
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Auditoria de alterações</Text>
          <Pressable onPress={carregar} style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}>
            <Text style={styles.refreshText}>Aualizar</Text>
          </Pressable>
        </View>

        {ites.length === 0 ? (
          <Text style={styles.empty}>Sem registros Até o momento.</Text>
        ) : (
          ites.map((it) => (
            <View key={it.id} style={styles.row}>
              <Text style={styles.summary}>{it.summary}</Text>
              <Text style={styles.meta}>{it.entity} | {it.action}</Text>
              <Text style={styles.time}>{formatDAtéTime(it.at)}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AppUI.color.background,
  },
  content: {
    padding: 12,
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 480,
    backgroundColor: AppUI.color.surface,
    borderColor: AppUI.color.border,
    borderWidth: 1,
    borderRadius: AppUI.radius.lg,
    padding: 10,
    gap: 8,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    color: AppUI.color.text,
    fontSize: 16,
    fontWeight: "800",
  },
  refreshBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: AppUI.radius.md,
    borderWidth: 1,
    borderColor: AppUI.color.border,
    backgroundColor: AppUI.color.background,
  },
  refreshText: {
    color: AppUI.color.text,
    fontWeight: "700",
    fontSize: 12,
  },
  empty: {
    color: AppUI.color.textMuted,
    fontSize: 13,
  },
  row: {
    borderTopWidth: 1,
    borderTopColor: AppUI.color.border,
    paddingTop: 8,
    gap: 2,
  },
  summary: {
    color: AppUI.color.text,
    fontSize: 14,
    fontWeight: "700",
  },
  meta: {
    color: AppUI.color.textMuted,
    fontSize: 12,
  },
  time: {
    color: AppUI.color.textMuted,
    fontSize: 11,
  },
  pressed: {
    opacity: 0.85,
  },
});





