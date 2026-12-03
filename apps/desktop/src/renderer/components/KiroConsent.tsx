import { useEffect, useRef, useState } from "react";
import type { ProviderView } from "../../shared/types";

interface KiroConsentProps {
  provider: ProviderView;
  onCancel(): void;
  onConfirm(): void;
}

const KIRO_QUOTE =
  '"Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro\'s native interfaces is not permitted."';

export function KiroConsent({ provider, onCancel, onConfirm }: KiroConsentProps) {
  const [confirmed, setConfirmed] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    sheetRef.current?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onCancel]);

  return (
    <div className="kiro-consent-backdrop">
      <section
        ref={sheetRef}
        className="kiro-consent"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kiro-consent-title"
        aria-describedby="kiro-consent-summary"
        tabIndex={-1}
      >
        <header className="kiro-consent-header">
          <p className="kiro-consent-eyebrow">One-time consent · {provider.label}</p>
          <h2 className="kiro-consent-title" id="kiro-consent-title">
            Before you enable Kiro
          </h2>
        </header>

        <p className="kiro-consent-summary" id="kiro-consent-summary">
          Kiro is an ACP agent. Harnessify will run the unmodified <code>kiro-cli acp</code> with your own
          Kiro login. It will not read or reuse your tokens.
        </p>

        <figure className="kiro-consent-quote">
          <blockquote className="kiro-consent-blockquote">
            <p>{KIRO_QUOTE}</p>
          </blockquote>
          <figcaption className="kiro-consent-source">
            Kiro pricing FAQ. Checked <time dateTime={provider.terms.checkedAt}>{provider.terms.checkedAt}</time>.{" "}
            <a className="kiro-consent-link" href={provider.terms.url} target="_blank" rel="noreferrer">
              Read the FAQ
            </a>
          </figcaption>
        </figure>

        <p className="kiro-consent-reading">
          The same answer lists "ACP compatible IDEs" as allowed. Harnessify is a harness, not an IDE.
        </p>

        <label className="kiro-consent-check">
          <input
            className="kiro-consent-checkbox"
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span className="kiro-consent-check-label">I have confirmed that my Kiro plan permits this.</span>
        </label>

        <div className="kiro-consent-actions">
          <button className="kiro-consent-cancel" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button className="kiro-consent-confirm" type="button" onClick={onConfirm} disabled={!confirmed}>
            Enable Kiro
          </button>
        </div>
      </section>
    </div>
  );
}
