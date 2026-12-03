import { useState } from "react";
import type { Settings } from "../../shared/types";

export function SettingsView({ settings, onSave }: { settings: Settings; onSave: (settings: Settings) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<Settings>(settings);
  return (
    <div className="settings-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">SETTINGS</div>
          <h1>Instrument settings</h1>
          <p className="page-sub">The app sends no telemetry. The engine and the provider CLIs have their own network behaviour.</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="panel">
          <h2>Engine</h2>
          <label className="field">
            <span>Engine path</span>
            <input
              value={draft.enginePath ?? ""}
              placeholder="Leave empty to use the bundled engine, then PATH"
              onChange={(event) => setDraft({ ...draft, enginePath: event.target.value || null })}
            />
            <small>The app never runs the Windows .cmd shim. It runs Node with the CLI entry.</small>
          </label>
          <label className="field">
            <span>Last project folder</span>
            <input
              value={draft.lastFolder ?? ""}
              placeholder="/path/to/project"
              onChange={(event) => setDraft({ ...draft, lastFolder: event.target.value || null })}
            />
          </label>
        </section>

        <section className="panel">
          <h2>Appearance</h2>
          <div className="segmented" role="group" aria-label="Theme">
            {(["dark", "light", "system"] as const).map((theme) => (
              <button
                key={theme}
                className={draft.theme === theme ? "seg active" : "seg"}
                onClick={() => setDraft({ ...draft, theme })}
              >
                {theme}
              </button>
            ))}
          </div>
          <p className="muted">Dark is the default. The signal color is reserved for live state and the primary action.</p>
        </section>

        <section className="panel">
          <h2>Attention</h2>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.notifications}
              onChange={(event) => setDraft({ ...draft, notifications: event.target.checked })}
            />
            <span>Desktop notification when a run ends or needs approval</span>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.updateCheck}
              onChange={(event) => setDraft({ ...draft, updateCheck: event.target.checked })}
            />
            <span>Check for updates on launch</span>
          </label>
          <p className="muted">Notifications never include prompt text or model output.</p>
        </section>

        <section className="panel">
          <h2>Privacy</h2>
          <div className="kv">
            <span>Telemetry</span>
            <strong>Off</strong>
          </div>
          <div className="kv">
            <span>Crash upload</span>
            <strong>Off</strong>
          </div>
          <div className="kv">
            <span>Remote fonts or scripts</span>
            <strong>None</strong>
          </div>
          <p className="muted">Provider CLIs and the engine have their own network and telemetry behaviour, which the app does not control.</p>
        </section>
      </div>

      <div className="settings-actions">
        <button className="primary" onClick={() => onSave(draft)}>
          Save settings
        </button>
      </div>
    </div>
  );
}
