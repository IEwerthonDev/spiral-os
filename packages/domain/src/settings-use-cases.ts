import {
  applyNotificationPatch,
  applyProviderPatch,
  parseProviderId,
  resolveProviders,
  toProviderView,
  type EffectiveProvider,
  type NotificationPreferences,
  type ProviderConfig,
  type ProviderPatch,
  type ProviderSettingsView,
} from "./settings.ts";
import type { SettingsRepository } from "./ports.ts";

export interface SettingsDeps {
  readonly settings: SettingsRepository;
  /** Configuração vinda do ambiente (variáveis), lida pelo servidor. */
  readonly envProviders: () => readonly ProviderConfig[];
}

/** Casos de uso de configuração: provedores de modelo e preferências de notificação. */
export function makeSettingsUseCases(deps: SettingsDeps) {
  const effective = async (): Promise<EffectiveProvider[]> => resolveProviders(deps.envProviders(), await deps.settings.listProviders());

  return {
    /** Config efetiva (env + salva) com segredos; só para o servidor montar os provedores. */
    effectiveProviders: effective,

    async listProviders(): Promise<ProviderSettingsView[]> {
      return (await effective()).map(toProviderView);
    },

    async updateProvider(rawId: string, patch: ProviderPatch): Promise<ProviderSettingsView> {
      const providerId = parseProviderId(rawId);
      const saved = await deps.settings.getProvider(providerId);
      // Primeira alteração de um provedor vindo do ambiente: parte do estado efetivo para não desligá-lo sem querer.
      const base: ProviderConfig = saved ?? {
        providerId,
        enabled: (await effective()).find((p) => p.providerId === providerId)?.enabled ?? false,
      };
      await deps.settings.saveProvider(applyProviderPatch(base, patch));
      const updated = (await effective()).find((p) => p.providerId === providerId);
      if (!updated) throw new Error("Provedor não encontrado após salvar");
      return toProviderView(updated);
    },

    getNotifications: (): Promise<NotificationPreferences> => deps.settings.getNotifications(),

    async updateNotifications(patch: Readonly<Record<string, unknown>>): Promise<NotificationPreferences> {
      const next = applyNotificationPatch(await deps.settings.getNotifications(), patch);
      await deps.settings.saveNotifications(next);
      return next;
    },
  };
}

export type SettingsUseCases = ReturnType<typeof makeSettingsUseCases>;
