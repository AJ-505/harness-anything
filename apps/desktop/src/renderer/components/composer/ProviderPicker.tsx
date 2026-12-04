import { CheckIcon, CircleAlertIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import type { ProviderId, ProviderView } from "../../../shared/types";
import { providerInitials, providerStatus } from "../../lib/composerLogic";
import { ComposerControl } from "./ComposerControl";

const MODEL_TRIGGER_STATES = "data-popup-open:bg-accent data-popup-open:text-foreground";

const PICKER_ROW_CLASS =
  "flex min-h-8 cursor-pointer items-center rounded-sm px-2 py-1 text-base outline-none not-data-disabled:hover:bg-foreground/[0.09] data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-selected:text-foreground data-highlighted:bg-foreground/[0.09] data-highlighted:text-accent-foreground [&[data-highlighted][data-selected]]:bg-foreground/[0.09] [&[data-highlighted][data-selected]]:text-accent-foreground data-disabled:opacity-64 sm:min-h-7 sm:text-sm [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0";

function ProviderIcon({ label }: { label: string }) {
  return (
    <span className="relative isolate z-30 inline-flex size-4 shrink-0 items-center justify-center overflow-visible">
      <span className="text-3xs font-semibold leading-none">{providerInitials(label)}</span>
    </span>
  );
}

function ProviderRow(props: {
  provider: ProviderView;
  selected: boolean;
  onPick: (provider: ProviderView) => void;
}) {
  const { provider } = props;
  const status = providerStatus(provider);
  const row = (
    <button
      type="button"
      role="option"
      aria-selected={props.selected}
      data-selected={props.selected || undefined}
      data-disabled={status.selectable ? undefined : ""}
      onClick={() => props.onPick(provider)}
      className={cn(
        PICKER_ROW_CLASS,
        "group relative w-full !min-w-0 max-w-full cursor-pointer",
        !status.selectable && "data-disabled:pointer-events-auto data-disabled:cursor-not-allowed",
      )}
    >
      <ProviderIcon label={provider.label} />
      <div className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <div className="min-w-0 truncate text-sm font-normal leading-snug">{provider.label}</div>
        {props.selected ? <CheckIcon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
        {status.needsConsent ? <Badge variant="outline" size="sm">Needs consent</Badge> : null}
        {!status.selectable && !status.needsConsent ? (
          <Badge variant="outline" size="sm">
            Unavailable
          </Badge>
        ) : null}
      </div>
    </button>
  );
  if (status.reason === null) return row;
  return (
    <Tooltip>
      <TooltipTrigger render={row} />
      <TooltipPopup side="left" align="center">
        {status.reason}
      </TooltipPopup>
    </Tooltip>
  );
}

export interface ProviderPickerProps {
  providers: ReadonlyArray<ProviderView>;
  selected: ProviderView | null;
  onSelect: (providerId: ProviderId) => void;
  onRequestConsent: (providerId: ProviderId) => void;
  triggerSuffix?: ReactNode;
}

export function ProviderPicker(props: ProviderPickerProps) {
  const [open, setOpen] = useState(false);
  const { selected } = props;
  if (selected === null) {
    return (
      <ComposerControl disabled data-chat-provider-unavailable="true" className="shrink-0">
        <CircleAlertIcon className="size-4" />
        No provider available
      </ComposerControl>
    );
  }

  const pick = (provider: ProviderView) => {
    const status = providerStatus(provider);
    setOpen(false);
    if (status.selectable) props.onSelect(provider.id);
    else if (status.needsConsent) props.onRequestConsent(provider.id);
  };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
    >
      <PopoverTrigger
        render={
          <ComposerControl
            aria-label={`Provider: ${selected.label}`}
            size="sm"
            data-chat-provider-model-picker="true"
            className={cn(
              "min-w-0 shrink justify-between whitespace-nowrap",
              "group/model-trigger",
              MODEL_TRIGGER_STATES,
            )}
          />
        }
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span data-chat-provider-model-picker-icon className="contents">
            <ProviderIcon label={selected.label} />
          </span>
          <span
            className="min-w-0 flex-1 overflow-hidden truncate max-w-56"
            data-chat-provider-model-picker-label="true"
          >
            {selected.label}
          </span>
          {props.triggerSuffix}
        </span>
      </PopoverTrigger>
      <PopoverPopup align="end" side="top" className="before:hidden" padding="none" touchBackdrop>
        <div
          data-model-picker-content="true"
          className="relative flex w-screen max-w-90 flex-row overflow-hidden max-h-86.5"
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-muted/40">
            <div className="relative min-h-0 flex-1 overflow-hidden pr-px">
              <div
                role="listbox"
                aria-label="Providers"
                className="scrollbar-gutter-stable h-full overflow-x-hidden overflow-y-auto overscroll-y-contain py-1.5 [&::-webkit-scrollbar-track]:my-2"
              >
                <div className="pl-2 pr-px">
                  {props.providers.map((provider) => (
                    <ProviderRow
                      key={provider.id}
                      provider={provider}
                      selected={provider.id === selected.id}
                      onPick={pick}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
