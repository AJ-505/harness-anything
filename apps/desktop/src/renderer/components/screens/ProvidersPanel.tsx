import { useState, type ComponentProps } from "react";
import { RefreshCwIcon } from "lucide-react";
import type {
  AuthState,
  ProviderCapabilities,
  ProviderId,
  ProviderView,
  TermsStatus,
} from "../../../shared/types";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { KiroConsentDialog } from "./KiroConsentDialog";
import { SettingsSection } from "./SettingsLayout";

type BadgeVariant = ComponentProps<typeof Badge>["variant"];

interface ProvidersPanelProps {
  providers: ProviderView[];
  onConsent(id: ProviderId): void;
  onRefresh?: () => void;
  demo?: boolean;
}

const AUTH_LABELS: Record<AuthState, string> = {
  "signed-in": "Signed in",
  "signed-out": "Not signed in",
  "could-not-confirm": "Could not confirm",
  "not-installed": "Not installed",
};

const TERMS_LABELS: Record<TermsStatus, string> = {
  allowed: "Allowed",
  conditional: "Conditional",
  unverified: "Unverified",
  prohibited: "Prohibited",
};

const TERMS_VARIANTS: Record<TermsStatus, BadgeVariant> = {
  allowed: "success",
  conditional: "warning",
  unverified: "outline",
  prohibited: "error",
};

const AUTH_DOT_CLASSES: Record<AuthState, string> = {
  "signed-in": "bg-success",
  "signed-out": "bg-warning",
  "could-not-confirm": "bg-muted-foreground",
  "not-installed": "bg-muted-foreground/50",
};

const CAPABILITIES: Array<{ key: keyof ProviderCapabilities; label: string }> = [
  { key: "streaming", label: "Streaming" },
  { key: "resume", label: "Resume" },
  { key: "plan", label: "Plan" },
  { key: "permissions", label: "Permissions" },
  { key: "mcp", label: "MCP" },
  { key: "images", label: "Images" },
  { key: "webSearch", label: "Web search" },
];

function isEnabled(provider: ProviderView): boolean {
  return provider.blessing !== "unsupported" && provider.transport !== "none" && provider.terms.status !== "prohibited";
}

function VendorLink({ url }: { url: string }) {
  return (
    <a
      className="text-xs underline underline-offset-4 hover:text-foreground"
      href={url}
      target="_blank"
      rel="noreferrer"
    >
      Vendor page
    </a>
  );
}

function ConsentStatus({
  provider,
  onOpenConsent,
}: {
  provider: ProviderView;
  onOpenConsent(provider: ProviderView): void;
}) {
  if (provider.consentRequired && !provider.consentGranted) {
    const badge = (
      <Badge size="sm" variant="warning">
        consent
      </Badge>
    );
    if (provider.id !== "kiro-cli") return badge;
    return (
      <button
        type="button"
        className="cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onOpenConsent(provider)}
        aria-label={`Review the Kiro terms consent for ${provider.label}`}
      >
        {badge}
      </button>
    );
  }
  if (provider.consentGranted) {
    return (
      <Badge size="sm" variant="success">
        granted
      </Badge>
    );
  }
  return <span className="text-xs text-muted-foreground">Not required</span>;
}

