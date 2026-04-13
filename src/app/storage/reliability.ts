import AsyncStorage from "@react-native-async-storage/async-storage";

export const DATA_KEYS = [
  "@contas_pagar",
  "@contas_receber",
  "@compras_cartao",
  "@contas_bancarias",
  "@cartoes",
  "@categorias",
  "@metas_mensais",
  "@meta_reserva",
  "@transferencias",
] as const;

const AUTO_BACKUP_PREFIX = "@auto_backup:";
const AUTO_BACKUP_LAST_DAY = "@auto_backup_last_day";
const MANUAL_BACKUP_KEY = "@manual_backup_current";
const AUDIT_KEY = "@audit_log";
const MAX_BACKUPS = 30;
const MAX_AUDIT_ITEMS = 500;

export type AuditEvent = {
  id: string;
  at: string;
  action: string;
  entity: string;
  summary: string;
};

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function newId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function ensureDailyBackup(): Promise<void> {
  try {
    const today = dayKey();
    const last = await AsyncStorage.getItem(AUTO_BACKUP_LAST_DAY);
    if (last === today) return;

    const entries = await AsyncStorage.multiGet([...DATA_KEYS]);
    const data: Record<string, string | null> = {};
    for (const [key, value] of entries) data[key] = value;

    const payload = {
      app: "saldix",
      kind: "auto-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      data,
    };

    await AsyncStorage.setItem(`${AUTO_BACKUP_PREFIX}${today}`, JSON.stringify(payload));
    await AsyncStorage.setItem(AUTO_BACKUP_LAST_DAY, today);

    const keys = await AsyncStorage.getAllKeys();
    const backups = keys
      .filter((k) => k.startsWith(AUTO_BACKUP_PREFIX))
      .sort((a, b) => a.localeCompare(b));

    if (backups.length > MAX_BACKUPS) {
      const old = backups.slice(0, backups.length - MAX_BACKUPS);
      await AsyncStorage.multiRemove(old);
    }
  } catch (error) {
    console.log("Erro ao gerar backup automatico:", error);
  }
}

export function validateBackupPayload(raw: unknown): { ok: true; data: Record<string, string | null> } | { ok: false; reason: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, reason: "Estrutura invalida." };
  }

  const maybeData = (raw as { data?: unknown }).data;
  if (!maybeData || typeof maybeData !== "object") {
    return { ok: false, reason: "Campo data ausente ou invalido." };
  }

  const data = maybeData as Record<string, unknown>;
  const normalized: Record<string, string | null> = {};

  for (const key of DATA_KEYS) {
    const value = key in data ? data[key] : null;
    if (!(typeof value === "string" || value === null)) {
      return { ok: false, reason: `Valor invalido para ${key}.` };
    }
    normalized[key] = value;
  }

  return { ok: true, data: normalized };
}

export async function restoreFromValidatedData(data: Record<string, string | null>): Promise<void> {
  for (const key of DATA_KEYS) {
    const value = data[key] ?? null;
    if (typeof value === "string") {
      await AsyncStorage.setItem(key, value);
    } else {
      await AsyncStorage.removeItem(key);
    }
  }

  await appendAuditEvent({
    action: "restore",
    entity: "backup",
    summary: "Dados restaurados a partir de backup validado",
  });
}

export async function saveManualBackupSnapshot(): Promise<{ createdAt: string }> {
  const entries = await AsyncStorage.multiGet([...DATA_KEYS]);
  const data: Record<string, string | null> = {};
  for (const [key, value] of entries) data[key] = value;

  const createdAt = new Date().toISOString();
  const payload = {
    app: "saldix",
    kind: "manual-backup",
    version: 1,
    createdAt,
    data,
  };

  await AsyncStorage.setItem(MANUAL_BACKUP_KEY, JSON.stringify(payload));
  await appendAuditEvent({
    action: "save",
    entity: "backup",
    summary: "Backup manual salvo no dispositivo",
  });

  return { createdAt };
}

export async function getManualBackupSnapshotMeta(): Promise<{ createdAt: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(MANUAL_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { createdAt?: unknown };
    return typeof parsed.createdAt === "string" ? { createdAt: parsed.createdAt } : null;
  } catch {
    return null;
  }
}

export async function restoreManualBackupSnapshot(): Promise<{ ok: true; createdAt: string } | { ok: false; reason: string }> {
  try {
    const raw = await AsyncStorage.getItem(MANUAL_BACKUP_KEY);
    if (!raw) {
      return { ok: false, reason: "Nenhum backup manual salvo neste dispositivo." };
    }

    const parsed = JSON.parse(raw);
    const validated = validateBackupPayload(parsed);
    if (!validated.ok) {
      return { ok: false, reason: validated.reason };
    }

    const createdAt = parsed && typeof parsed === "object" && typeof parsed.createdAt === "string" ? parsed.createdAt : "";

    await restoreFromValidatedData(validated.data);
    return { ok: true, createdAt };
  } catch {
    return { ok: false, reason: "Falha ao ler o backup manual salvo." };
  }
}

export async function appendAuditEvent(input: Omit<AuditEvent, "id" | "at">): Promise<void> {
  try {
    const currentRaw = await AsyncStorage.getItem(AUDIT_KEY);
    const current = currentRaw ? (JSON.parse(currentRaw) as AuditEvent[]) : [];

    const event: AuditEvent = {
      id: newId(),
      at: new Date().toISOString(),
      action: input.action,
      entity: input.entity,
      summary: input.summary,
    };

    const next = [event, ...current].slice(0, MAX_AUDIT_ITEMS);
    await AsyncStorage.setItem(AUDIT_KEY, JSON.stringify(next));
  } catch (error) {
    console.log("Erro ao registrar auditoria:", error);
  }
}

export async function listAuditEvents(): Promise<AuditEvent[]> {
  try {
    const raw = await AsyncStorage.getItem(AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AuditEvent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
