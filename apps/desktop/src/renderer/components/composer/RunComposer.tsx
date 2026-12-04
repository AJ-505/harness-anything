import { BotIcon, FolderIcon, Minimize2Icon, PaperclipIcon, type LucideIcon } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useState } from "react";

import { Button } from "~/components/ui/button";
import { Kbd } from "~/components/ui/kbd";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import type { ProviderId, ProviderView, StartRunRequest } from "../../../shared/types";
import {
  DEFAULT_SEND_SHORTCUT,
  canSubmit,
  chooseProvider,
  composerBlocker,
  composerPlaceholder,
  folderLabel,
  isSubmitKey,
  type RunLevel,
  type RunPolicy,
} from "../../lib/composerLogic";
import { ComposerContextLabel } from "./ComposerContextLabel";
import { ComposerControl } from "./ComposerControl";
import { ComposerSurface } from "./ComposerSurface";
import { PolicyPicker } from "./PolicyPicker";
import { ProviderPicker } from "./ProviderPicker";

const SEND_BUTTON_CLASS =
  "relative isolate flex h-9 w-9 items-center justify-center overflow-hidden rounded-full shadow-xs transition-all duration-150 enabled:cursor-pointer enabled:inset-shadow-control-highlight hover:scale-105 active:inset-shadow-control-pressed active:shadow-none disabled:pointer-events-none disabled:shadow-none disabled:hover:scale-100 sm:h-8 sm:w-8 [&_svg]:pointer-events-none bg-message-action text-message-action-foreground enabled:shadow-message-action/24 hover:bg-message-action-hover disabled:bg-foreground/12 disabled:text-muted-foreground";

const STOP_BUTTON_CLASS =
  "flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-destructive/90 text-white shadow-xs shadow-destructive/24 inset-shadow-control-highlight transition-colors duration-150 hover:bg-destructive active:inset-shadow-control-pressed active:shadow-none [&_svg]:pointer-events-none size-8 sm:h-8 sm:w-8";

const LEVEL_WORD: Record<RunLevel, string> = { full: "Full", light: "Light" };

const LEVEL_ICON: Record<RunLevel, LucideIcon> = { full: BotIcon, light: Minimize2Icon };

const LEVEL_TRIGGER_SUFFIX_CLASS =
  "flex shrink-0 items-center gap-1.5 text-muted-foreground group-hover/model-trigger:text-foreground group-data-pressed/model-trigger:text-foreground group-data-popup-open/model-trigger:text-foreground -ms-0.5";

export type RunComposerOptions = Pick<StartRunRequest, "level" | "policy">;

export interface RunComposerSubmission {
  prompt: string;
  providerId: ProviderId;
  options: RunComposerOptions;
}

export interface RunComposerProps {
  providers: ReadonlyArray<ProviderView>;
  repoDir: string | null;
  busy: boolean;
  disabledReason?: string | null;
  placeholder?: string;
  onSubmit: (request: RunComposerSubmission) => void;
  onChooseFolder: () => void;
  onRequestConsent: (providerId: ProviderId) => void;
  onStop?: () => void;
}

