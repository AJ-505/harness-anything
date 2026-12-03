import type { ProviderId, ProviderView } from "../../shared/types";
import { KIRO_TERMS_VERSION } from "../../shared/types";
import { demoProviders } from "../../shared/demo";

export interface ConsentState {
  kiroConsentAt?: string;
  kiroTermsVersion?: string;
}

export function providersWithConsent(consent: ConsentState): ProviderView[] {
  return demoProviders.map((provider) => {
    if (provider.id !== "kiro-cli") return provider;
    const copy = Object.assign({}, provider);
    copy.consentGranted = Boolean(consent.kiroConsentAt) && consent.kiroTermsVersion === KIRO_TERMS_VERSION;
    return copy;
  });
}

export function getProvider(id: ProviderId, consent: ConsentState): ProviderView | null {
  return providersWithConsent(consent).find((provider) => provider.id === id) ?? null;
}

export function requiresConsent(id: ProviderId): boolean {
  return id === "kiro-cli";
}
