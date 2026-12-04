import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { cn } from "~/lib/utils";

export function SidebarSectionHeader({
  shelf,
  label,
  count,
  className,
  expanded,
  onToggle,
}: {
  shelf: "working" | "settled";
  label: string;
  count: number;
  className?: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <li className={cn("relative mx-0.5 h-8 list-none", className)}>
      <CollapsibleSectionHeader
        data-sidebar-row={`shelf:${shelf}`}
        onClick={onToggle}
        expanded={expanded}
        tone="muted"
        data-testid={`sidebar-${shelf}-shelf-toggle`}
        accessory={<span className="font-normal tabular-nums">{count}</span>}
      >
        {label}
      </CollapsibleSectionHeader>
    </li>
  );
}