export function RunComposer(props: RunComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [requestedProvider, setRequestedProvider] = useState<ProviderId | null>(null);
  const [policy, setPolicy] = useState<RunPolicy>("workspace");
  const [level, setLevel] = useState<RunLevel>("full");

  const selected = chooseProvider(props.providers, requestedProvider);
  const blocker = composerBlocker({
    busy: props.busy,
    repoDir: props.repoDir,
    disabledReason: props.disabledReason ?? null,
    provider: selected,
  });
  const sendable = canSubmit(prompt, blocker);
  const placeholder = composerPlaceholder(props.busy ? null : blocker, props.placeholder);
  const LevelIcon = LEVEL_ICON[level];

  const submit = () => {
    if (selected === null || !sendable) return;
    props.onSubmit({
      prompt: prompt.trim(),
      providerId: selected.id,
      options: { level, policy },
    });
    setPrompt("");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const isSubmit = isSubmitKey(
      {
        key: event.key,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        repeat: event.repeat,
        isComposing: event.nativeEvent.isComposing,
        keyCode: event.keyCode,
      },
      DEFAULT_SEND_SHORTCUT,
      prompt,
    );
    if (!isSubmit) return;
    event.preventDefault();
    submit();
  };

  const toggleLevel = () => setLevel(level === "full" ? "light" : "full");

  return (
    <div className="relative">
      <ComposerSurface.Shell contextRow>
        <ComposerSurface.Host>
          <form
            onSubmit={handleSubmit}
            className="mx-auto w-full min-w-0 max-w-(--chat-content-max-width)"
            data-chat-composer-form="true"
          >
            <div className="relative">
              <ComposerSurface.Main>
                <div
                  data-chat-composer-surface="true"
                  className="rounded-2xl transition-[background-color] duration-200"
                >
                  <div
                    data-chat-composer-body="true"
                    className="relative px-4 pb-2 pt-3.5 sm:pt-4"
                  >
                    <div className="relative flow-root font-(family-name:--font-composer,var(--font-sans)) text-(length:--font-size-prompt,var(--text-sm)) max-sm:pointer-coarse:text-(length:--font-size-prompt-touch)">
                      <textarea
                        aria-label="Run prompt"
                        aria-multiline="true"
                        aria-placeholder={placeholder}
                        data-testid="composer-editor"
                        rows={1}
                        value={prompt}
                        onChange={(event) => setPrompt(event.target.value)}
                        onKeyDown={handleKeyDown}
                        className="composer-tiptap -m-1 block w-[calc(100%+--spacing(2))] max-h-52 min-h-[calc(2lh+--spacing(2))] field-sizing-content resize-none overflow-y-auto p-1 whitespace-pre-wrap wrap-break-word bg-transparent leading-relaxed text-foreground focus:outline-none"
                      />
                      {prompt.length === 0 ? (
                        <div className="pointer-events-none absolute inset-0 leading-relaxed text-placeholder">
                          {placeholder}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div
                    data-chat-composer-footer="true"
                    className="flex min-w-0 flex-nowrap items-center overflow-visible px-2 pb-2"
                  >
                    <div className="me-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled
                        aria-label="Attach files"
                      >
                        <PaperclipIcon className="translate-y-px" />
                      </Button>
                    </div>
                    <div
                      data-chat-composer-actions="right"
                      className="flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-2"
                    >
                      <div
                        data-chat-composer-controls="footer"
                        data-chat-composer-footer-controls="true"
                        className="relative flex min-w-0 flex-1 items-center justify-end gap-0.5"
                      >
                        <ProviderPicker
                          providers={props.providers}
                          selected={selected}
                          onSelect={setRequestedProvider}
                          onRequestConsent={props.onRequestConsent}
                          triggerSuffix={
                            <span className={LEVEL_TRIGGER_SUFFIX_CLASS}>
                              <span data-composer-control-label className="max-w-24 truncate">
                                {LEVEL_WORD[level]}
                              </span>
                            </span>
                          }
                        />
                      </div>
                      {props.busy ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                className={STOP_BUTTON_CLASS}
                                disabled={props.onStop === undefined}
                                onClick={() => props.onStop?.()}
                                aria-label="Stop run"
                              />
                            }
                          >
                            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                              <rect x="2" y="2" width="8" height="8" rx="1.5" />
                            </svg>
                          </TooltipTrigger>
                          <TooltipPopup>Stop run</TooltipPopup>
                        </Tooltip>
                      ) : (
                        <Tooltip>
                          <TooltipTrigger render={<span className="inline-flex" />}>
                            <button
                              type="submit"
                              className={SEND_BUTTON_CLASS}
                              disabled={!sendable}
                              aria-label={blocker ?? "Submit message"}
                            >
                              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                                <path
                                  d="M7 11.5V2.5M7 2.5L3 6.5M7 2.5L11 6.5"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </button>
                          </TooltipTrigger>
                          <TooltipPopup>
                            {blocker ?? (
                              <>
                                Submit message <Kbd>Enter</Kbd>
                              </>
                            )}
                          </TooltipPopup>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                </div>
              </ComposerSurface.Main>
            </div>
          </form>
        </ComposerSurface.Host>
        <div className="min-h-0">
          <div className="relative z-0">
            <div className="pointer-events-auto">
              <ComposerSurface.ContextStrip className="gap-1 text-xs font-normal text-foreground/70 dark:text-muted-foreground">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <ComposerControl
                        size="xs"
                        className="min-w-0 max-w-[48%] flex-initial justify-start"
                        aria-label="Choose folder"
                        data-composer-context-control
                        onClick={props.onChooseFolder}
                      />
                    }
                  >
                    <FolderIcon className="size-3" aria-hidden="true" />
                    <ComposerContextLabel>{folderLabel(props.repoDir)}</ComposerContextLabel>
                  </TooltipTrigger>
                  <TooltipPopup>{props.repoDir ?? "No folder chosen"}</TooltipPopup>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <ComposerControl
                        size="xs"
                        className="min-w-0 max-w-[48%] flex-initial justify-start"
                        aria-label={`Run level: ${LEVEL_WORD[level]}`}
                        data-composer-context-control
                        onClick={toggleLevel}
                      />
                    }
                  >
                    <LevelIcon className="size-3" aria-hidden="true" />
                    <ComposerContextLabel>{`${LEVEL_WORD[level]} run`}</ComposerContextLabel>
                  </TooltipTrigger>
                  <TooltipPopup>
                    {level === "full"
                      ? "Full run. Click to switch to a light run"
                      : "Light run. Click to switch to a full run"}
                  </TooltipPopup>
                </Tooltip>
                <PolicyPicker policy={policy} onChange={setPolicy} />
              </ComposerSurface.ContextStrip>
            </div>
          </div>
        </div>
      </ComposerSurface.Shell>
    </div>
  );
}
