import { useId, useState } from "react";
import type { ProviderView } from "../../../shared/types";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";

interface KiroConsentDialogProps {
  provider: ProviderView;
  onCancel(): void;
  onConfirm(): void;
}

const KIRO_QUOTE =
  '"Use through third-party automation harnesses (such as OpenClaw) that route requests outside of Kiro\'s native interfaces is not permitted."';

export function KiroConsentDialog({ provider, onCancel, onConfirm }: KiroConsentDialogProps) {
  const [confirmed, setConfirmed] = useState(false);
  const checkboxId = useId();

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialogPopup>
        <AlertDialogHeader>
          <p className="text-xs font-medium text-muted-foreground">One-time consent · {provider.label}</p>
          <AlertDialogTitle>Before you enable Kiro</AlertDialogTitle>
          <AlertDialogDescription>
            Kiro is an ACP agent. Harnessify will run the unmodified <code>kiro-cli acp</code> with your own
            Kiro login. It will not read or reuse your tokens.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-2 px-6 pb-4">
          <figure className="space-y-2 rounded-lg border bg-muted/30 p-3">
            <blockquote className="text-sm italic text-foreground">
              <p>{KIRO_QUOTE}</p>
            </blockquote>
            <figcaption className="text-xs text-muted-foreground">
              Kiro pricing FAQ. Checked <time dateTime={provider.terms.checkedAt}>{provider.terms.checkedAt}</time>.{" "}
              <a
                className="underline underline-offset-4 hover:text-foreground"
                href={provider.terms.url}
                target="_blank"
                rel="noreferrer"
              >
                Read the FAQ
              </a>
            </figcaption>
          </figure>

          <p className="text-xs text-muted-foreground">
            The same answer lists "ACP compatible IDEs" as allowed. Harnessify is a harness, not an IDE.
          </p>

          <div className="flex items-start gap-2 pt-2 text-sm text-foreground">
            <Checkbox
              id={checkboxId}
              className="mt-0.5"
              checked={confirmed}
              onCheckedChange={(checked) => setConfirmed(checked)}
            />
            <label htmlFor={checkboxId}>I have confirmed that my Kiro plan permits this.</label>
          </div>
        </div>

        <AlertDialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="default" onClick={onConfirm} disabled={!confirmed}>
            Enable Kiro
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
