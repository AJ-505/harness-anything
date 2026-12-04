import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

export function ComposerContextLabel({ children }: { children: ReactNode }) {
  return (
    <span
      data-composer-label
      className="min-w-0 max-w-[240px] group-data-[compact]/composer-context:max-w-0"
    >
      <span
        data-composer-label-motion
        className={cn(
          "block w-full min-w-0 truncate [text-box:trim-both_cap_alphabetic] overflow-x-clip overflow-y-visible",
          "max-w-[240px] transition-opacity duration-180 ease-drawer group-data-[compact]/composer-context:opacity-0 motion-reduce:transition-none",
        )}
      >
        {children}
      </span>
    </span>
  );
}
