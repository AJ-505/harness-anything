import { InfoIcon, XIcon } from "lucide-react";

interface ToasterProps {
  message: string | null;
  onDismiss(): void;
}

export function Toaster({ message, onDismiss }: ToasterProps) {
  if (message === null) return null;

  return (
    <div
      data-slot="toast-viewport"
      className="fixed z-100 mx-auto flex w-[calc(100%-var(--toast-inset)*2)] max-w-90 bottom-(--toast-inset) right-(--toast-inset) [--toast-inset:--spacing(4)] sm:[--toast-inset:--spacing(8)]"
    >
      <div
        role="status"
        aria-live="polite"
        data-slot="toast-root"
        className="dropdown-glass relative w-full overflow-visible select-none rounded-lg text-popover-foreground shadow-xl shadow-black/25"
      >
        <div className="absolute z-20 -top-1.5 -right-1.5">
          <button
            aria-label="Dismiss notification"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-popover/92 text-muted-foreground shadow-sm outline-none backdrop-blur-sm transition-[color,background-color,box-shadow] hover:bg-popover hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
            data-slot="toast-close"
            onClick={onDismiss}
            type="button"
          >
            <XIcon className="size-3" strokeWidth={2.25} />
          </button>
        </div>
        <div className="pointer-events-auto min-h-0 overflow-y-visible pl-3.5 text-sm transition-opacity duration-250 [overflow-x:clip] flex items-center justify-between gap-1.5 py-3">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex min-w-0 gap-2 pr-6">
              <div
                className="[&>svg]:h-lh [&>svg]:w-4 [&_svg]:pointer-events-none [&_svg]:shrink-0"
                data-slot="toast-icon"
              >
                <InfoIcon className="text-info" />
              </div>
              <p className="min-w-0 wrap-break-word font-medium" data-slot="toast-title">
                {message}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
