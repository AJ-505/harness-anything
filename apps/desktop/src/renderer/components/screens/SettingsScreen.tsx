import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { BotIcon, Settings2Icon, WrenchIcon, XIcon, type LucideIcon } from "lucide-react";
import type { ProviderId, ProviderView, Settings } from "../../../shared/types";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { DialogBackdrop } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "~/components/ui/select";
import {
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar";
import { Switch } from "~/components/ui/switch";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useNativeTitlebarHeight } from "~/lib/windowControlsOverlay";
import { ProvidersPanel } from "./ProvidersPanel";
import { SettingsRow, SettingsSection } from "./SettingsLayout";

interface SettingsScreenProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  settings: Settings;
  providers: ProviderView[];
  onSaveSettings(settings: Settings): void;
  onRequestConsent(id: ProviderId): void;
  onRefreshProviders?: () => void;
  demo: boolean;
  initialSection?: SettingsSectionId;
}

export type SettingsSectionId = "general" | "engine" | "providers";

type SectionId = SettingsSectionId;

const SECTIONS: Array<{ id: SectionId; label: string; Icon: LucideIcon }> = [
  { id: "general", label: "General", Icon: Settings2Icon },
  { id: "engine", label: "Engine", Icon: WrenchIcon },
  { id: "providers", label: "Providers", Icon: BotIcon },
];

const THEME_LABELS: Record<Settings["theme"], string> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

const THEMES: Settings["theme"][] = ["dark", "light", "system"];

function isTheme(value: string | null): value is Settings["theme"] {
  return value === "dark" || value === "light" || value === "system";
}

function TextSettingRow({
  title,
  description,
  label,
  placeholder,
  value,
  onCommit,
}: {
  title: string;
  description?: string;
  label: string;
  placeholder: string;
  value: string | null;
  onCommit(value: string | null): void;
}) {
  const [draft, setDraft] = useState(value ?? "");

  function commit() {
    const next = draft.trim() === "" ? null : draft.trim();
    if (next !== value) onCommit(next);
  }

  return (
    <SettingsRow
      title={title}
      description={description}
      control={
        <Input
          aria-label={label}
          className="w-full @min-[32rem]/settings-row:w-80"
          placeholder={placeholder}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      }
    />
  );
}