function ProviderRow({
  provider,
  onOpenConsent,
}: {
  provider: ProviderView;
  onOpenConsent(provider: ProviderView): void;
}) {
  const isKiro = provider.id === "kiro-cli";

  return (
    <div
      className="group flex min-h-18 items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/25 sm:px-4"
      data-provider={provider.id}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex min-w-0 items-center gap-2">
          {isKiro ? (
            <button
              type="button"
              className="truncate text-left text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onOpenConsent(provider)}
              aria-label={`Review the Kiro terms consent for ${provider.label}`}
            >
              {provider.label}
            </button>
          ) : (
            <span className="truncate text-sm font-medium text-foreground">{provider.label}</span>
          )}
          {provider.version ? (
            <code className="max-w-24 shrink-0 truncate text-xs text-muted-foreground">{provider.version}</code>
          ) : (
            <span className="shrink-0 text-xs text-muted-foreground">Not installed</span>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-normal text-muted-foreground/80">
          <span>{provider.blessing}</span>
          <span>{provider.transport}</span>
          <span className="flex items-center gap-1.5">
            <span className={cn("size-1.5 shrink-0 rounded-full", AUTH_DOT_CLASSES[provider.auth])} aria-hidden />
            {AUTH_LABELS[provider.auth]}
          </span>
          <VendorLink url={provider.terms.url} />
        </p>
        {provider.terms.note ? (
          <p className="max-w-2xl text-pretty text-xs leading-normal text-muted-foreground">{provider.terms.note}</p>
        ) : null}
        {!provider.installed ? <p className="text-xs text-muted-foreground">{provider.installHint}</p> : null}
        <ul aria-label={`${provider.label} capabilities`} className="flex flex-wrap gap-1 pt-1">
          {CAPABILITIES.map((capability) => (
            <li key={capability.key}>
              <Badge size="sm" variant={provider.capabilities[capability.key] ? "success" : "outline"}>
                {capability.label}
              </Badge>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <Badge size="sm" variant={TERMS_VARIANTS[provider.terms.status]}>
          {TERMS_LABELS[provider.terms.status]}
        </Badge>
        <ConsentStatus provider={provider} onOpenConsent={onOpenConsent} />
        <time className="text-xs text-muted-foreground" dateTime={provider.terms.checkedAt}>
          Last check {provider.terms.checkedAt}
        </time>
      </div>
    </div>
  );
}

function DisabledProviderRow({ provider }: { provider: ProviderView }) {
  return (
    <div
      className="group flex min-h-18 items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/25 sm:px-4"
      data-provider={provider.id}
    >
      <div className="min-w-0 flex-1 space-y-1 opacity-60 transition-opacity group-hover:opacity-100">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{provider.label}</span>
          {provider.version ? (
            <code className="max-w-24 shrink-0 truncate text-xs text-muted-foreground">{provider.version}</code>
          ) : (
            <span className="shrink-0 text-xs text-muted-foreground">Not installed</span>
          )}
        </div>
        <p className="text-xs leading-normal text-muted-foreground/80">{provider.blessing}</p>
        <p className="max-w-2xl text-pretty text-xs leading-normal text-muted-foreground">{provider.terms.note}</p>
        <p className="text-xs text-muted-foreground">{provider.installHint}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <Badge size="sm" variant={TERMS_VARIANTS[provider.terms.status]}>
          {TERMS_LABELS[provider.terms.status]}
        </Badge>
        <VendorLink url={provider.terms.url} />
        <time className="text-xs text-muted-foreground" dateTime={provider.terms.checkedAt}>
          Last check {provider.terms.checkedAt}
        </time>
      </div>
    </div>
  );
}

export function ProvidersPanel({ providers, onConsent, onRefresh, demo = false }: ProvidersPanelProps) {
  const [consentFor, setConsentFor] = useState<ProviderView | null>(null);
  const enabled = providers.filter(isEnabled);
  const notEnabled = providers.filter((provider) => !isEnabled(provider));

  function confirmConsent() {
    if (!consentFor) return;
    onConsent(consentFor.id);
    setConsentFor(null);
  }

  return (
    <>
      {demo ? (
        <div
          role="note"
          className="relative rounded-xl border border-warning/32 bg-warning-surface px-3.5 py-3 text-sm text-warning-foreground [&_svg]:text-warning"
        >
          Demo data. Provider versions and auth states are fixtures, not live checks. The engine doctor is the source of truth.
        </div>
      ) : null}

      <p className="px-3 text-sm text-muted-foreground sm:px-4">
        Harnessify runs each vendor's own binary and login. It never bundles an agent and never reads a token.
      </p>

      <SettingsSection
        title="Enabled"
        headerAction={
          onRefresh ? (
            <div className="-me-2 flex min-w-0 items-center gap-2">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button type="button" size="xs" variant="ghost-muted" onClick={onRefresh}>
                      <RefreshCwIcon />
                      <span className="sr-only">Refresh provider status</span>
                      <span className="hidden min-w-0 truncate sm:inline">Refresh</span>
                    </Button>
                  }
                />
                <TooltipPopup side="top">Refresh provider status</TooltipPopup>
              </Tooltip>
            </div>
          ) : null
        }
      >
        {enabled.map((provider) => (
          <ProviderRow key={provider.id} provider={provider} onOpenConsent={setConsentFor} />
        ))}
      </SettingsSection>

      <SettingsSection title="Not enabled">
        {notEnabled.map((provider) => (
          <DisabledProviderRow key={provider.id} provider={provider} />
        ))}
      </SettingsSection>
      <div className="space-y-1">
        <p className="px-3 text-xs text-muted-foreground sm:px-4">
          These agents are shown, not hidden. Each one needs a verified vendor position first.
        </p>
        <p className="px-3 text-xs text-muted-foreground sm:px-4">
          Amp is not shipped in this build. Only a community ACP wrapper exists, so there is no vendor transport to run.
        </p>
      </div>

      {consentFor ? (
        <KiroConsentDialog provider={consentFor} onCancel={() => setConsentFor(null)} onConfirm={confirmConsent} />
      ) : null}
    </>
  );
}
