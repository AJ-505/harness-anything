import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { LockIcon, PenLineIcon, ShieldOffIcon } from "lucide-react";
import { type ComponentType, type SVGProps, useId, useState } from "react";

import { Menu, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import type { RunPolicy } from "../../lib/composerLogic";
import { ComposerContextLabel } from "./ComposerContextLabel";
import { ComposerControl } from "./ComposerControl";

interface PolicyConfig {
  label: string;
  description: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const POLICY_ORDER: ReadonlyArray<RunPolicy> = ["read", "workspace", "trusted"];

const POLICY_CONFIG: Record<RunPolicy, PolicyConfig> = {
  read: {
    label: "Read only",
    description: "Reads the target folder and changes nothing.",
    icon: LockIcon,
  },
  workspace: {
    label: "Workspace",
    description: "Edits files inside the target folder.",
    icon: PenLineIcon,
  },
  trusted: {
    label: "Trusted",
    description: "Runs without workspace limits.",
    icon: ShieldOffIcon,
  },
};

export function PolicyPicker(props: { policy: RunPolicy; onChange: (policy: RunPolicy) => void }) {
  const [open, setOpen] = useState(false);
  const [previewPolicy, setPreviewPolicy] = useState<RunPolicy | null>(null);
  const descriptionId = useId();
  const current = POLICY_CONFIG[props.policy];
  const shown = POLICY_CONFIG[previewPolicy ?? props.policy];
  return (
    <Menu open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={
                <ComposerControl
                  size="xs"
                  className="ms-auto min-w-0 shrink-0"
                  aria-label={`Permissions: ${current.label}`}
                  data-composer-context-control
                />
              }
            />
          }
        >
          <current.icon aria-hidden="true" className="size-3" />
          <ComposerContextLabel>{current.label}</ComposerContextLabel>
        </TooltipTrigger>
        <TooltipPopup>Permissions</TooltipPopup>
      </Tooltip>
      <MenuPopup side="top" align="end">
        <div data-composer-permissions className="grid w-72 gap-1.5 px-2 py-1.5">
          <div className="font-medium text-muted-foreground text-xs">Permissions</div>
          <MenuPrimitive.RadioGroup
            aria-label="Permissions"
            value={props.policy}
            onValueChange={(value: RunPolicy) => {
              if (value !== props.policy) props.onChange(value);
            }}
            className="flex rounded-lg bg-input/40 p-0.5"
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              const items = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
              );
              const index = items.findIndex((item) => item === document.activeElement);
              const next = items[index + (event.key === "ArrowRight" ? 1 : -1)];
              if (index < 0 || !next) return;
              event.preventDefault();
              event.stopPropagation();
              next.focus();
            }}
          >
            {POLICY_ORDER.map((value) => {
              const option = POLICY_CONFIG[value];
              const OptionIcon = option.icon;
              return (
                <MenuPrimitive.RadioItem
                  key={value}
                  value={value}
                  label={option.label}
                  aria-label={option.label}
                  aria-describedby={`${descriptionId}-${value}`}
                  closeOnClick
                  onPointerEnter={() => setPreviewPolicy(value)}
                  onPointerLeave={() => setPreviewPolicy(null)}
                  onFocus={() => setPreviewPolicy(value)}
                  onBlur={() => setPreviewPolicy(null)}
                  className="flex h-6 flex-1 cursor-pointer items-center justify-center text-muted-foreground outline-none first:rounded-l-md last:rounded-r-md data-disabled:cursor-not-allowed data-disabled:opacity-40 data-checked:bg-input/72 data-checked:text-foreground data-highlighted:text-foreground not-data-checked:data-highlighted:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <OptionIcon aria-hidden="true" className="size-3.5" />
                </MenuPrimitive.RadioItem>
              );
            })}
          </MenuPrimitive.RadioGroup>
          {POLICY_ORDER.map((value) => (
            <span key={value} id={`${descriptionId}-${value}`} className="sr-only">
              {POLICY_CONFIG[value].description}
            </span>
          ))}
          <div className="grid gap-0.5" aria-hidden="true">
            <span
              className={
                (previewPolicy ?? props.policy) === props.policy
                  ? "text-foreground text-sm"
                  : "text-muted-foreground text-sm"
              }
            >
              {shown.label}
            </span>
            <span className="min-h-8 text-muted-foreground text-xs leading-4">
              {shown.description}
            </span>
          </div>
        </div>
      </MenuPopup>
    </Menu>
  );
}
