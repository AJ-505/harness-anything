import type { ReactNode, Ref } from "react";

export function ComposerDock({
  overlayRef,
  children,
}: {
  overlayRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div
      ref={overlayRef}
      data-chat-composer-overlay="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 pt-1.5 sm:pt-2"
    >
      <div className="chat-composer-lane w-full">
        <div
          data-chat-composer-stack="true"
          className="group/composer-stack pointer-events-auto relative z-10 mx-auto w-full max-w-(--chat-content-max-width)"
        >
          {children}
          <div
            aria-hidden
            className="h-[calc(env(safe-area-inset-bottom)+1rem)] sm:h-[calc(env(safe-area-inset-bottom)+1.25rem)]"
          />
        </div>
      </div>
    </div>
  );
}
