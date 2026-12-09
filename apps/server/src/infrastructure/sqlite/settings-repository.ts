import {
  DEFAULT_NOTIFICATIONS,
  parseProviderId,
  type NotificationPreferences,
  type ProviderConfig,
  type ProviderId,
  type SettingsRepository,
} from "@spiral/domain";
import type { DatabaseSync } from "node:sqlite";
import { num, optionalText, text, type Row } from "./rows.ts";

const NOTIFICATIONS_KEY = "notifications";

function toConfig(row: Row): ProviderConfig {
  const baseUrl = optionalText(row, "base_url");
  const apiKey = optionalText(row, "api_key");
  return {
    providerId: parseProviderId(text(row, "provider_id")),
    enabled: num(row, "enabled") === 1,
    ...(baseUrl !== undefined && { baseUrl }),
    ...(apiKey !== undefined && { apiKey }),
  };
}

/** A chave fica em texto no SQLite local do usuário (mesmo modelo de confiança do .env). */
export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private readonly db: DatabaseSync) {}

  async listProviders(): Promise<ProviderConfig[]> {
    return this.db.prepare("SELECT * FROM provider_configs ORDER BY rowid").all().map(toConfig);
  }

  async getProvider(id: ProviderId): Promise<ProviderConfig | undefined> {
    const row = this.db.prepare("SELECT * FROM provider_configs WHERE provider_id = ?").get(id);
    return row ? toConfig(row) : undefined;
  }

  async saveProvider(config: ProviderConfig): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO provider_configs (provider_id, enabled, base_url, api_key) VALUES (?, ?, ?, ?)
         ON CONFLICT(provider_id) DO UPDATE SET enabled = excluded.enabled, base_url = excluded.base_url, api_key = excluded.api_key`,
      )
      .run(config.providerId, config.enabled ? 1 : 0, config.baseUrl ?? null, config.apiKey ?? null);
  }

  async getNotifications(): Promise<NotificationPreferences> {
    const row = this.db.prepare("SELECT value FROM app_settings WHERE key = ?").get(NOTIFICATIONS_KEY);
    if (!row) return DEFAULT_NOTIFICATIONS;
    // Gravado só por este repositório; chaves novas caem no padrão.
    return { ...DEFAULT_NOTIFICATIONS, ...(JSON.parse(text(row, "value")) as Partial<NotificationPreferences>) };
  }

  async saveNotifications(prefs: NotificationPreferences): Promise<void> {
    this.db
      .prepare("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(NOTIFICATIONS_KEY, JSON.stringify(prefs));
  }
}