function GeneralPanel({ settings, onSaveSettings }: { settings: Settings; onSaveSettings(s: Settings): void }) {
  return (
    <>
      <p className="px-3 text-sm text-muted-foreground sm:px-4">
        The app sends no telemetry. The engine and the provider CLIs have their own network behaviour.
      </p>

      <SettingsSection title="Appearance">
        <SettingsRow
          title="Theme"
          description="Dark is the default. The signal color is reserved for live state and the primary action."
          control={
            <Select
              value={settings.theme}
              onValueChange={(value) => {
                if (isTheme(value)) onSaveSettings({ ...settings, theme: value });
              }}
            >
              <SelectTrigger size="sm" className="w-full sm:w-40" aria-label="Theme">
                <SelectValue>{THEME_LABELS[settings.theme]}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {THEMES.map((theme) => (
                  <SelectItem hideIndicator key={theme} value={theme}>
                    {THEME_LABELS[theme]}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title="Notifications">
        <SettingsRow
          title="Desktop notifications"
          description="Desktop notification when a run ends or needs approval."
          control={
            <Switch
              checked={settings.notifications}
              onCheckedChange={(notifications) => onSaveSettings({ ...settings, notifications })}
              aria-label="Desktop notifications"
            />
          }
        />
        <SettingsRow
          title="Check for updates"
          description="Check for updates on launch."
          control={
            <Switch
              checked={settings.updateCheck}
              onCheckedChange={(updateCheck) => onSaveSettings({ ...settings, updateCheck })}
              aria-label="Check for updates"
            />
          }
        />
      </SettingsSection>
      <p className="px-3 text-xs text-muted-foreground sm:px-4">
        Notifications never include prompt text or model output.
      </p>

      <SettingsSection title="Privacy">
        <SettingsRow title="Telemetry" control={<Badge variant="outline">Off</Badge>} />
        <SettingsRow title="Crash upload" control={<Badge variant="outline">Off</Badge>} />
        <SettingsRow title="Remote fonts or scripts" control={<Badge variant="outline">None</Badge>} />
      </SettingsSection>
      <p className="px-3 text-xs text-muted-foreground sm:px-4">
        Provider CLIs and the engine have their own network and telemetry behaviour, which the app does not control.
      </p>
    </>
  );
}

function EnginePanel({ settings, onSaveSettings }: { settings: Settings; onSaveSettings(s: Settings): void }) {
  return (
    <SettingsSection title="Engine">
      <TextSettingRow
        key={settings.enginePath ?? ""}
        title="Engine path"
        description="The app never runs the Windows .cmd shim. It runs Node with the CLI entry."
        label="Engine path"
        placeholder="Leave empty to use the bundled engine, then PATH"
        value={settings.enginePath}
        onCommit={(enginePath) => onSaveSettings({ ...settings, enginePath })}
      />
      <TextSettingRow
        key={settings.lastFolder ?? ""}
        title="Last project folder"
        label="Last project folder"
        placeholder="/path/to/project"
        value={settings.lastFolder}
        onCommit={(lastFolder) => onSaveSettings({ ...settings, lastFolder })}
      />
    </SettingsSection>
  );
}

export function SettingsScreen({
  open,
  onOpenChange,
  settings,
  providers,
  onSaveSettings,
  onRequestConsent,
  onRefreshProviders,
  demo,
  initialSection = "general",
}: SettingsScreenProps) {
  const [sectionId, setSectionId] = useState<SectionId>(initialSection);
  const activeLabel = SECTIONS.find((section) => section.id === sectionId)?.label ?? SECTIONS[0]?.label;
  const backdropPressRef = useRef(false);
  const popupRef = useRef<HTMLDivElement>(null);
  const nativeTitlebarHeight = useNativeTitlebarHeight();

  const panels: Record<SectionId, ReactNode> = {
    general: <GeneralPanel settings={settings} onSaveSettings={onSaveSettings} />,
    engine: <EnginePanel settings={settings} onSaveSettings={onSaveSettings} />,
    providers: (
      <ProvidersPanel
        providers={providers}
        onConsent={onRequestConsent}
        {...(onRefreshProviders ? { onRefresh: onRefreshProviders } : {})}
        demo={demo}
      />
    ),
  };

  return (
    <DialogPrimitive.Root
      open={open}
      disablePointerDismissal
      onOpenChange={(nextOpen) => {
        if (nextOpen) return;
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && popupRef.current?.contains(focused)) focused.blur();
        onOpenChange(false);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogBackdrop />
        <DialogPrimitive.Viewport
          style={
            {
              "--app-modal-titlebar-height": `${nativeTitlebarHeight}px`,
              "--app-modal-top-inset": `max(env(safe-area-inset-top), ${nativeTitlebarHeight}px)`,
              "--app-modal-sm-top": `max(1.5rem, ${nativeTitlebarHeight}px)`,
            } as CSSProperties
          }
          className="fixed inset-0 z-50 flex items-center justify-center sm:p-6 sm:pt-(--app-modal-sm-top) lg:p-10"
          onPointerDown={(event) => {
            backdropPressRef.current = event.target === event.currentTarget;
          }}
          onClick={(event) => {
            if (backdropPressRef.current && event.target === event.currentTarget) onOpenChange(false);
            backdropPressRef.current = false;
          }}
        >
          <DialogPrimitive.Popup
            ref={popupRef}
            initialFocus={popupRef}
            finalFocus={false}
            aria-label="Settings"
            data-slot="dialog-popup"
            data-app-modal=""
            className="relative flex size-full min-h-0 min-w-0 flex-col overflow-hidden bg-background max-sm:pt-(--app-modal-top-inset) max-sm:pb-safe text-foreground outline-none transition-[opacity,scale] duration-150 ease-out [-webkit-app-region:no-drag] data-ending-style:scale-[0.985] data-ending-style:opacity-0 data-starting-style:scale-[0.985] data-starting-style:opacity-0 sm:max-h-[60rem] sm:max-w-[80rem] sm:rounded-2xl sm:border sm:shadow-2xl/40"
          >
            <div
              aria-hidden
              className="absolute inset-x-0 top-0 hidden h-(--app-modal-titlebar-height) [-webkit-app-region:drag] max-sm:block"
            />
            <div className="relative flex min-h-0 flex-1">
              <nav
                aria-label="Settings sections"
                className="flex w-60 shrink-0 flex-col border-e bg-sidebar text-sidebar-foreground max-md:w-14"
              >
                <SidebarContent className="overflow-x-hidden">
                  <SidebarGroup>
                    <SidebarMenu>
                      {SECTIONS.map(({ id, label, Icon }) => {
                        const isActive = id === sectionId;
                        return (
                          <SidebarMenuItem key={id}>
                            <SidebarMenuButton
                              isActive={isActive}
                              aria-current={isActive ? "page" : undefined}
                              onClick={() => setSectionId(id)}
                            >
                              <Icon />
                              <span className="truncate max-md:sr-only">{label}</span>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroup>
                </SidebarContent>
              </nav>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <header className="flex h-12 shrink-0 items-center gap-3 border-b ps-5 pe-2">
                  <nav aria-label="Settings breadcrumb" className="min-w-0">
                    <ol className="m-0 flex min-w-0 list-none items-center gap-2 p-0 text-sm sm:gap-3">
                      <li className="flex shrink-0 items-center font-medium text-muted-foreground">Settings</li>
                      <li aria-hidden="true" className="flex shrink-0 items-center text-icon-muted">
                        /
                      </li>
                      <li aria-current="page" className="flex min-w-0 items-center truncate font-medium text-foreground">
                        {activeLabel}
                      </li>
                    </ol>
                  </nav>
                  <div className="ms-auto flex shrink-0 items-center gap-1">
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <DialogPrimitive.Close
                            aria-label="Close"
                            render={<Button size="icon-sm" variant="ghost" />}
                          />
                        }
                      >
                        <XIcon />
                      </TooltipTrigger>
                      <TooltipPopup side="bottom">Close (Esc)</TooltipPopup>
                    </Tooltip>
                  </div>
                </header>
                <div className="topbar-scroll-fade scrollbar-gutter-both flex-1 overflow-y-auto">
                  <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-5 pt-6 pb-12 sm:px-6">
                    {panels[sectionId]}
                  </div>
                </div>
              </div>
            </div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
