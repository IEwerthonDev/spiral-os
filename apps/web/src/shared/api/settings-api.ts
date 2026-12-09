import type { NotificationPreferences, ProviderId, ProviderSettingsView, ProviderTestResult } from "@spiral/domain";
import { request } from "./client.ts";

/** `apiKey`/`baseUrl`: texto define, `null` remove, ausente mantém. */
export interface ProviderUpdate {
  enabled?: boolean;
  baseUrl?: string | null;
  apiKey?: string | null;
}

export const fetchProviderSettings = (): Promise<ProviderSettingsView[]> => request<ProviderSettingsView[]>("/settings/providers");

export const saveProvider = (id: ProviderId, update: ProviderUpdate): Promise<ProviderSettingsView> =>
  request<ProviderSettingsView>(`/settings/providers/${id}`, { method: "PUT", body: update });

/** Testa a conexão com o que está no formulário (chave/URL ainda não salvas valem). */
export const testProvider = (id: ProviderId, draft: Pick<ProviderUpdate, "baseUrl" | "apiKey"> = {}): Promise<ProviderTestResult> =>
  request<ProviderTestResult>(`/settings/providers/${id}/test`, { method: "POST", body: draft });

export const fetchNotifications = (): Promise<NotificationPreferences> => request<NotificationPreferences>("/settings/notifications");

export const saveNotifications = (patch: Partial<NotificationPreferences>): Promise<NotificationPreferences> =>
  request<NotificationPreferences>("/settings/notifications", { method: "PUT", body: patch });