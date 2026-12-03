import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Settings } from "../shared/types";
import { KIRO_TERMS_VERSION } from "../shared/types";

const DEFAULTS: Settings = {
  enginePath: null,
  lastFolder: null,
  theme: "dark",
  notifications: false,
  updateCheck: false,
  telemetry: false,
};

export interface ConsentRecord {
  at: string;
  version: number;
  termsVersion: string;
}

export class SettingsStore {
  private readonly file: string;
  private readonly consentFile: string;
  private cached: Settings | null = null;

  constructor(private readonly baseDir: string) {
    this.file = join(baseDir, "settings.json");
    this.consentFile = join(baseDir, "kiro-consent.json");
  }

  async load(): Promise<Settings> {
    if (this.cached) return this.cached;
    try {
      const raw = await readFile(this.file, "utf8");
      const value: unknown = JSON.parse(raw);
      if (typeof value === "object" && value !== null) {
        this.cached = { ...DEFAULTS, ...(value as Partial<Settings>), telemetry: false };
        return this.cached;
      }
    } catch {
      // defaults
    }
    this.cached = { ...DEFAULTS };
    return this.cached;
  }

  async save(next: Settings): Promise<void> {
    const value: Settings = { ...DEFAULTS, ...next, telemetry: false };
    await mkdir(dirname(this.file), { recursive: true });
    const temp = `${this.file}.tmp`;
    await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    await rename(temp, this.file);
    this.cached = value;
  }

  async getConsent(): Promise<{ kiroConsentAt?: string; kiroTermsVersion?: string }> {
    try {
      const raw = await readFile(this.consentFile, "utf8");
      const value: unknown = JSON.parse(raw);
      if (typeof value === "object" && value !== null) {
        const at = (value as Record<string, unknown>).at;
        const termsVersion = (value as Record<string, unknown>).termsVersion;
        if (typeof at === "string" && typeof termsVersion === "string") {
          return { kiroConsentAt: at, kiroTermsVersion: termsVersion };
        }
      }
    } catch {
      // no consent
    }
    return {};
  }

  async grantKiroConsent(): Promise<void> {
    await mkdir(dirname(this.consentFile), { recursive: true });
    const record: ConsentRecord = { at: new Date().toISOString(), version: 1, termsVersion: KIRO_TERMS_VERSION };
    await writeFile(this.consentFile, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  }
}
