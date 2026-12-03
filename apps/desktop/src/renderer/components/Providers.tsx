import { useState } from "react";
import type {
  AuthState,
  ProviderCapabilities,
  ProviderId,
  ProviderView,
  TermsStatus,
} from "../../shared/types";
import { KiroConsent } from "./KiroConsent";

interface ProvidersProps {
  providers: ProviderView[];
  onConsent(id: ProviderId): void;
  onRefresh(): void;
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

interface ProviderRowProps {
  provider: ProviderView;
  onOpenConsent(provider: ProviderView): void;
}

function ProviderRow({ provider, onOpenConsent }: ProviderRowProps) {
  const needsConsent = provider.consentRequired && !provider.consentGranted;
  const isKiro = provider.id === "kiro-cli";

  return (
    <tr className="providers-row" data-provider={provider.id}>
      <th className="providers-cell providers-cell--agent" scope="row">
        {isKiro ? (
          <button
            className="providers-agent-button"
            type="button"
            onClick={() => onOpenConsent(provider)}
            aria-label={`Review the Kiro terms consent for ${provider.label}`}
          >
            {provider.label}
          </button>
        ) : (
          <span className="providers-agent-name">{provider.label}</span>
        )}
        <span className="providers-agent-transport">{provider.blessing}</span>
        {!provider.installed ? <span className="providers-install-hint">{provider.installHint}</span> : null}
      </th>
      <td className="providers-cell providers-cell--version">
        {provider.version ? <span className="providers-version">{provider.version}</span> : <span className="providers-muted">Not installed</span>}
      </td>
      <td className="providers-cell providers-cell--transport">
        <span className={`providers-badge providers-badge--transport-${provider.transport}`}>{provider.transport}</span>
      </td>
      <td className={`providers-cell providers-cell--auth providers-auth--${provider.auth}`}>
        {AUTH_LABELS[provider.auth]}
      </td>
      <td className={`providers-cell providers-cell--terms providers-terms--${provider.terms.status}`}>
        <span className={`providers-badge providers-badge--${provider.terms.status}`}>
          {TERMS_LABELS[provider.terms.status]}
        </span>
        <a className="providers-terms-link" href={provider.terms.url} target="_blank" rel="noreferrer">
          Vendor page
        </a>
        <span className="providers-terms-note">{provider.terms.note}</span>
      </td>
      <td className="providers-cell providers-cell--capabilities">
        <ul className="providers-capabilities" aria-label={`${provider.label} capabilities`}>
          {CAPABILITIES.map((capability) => (
            <li
              className={`providers-capability${provider.capabilities[capability.key] ? " providers-capability--on" : " providers-capability--off"}`}
              key={capability.key}
            >
              {capability.label}
            </li>
          ))}
        </ul>
      </td>
      <td className="providers-cell providers-cell--consent">
        {needsConsent ? (
          isKiro ? (
            <button
              className="providers-consent-button"
              type="button"
              onClick={() => onOpenConsent(provider)}
              aria-label={`Review the Kiro terms consent for ${provider.label}`}
            >
              <span className="providers-badge providers-badge--consent">consent</span>
            </button>
          ) : (
            <span className="providers-badge providers-badge--consent">consent</span>
          )
        ) : provider.consentGranted ? (
          <span className="providers-badge providers-badge--granted">granted</span>
        ) : (
          <span className="providers-muted">Not required</span>
        )}
      </td>
      <td className="providers-cell providers-cell--checked">
        <time className="providers-checked" dateTime={provider.terms.checkedAt}>
          {provider.terms.checkedAt}
        </time>
      </td>
    </tr>
  );
}

export function Providers({ providers, onConsent, onRefresh, demo = false }: ProvidersProps) {
  const [consentFor, setConsentFor] = useState<ProviderView | null>(null);
  const enabled = providers.filter(isEnabled);
  const notEnabled = providers.filter((provider) => !isEnabled(provider));

  function confirmConsent() {
    if (!consentFor) return;
    onConsent(consentFor.id);
    setConsentFor(null);
  }

  return (
    <section className="providers" aria-labelledby="providers-title">
      {demo ? (
        <div className="demo-banner" role="note">
          Demo data. Provider versions and auth states are fixtures, not live checks. The engine doctor is the source of truth.
        </div>
      ) : null}
      <header className="providers-header">
        <div className="providers-heading">
          <p className="providers-eyebrow">Providers</p>
          <h1 className="providers-title" id="providers-title">
            Agents
          </h1>
          <p className="providers-lead">
            Harnessify runs each vendor's own binary and login. It never bundles an agent and never reads a token.
          </p>
        </div>
        <button className="providers-refresh" type="button" onClick={onRefresh}>
          Refresh
        </button>
      </header>

      <section className="providers-section" aria-labelledby="providers-enabled-title">
        <h2 className="providers-section-title" id="providers-enabled-title">
          Enabled
        </h2>
        <table className="providers-table">
          <caption className="providers-caption">Providers available to this build</caption>
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col">Version</th>
              <th scope="col">Transport</th>
              <th scope="col">Auth</th>
              <th scope="col">Terms</th>
              <th scope="col">Capabilities</th>
              <th scope="col">Consent</th>
              <th scope="col">Last check</th>
            </tr>
          </thead>
          <tbody>
            {enabled.map((provider) => (
              <ProviderRow key={provider.id} provider={provider} onOpenConsent={setConsentFor} />
            ))}
          </tbody>
        </table>
      </section>

      <section className="providers-section providers-section--disabled" aria-labelledby="providers-disabled-title">
        <h2 className="providers-section-title" id="providers-disabled-title">
          Not enabled
        </h2>
        <p className="providers-disabled-lead">These agents are shown, not hidden. Each one needs a verified vendor position first.</p>
        <table className="providers-table providers-table--disabled">
          <caption className="providers-caption">Providers that are not enabled</caption>
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col">Version</th>
              <th scope="col">Reason</th>
              <th scope="col">Terms</th>
              <th scope="col">Last check</th>
            </tr>
          </thead>
          <tbody>
            {notEnabled.map((provider) => (
              <tr className="providers-row providers-row--disabled" data-provider={provider.id} key={provider.id}>
                <th className="providers-cell providers-cell--agent" scope="row">
                  <span className="providers-agent-name">{provider.label}</span>
                  <span className="providers-agent-transport">{provider.blessing}</span>
                </th>
                <td className="providers-cell providers-cell--version">
                  {provider.version ?? <span className="providers-muted">Not installed</span>}
                </td>
                <td className="providers-cell providers-cell--reason">
                  <p className="providers-reason">{provider.terms.note}</p>
                  <p className="providers-install-hint">{provider.installHint}</p>
                </td>
                <td className={`providers-cell providers-cell--terms providers-terms--${provider.terms.status}`}>
                  <span className={`providers-badge providers-badge--${provider.terms.status}`}>
                    {TERMS_LABELS[provider.terms.status]}
                  </span>
                  <a className="providers-terms-link" href={provider.terms.url} target="_blank" rel="noreferrer">
                    Vendor page
                  </a>
                </td>
                <td className="providers-cell providers-cell--checked">
                  <time className="providers-checked" dateTime={provider.terms.checkedAt}>
                    {provider.terms.checkedAt}
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="providers-disabled-note">
          Amp is not shipped in this build. Only a community ACP wrapper exists, so there is no vendor transport to run.
        </p>
      </section>

      {consentFor ? (
        <KiroConsent provider={consentFor} onCancel={() => setConsentFor(null)} onConfirm={confirmConsent} />
      ) : null}
    </section>
  );
}
