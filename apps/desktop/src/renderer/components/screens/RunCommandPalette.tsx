import {
  ArrowDownIcon,
  ArrowUpIcon,
  MessageSquareIcon,
  MoonIcon,
  MonitorIcon,
  SettingsIcon,
  SquarePenIcon,
  SunIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import type { RunSummary, Settings } from "../../../shared/types";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPanel,
} from "~/components/ui/command";
import { Kbd, KbdGroup } from "~/components/ui/kbd";

type Theme = Settings["theme"];

interface RunCommandPaletteProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  runs: RunSummary[];
  onSelectRun(id: string): void;
  onNewRun(): void;
  onOpenSettings(): void;
  onSetTheme(t: Theme): void;
}

interface PaletteRow {
  value: string;
  label: string;
  detail?: string;
  icon: ReactNode;
  run(): void;
}

interface PaletteGroup {
  label: string;
  rows: PaletteRow[];
}

const ITEM_ICON_CLASS = "size-4 text-icon-muted";

const THEME_OPTIONS: Array<{ theme: Theme; label: string; icon: ReactNode }> = [
  { theme: "light", label: "Light theme", icon: <SunIcon className={ITEM_ICON_CLASS} /> },
  { theme: "dark", label: "Dark theme", icon: <MoonIcon className={ITEM_ICON_CLASS} /> },
  { theme: "system", label: "System theme", icon: <MonitorIcon className={ITEM_ICON_CLASS} /> },
];

function buildGroups({
  runs,
  onSelectRun,
  onNewRun,
  onOpenSettings,
  onSetTheme,
}: Omit<RunCommandPaletteProps, "open" | "onOpenChange">): PaletteGroup[] {
  const groups: PaletteGroup[] = [
    {
      label: "Runs",
      rows: runs.map((run) => ({
        value: `run:${run.id}`,
        label: run.title,
        detail: `${run.status} · ${run.stage}`,
        icon: <MessageSquareIcon className={ITEM_ICON_CLASS} />,
        run: () => onSelectRun(run.id),
      })),
    },
    {
      label: "Actions",
      rows: [
        {
          value: "action:new-run",
          label: "New run",
          icon: <SquarePenIcon className={ITEM_ICON_CLASS} />,
          run: onNewRun,
        },
        {
          value: "action:settings",
          label: "Settings",
          icon: <SettingsIcon className={ITEM_ICON_CLASS} />,
          run: onOpenSettings,
        },
      ],
    },
    {
      label: "Appearance",
      rows: THEME_OPTIONS.map(({ theme, label, icon }) => ({
        value: `theme:${theme}`,
        label,
        icon,
        run: () => onSetTheme(theme),
      })),
    },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

function matchesQuery(row: PaletteRow, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || `${row.label} ${row.detail ?? ""}`.toLowerCase().includes(needle);
}

function toAutocompleteGroups(groups: PaletteGroup[]) {
  return groups.map((group) => ({ value: group.label, items: group.rows.map((row) => row.value) }));
}

function RunCommandPaletteBody({
  groups,
  onOpenChange,
}: {
  groups: PaletteGroup[];
  onOpenChange(open: boolean): void;
}) {
  const [query, setQuery] = useState("");
  const rowsByValue = new Map(groups.flatMap((group) => group.rows).map((row) => [row.value, row]));
  const filteredGroups = groups
    .map((group) => ({ label: group.label, rows: group.rows.filter((row) => matchesQuery(row, query)) }))
    .filter((group) => group.rows.length > 0);

  return (
    <Command
      items={toAutocompleteGroups(groups)}
      filteredItems={toAutocompleteGroups(filteredGroups)}
      value={query}
      onValueChange={setQuery}
    >
      <div className="relative">
        <CommandInput placeholder="Search runs, actions, and themes..." />
      </div>
      <CommandPanel className="flex max-h-[min(28rem,70vh)] min-h-0 flex-col">
        {filteredGroups.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">No matching runs or commands.</div>
        ) : (
          <CommandList>
            {filteredGroups.map((group) => (
              <CommandGroup items={group.rows.map((row) => row.value)} key={group.label}>
                <CommandGroupLabel>{group.label}</CommandGroupLabel>
                <CommandCollection>
                  {(value: string) => {
                    const row = rowsByValue.get(value);
                    if (!row) return null;
                    return (
                      <CommandItem
                        key={row.value}
                        value={row.value}
                        onMouseDown={(event) => {
                          event.preventDefault();
                        }}
                        onClick={() => {
                          onOpenChange(false);
                          row.run();
                        }}
                      >
                        <span className="flex h-5 shrink-0 items-center self-start pt-0.5">{row.icon}</span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm text-foreground">{row.label}</span>
                          {row.detail ? (
                            <span className="min-w-0 text-muted-foreground/70 text-xs">{row.detail}</span>
                          ) : null}
                        </span>
                      </CommandItem>
                    );
                  }}
                </CommandCollection>
              </CommandGroup>
            ))}
          </CommandList>
        )}
      </CommandPanel>
      <CommandFooter className="max-sm:flex-col max-sm:items-start">
        <div className="flex items-center gap-3">
          <KbdGroup>
            <Kbd>
              <ArrowUpIcon />
            </Kbd>
            <Kbd>
              <ArrowDownIcon />
            </Kbd>
            <span>Navigate</span>
          </KbdGroup>
          <KbdGroup>
            <Kbd>Enter</Kbd>
            <span>Select</span>
          </KbdGroup>
          <KbdGroup>
            <Kbd>Esc</Kbd>
            <span>Close</span>
          </KbdGroup>
        </div>
      </CommandFooter>
    </Command>
  );
}

export function RunCommandPalette({
  open,
  onOpenChange,
  runs,
  onSelectRun,
  onNewRun,
  onOpenSettings,
  onSetTheme,
}: RunCommandPaletteProps) {
  const groups = buildGroups({ runs, onSelectRun, onNewRun, onOpenSettings, onSetTheme });

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandDialogPopup aria-label="Command palette" className="overflow-hidden" data-testid="command-palette">
        <RunCommandPaletteBody groups={groups} onOpenChange={onOpenChange} />
      </CommandDialogPopup>
    </CommandDialog>
  );
}
