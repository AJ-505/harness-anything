# Renderer foundation

This document describes the styling foundation of `apps/desktop/src/renderer`. The foundation copies T3 Code's styling layer: the Tailwind stylesheet, the `components/ui` primitives, and the small helpers those primitives import. Values and code are copied literally. Every deviation is listed in the Deviations section.

## Status

- Lint, typecheck, unit tests and the production build pass on the local machine.
- Live visual checks in Electron are not yet done.
- `apps/desktop/package-lock.json` is regenerated for the pinned dependencies.
- The `--context-chip-*` variables used by the chat area are not defined yet. They are computed at runtime in T3 Code and need a CI run to produce their literal values (see Open items).

## Import alias

`~` resolves to `src/renderer`. The alias is configured in three places:

- `vite.config.ts`: `resolve.alias`
- `vitest.config.ts`: `resolve.alias`
- `tsconfig.json`: `compilerOptions.paths` with `"~/*": ["src/renderer/*"]`

Example: `import { cn } from "~/lib/utils";`

## Entry and theme

`index.html` contains an inline boot script that runs before the React bundle, so the first paint already has the correct theme class.

- The script reads `localStorage["harnessify:theme"]`. The accepted values are `"light"`, `"dark"` and `"system"`. Any other value, or a missing key, means `"system"`.
- With `"system"`, the script follows `prefers-color-scheme: dark`.
- The script adds the class `dark` to `<html>` for the dark theme, and removes it otherwise.
- It sets `<meta name="theme-color">` to `#000000` for dark and `#ffffff` for light.

`main.tsx` imports `@fontsource-variable/inter` and then `./index.css`, and renders `<App />` inside `StrictMode`.

Tailwind variants defined in `index.css`:

- `dark`: `&:is(.dark, .dark *)`
- `light`: `&:not(.dark, .dark *)`
- `wco`: `&:is(.wco, .wco *)`. The class `wco` is set on `<html>` while the window controls overlay is visible (`lib/windowControlsOverlay.ts`).
- `any-hover`: a hover media guard.

Platform classes such as `electron-windows` are set on `<html>` by `syncDocumentElectronPlatformClasses` in `lib/windowControlsOverlay.ts`.

The T3 Code runtime theme engine (palette, contrast, font and context-chip writers) is not part of this foundation. Without it, the `:root` and dark defaults below are the only values in effect.

## Default font stacks

- `--font-sans`: `-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui, sans-serif`
- `--font-mono`: `ui-monospace, "SF Mono", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace`

Both are defined in `@theme`. The Inter face is loaded by `@fontsource-variable/inter` in `main.tsx`.

## Default font sizes

| Setting | Default | Allowed range | Where it is defined |
| --- | --- | --- | --- |
| Interface | 16px | 12 to 20 | `font-size: 16px` on `:root` |
| Prompt | 14px (`var(--text-sm)`, Tailwind default `0.875rem`) | 12 to 20 | `--font-size-prompt` on `:root` |
| Code | 13px | 10 to 18 | `--font-size-code: 13px` on `:root` |
| Diff | 13px | not exposed | `--diffs-font-size: 13px` on `:root` |

Font smoothing defaults to on, as in T3 Code: `-webkit-font-smoothing: antialiased` on `:root`.

## Components and import paths

All `components/ui` files are copied from T3 Code. Names in parentheses are aliases exported by the same module.

- `~/components/ui/alert-dialog`: AlertDialog, AlertDialogPortal, AlertDialogBackdrop (AlertDialogOverlay), AlertDialogPopup (AlertDialogContent), AlertDialogHeader, AlertDialogFooter, AlertDialogTitle, AlertDialogDescription, AlertDialogClose, AlertDialogViewport
- `~/components/ui/autocomplete`: Autocomplete, AutocompleteInput, AutocompleteTrigger, AutocompletePopup, AutocompleteItem, AutocompleteGroup, AutocompleteGroupLabel, AutocompleteEmpty, AutocompleteList, AutocompleteListHeading, AutocompleteListVirtualized, AutocompleteClear, AutocompleteCollection
- `~/components/ui/badge`: Badge, badgeVariants
- `~/components/ui/button`: Button, buttonVariants, InlineButton, type ButtonSize, type ButtonVariant
- `~/components/ui/closing-positioner`: renderClosingPositioner
- `~/components/ui/collapsible`: Collapsible, CollapsibleTrigger, CollapsiblePanel (CollapsibleContent)
- `~/components/ui/collapsible-section-header`: CollapsibleSectionHeader, SectionHeaderStatus
- `~/components/ui/command`: Command, CommandCollection, CommandDialog, CommandDialogPopup, CommandDialogTrigger, CommandFooter, CommandFooterAction, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandList, CommandListHeading, CommandListVirtualized, CommandPanel, CommandShortcut
- `~/components/ui/dialog`: ControlledOpenContext, renderRetainedPopup, Dialog, DialogTrigger, DialogPortal, DialogClose, DialogBackdrop (DialogOverlay), DialogPopup (DialogContent), DialogHeader, DialogFooter, DialogTitle, DialogDescription, DialogPanel, DialogViewport
- `~/components/ui/dialog-styles`: DIALOG_BACKDROP_CLASS, DIALOG_MEDIA_BACKDROP_CLASS, DIALOG_MOBILE_SHEET_CLASS, DIALOG_POPUP_CLASS, DIALOG_MEDIA_POPUP_CLASS
- `~/components/ui/empty`: Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia
- `~/components/ui/group`: Group (ButtonGroup), GroupSeparator (ButtonGroupSeparator), groupVariants
- `~/components/ui/input`: Input, type InputProps
- `~/components/ui/input-group`: InputGroup, InputGroupAddon, InputGroupInput
- `~/components/ui/kbd`: Kbd, KbdGroup
- `~/components/ui/label`: Label
- `~/components/ui/menu`: Menu (DropdownMenu), MenuTrigger, MenuPopup (DropdownMenuContent), MenuSearchInput, MenuGroup, MenuItem, MenuItemLabel, MenuCheckboxItem, MenuRadioGroup, MenuRadioItem, MenuRadioItemIndicator, MenuGroupLabel, MenuSeparator, MenuItemDetail, MenuShortcut, MenuSub, MenuSubTrigger, MenuSubPopup. Each `Menu*` name also has a `DropdownMenu*` alias.
- `~/components/ui/popover`: PopoverCreateHandle, Popover, PopoverTrigger, PopoverPopup (PopoverContent), PopoverTitle, PopoverClose
- `~/components/ui/scroll-area`: ScrollArea, ScrollBar, getVirtualizedScrollFadeClassName
- `~/components/ui/select`: Select, SelectTrigger, SelectButton, SelectValue, SelectPopup (SelectContent), SelectItem, SelectGroup, SelectGroupLabel
- `~/components/ui/separator`: Separator
- `~/components/ui/sheet`: Sheet, SheetPortal, SheetBackdrop (SheetOverlay), SheetPopup (SheetContent), SheetHeader, SheetTitle, SheetDescription
- `~/components/ui/sidebar`: Sidebar, SidebarProvider, SidebarInput, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarRail, SidebarTrigger, useSidebar, useSidebarVisibility
- `~/components/ui/sidebarState`: resolveSidebarState, type ResponsiveSidebarState
- `~/components/ui/skeleton`: Skeleton
- `~/components/ui/spinner`: Spinner
- `~/components/ui/switch`: Switch
- `~/components/ui/textarea`: Textarea, type TextareaProps
- `~/components/ui/toggle`: Toggle, toggleVariants
- `~/components/ui/toggle-group`: ToggleGroup, Toggle, ToggleGroupItem (Toggle)
- `~/components/ui/tooltip`: TooltipProvider, Tooltip, TooltipTrigger, TooltipPopup, TooltipScrollDismissArea

Other modules:

- `~/components/MorphIcon`: MorphIcon
- `~/hooks/useResizeDrag`: useResizeDrag, type ResizeBounds
- `~/hooks/useMediaQuery`: useMediaQuery, type MediaQueryInput
- `~/hooks/useLocalStorage`: setLocalStorageItem
- `~/lib/utils`: cn, isMacPlatform, isWindowsPlatform
- `~/lib/visibleAnimation`: observeVisibleAnimation
- `~/lib/accessibilityAnnouncements`: announceSidebarVisibility
- `~/lib/windowControlsOverlay`: windowControlsOverlayHeight, onWindowControlsOverlayGeometryChange, syncDocumentWindowControlsOverlayClass, useNativeTitlebarHeight, syncDocumentElectronPlatformClasses
- `~/env`: isElectron (true when the preload exposes `window.desktop`)

## Deviations from T3 Code

- Comments were removed from every copied TypeScript and TSX file, and from `index.css`. This includes JSDoc blocks and one `oxlint-disable-next-line` directive in `components/ui/tooltip.tsx` that referred to a T3 Code lint rule this project does not load.
- `components/ui/sidebar.tsx`: the `effect/Schema` import is removed. The persisted width is written with `setLocalStorageItem(key, width)` and no schema argument.
- `hooks/useLocalStorage.ts` is a new, minimal setter (JSON-encodes a number). T3 Code's version is built on the effect runtime, which this project does not use.
- `env.ts` is new. T3 Code checks `window.desktopBridge`. This project checks `window.desktop`, which is what its preload exposes.
- `lib/utils.ts`: `isMacPlatform` uses a local regex (`/mac|iphone|ipad|ipod/i`). `isWindowsPlatform` (`/^win(dows)?/i`) is added because `windowControlsOverlay.ts` needs it.
- `components/ui/collapsible-section-header.tsx` imports `cn` from `~/lib/utils` instead of a relative path. It resolves to the same file.
- `index.css` had these blocks removed because they belong to dropped features: the diff-viewer color-scheme blocks, the diff render-surface blocks, the KaTeX display blocks, and the mermaid streaming selector. The remaining diff tokens (`--diff-*`, `--color-diff-*`, `--diffs-*`) are kept.
- `index.css` `:root` gained the sizing defaults listed above (font size, font smoothing, prompt, code and diff sizes).
- `index.html` and `main.tsx` are written for this project. The boot script uses the `harnessify:theme` key. `main.tsx` keeps the T3 import order and the `<App />` render.
- Dependency versions are pinned to the versions that T3 Code resolves in its lockfile, not to caret ranges.
- `styles.css` was removed with the legacy screens during integration.
- `index.css` also drops the `::highlight(...)` rules (thread find and assistant citations), the `--assistant-citation-highlight-opacity` property, because nothing in this project creates CSS highlights. Lightning CSS warns on those rules during the build.
- `vite.config.ts` aliases the bare `lucide` import to `node_modules/lucide/dist/esm/lucide/src/lucide.js`. The `lucide` 0.564.0 package names `dist/esm/lucide.js` as its module entry, and that file does not exist. The config also splits vendor code into chunks, so no chunk exceeds Vite's 500 kB warning limit.
- `tsconfig.json` maps `~/*` to `./src/renderer/*`, because TypeScript 5.9 requires a leading `./` for paths without `baseUrl`.
- `components/ui/sidebar.tsx` and `components/ui/toggle-group.tsx` memoize their context values, and `setMobileSheetElement` is a stable callback. Only the code changed. Markup and classNames are unchanged.
- `components/ui/command.tsx` keeps `autoFocus`. The override for `jsx-a11y/no-autofocus` is limited to that file in `apps/desktop/.oxlintrc.json`, because removing it would change focus on open.

## Open items

- The secret scanner now passes on the working tree.
- Context-chip variables (`--context-chip-*`, and `--context-chip-invalid`): T3 Code computes these at runtime. The literal values come from a CI run of T3 Code's solver. They are absent until that run is done.

## CSS custom properties

Each table lists one scope. The Light column is the value in the plain (non-dark) block. The Dark column is the value inside `@variant dark`, which compiles to the `.dark` ancestor selector. `(same as light)` means no dark override exists. `(not set)` means the variable has no value in that scope. Preset-theme blocks (`html[data-theme-id=...]`) are selected only when a theme ID is set, which the foundation does not do.

The `:root` scope is the default set. Its dark values apply under `html.dark`. The `@theme` and `@theme inline` tables are Tailwind theme tokens. Their values are fixed and do not vary by theme. The `dark` cell in those tables is `n/a`.

`--diff-added-icon` has a dark value only. In T3 Code it has no light value either, and it is kept as copied.

#### Scope: `:root`

| Variable | Light | Dark |
| --- | --- | --- |
| `--app-scrollbar-width` | `6px` | (same as light) |
| `--appearance-contrast-base` | `100%` | (same as light) |
| `--appearance-contrast-boost` | `0%` | (same as light) |
| `--appearance-contrast-border-boost` | `0%` | (same as light) |
| `--appearance-contrast-target` | `black` | `white` |
| `--app-scrollbar-thumb` | `rgb(217 217 217)` | `rgb(255 255 255 / 8%)` |
| `--app-scrollbar-thumb-hover` | `rgb(191 191 191)` | `rgb(255 255 255 / 12%)` |
| `--font-size-prompt` | `var(--text-sm)` | (same as light) |
| `--font-size-code` | `13px` | (same as light) |
| `--diffs-font-size` | `13px` | (same as light) |
| `--control-radius` | `0.5rem` | (same as light) |
| `--sidebar-content-inset` | `0.5rem` | (same as light) |
| `--sidebar-control-gap` | `0.5rem` | (same as light) |
| `--sidebar-icon-color` | `color-mix( in srgb, var(--contrast-sidebar-muted-foreground) 85%, var(--sidebar) )` | (same as light) |
| `--sidebar-row-content-inset` | `0.625rem` | (same as light) |
| `--command-shell-inset` | `0.5rem` | (same as light) |
| `--command-content-inset` | `1rem` | (same as light) |
| `--floating-content-inset` | `0.75rem` | (same as light) |
| `--z-sheet` | `46` | (same as light) |
| `--glass-blur` | `12px` | `16px` |
| `--glass-opacity` | `80%` | (same as light) |
| `--glass-saturation` | `1.14` | `1.08` |
| `--desktop-window-right-resize-inset` | `0px` | (same as light) |
| `--workspace-topbar-height` | `52px` | (same as light) |
| `--workspace-controls-top` | `0px` | (same as light) |
| `--workspace-controls-left` | `calc(env(safe-area-inset-left) + 0.75rem)` | (same as light) |
| `--workspace-controls-right` | `calc(env(safe-area-inset-right) + 0.75rem)` | (same as light) |
| `--workspace-native-controls-inset` | `0px` | (same as light) |
| `--workspace-titlebar-control-size` | `1.75rem` | (same as light) |
| `--workspace-titlebar-control-gap` | `0.75rem` | (same as light) |
| `--workspace-titlebar-scroll-fade-height` | `1.5rem` | (same as light) |
| `--chat-content-max-width` | `46rem` | (same as light) |
| `--thread-details-panel-width` | `17.5rem` | (same as light) |
| `--font-size-prompt-touch` | `max(var(--font-size-prompt, 1rem), 16px)` | (same as light) |
| `--workspace-gutter` | `0.75rem` | (same as light) |
| `--workspace-gutter-start` | `calc(env(safe-area-inset-left) + var(--workspace-gutter))` | (same as light) |
| `--workspace-gutter-end` | `calc(env(safe-area-inset-right) + var(--workspace-gutter))` | (same as light) |
| `--stage-art-top` | `oklch(0.782169 0.123386 240.226)` | `oklch(0.581473 0.149124 256.9)` |
| `--stage-art-mid` | `oklch(0.616111 0.195824 259.735)` | `oklch(0.456509 0.159377 261.945)` |
| `--stage-art-bottom` | `oklch(0.441553 0.232394 265.474)` | `oklch(0.291327 0.136578 267.649)` |
| `--stage-art-highlight` | `oklch(0.951597 0.037289 215.482)` | (same as light) |
| `--stage-art-secondary` | `oklch(0.794668 0.12136 235.46)` | (same as light) |
| `--stage-art-tertiary` | `oklch(0.678991 0.170261 275.365)` | (same as light) |
| `--stage-art-line` | `oklch(0.959666 0.029238 218.179)` | (same as light) |
| `--stage-art-celeste-highlight` | `oklch(0.968763 0.045822 196.42)` | (same as light) |
| `--stage-art-celeste-secondary` | `oklch(0.827395 0.126071 211.26)` | (same as light) |
| `--stage-art-violet-highlight` | `oklch(0.895381 0.053248 286.447)` | (same as light) |
| `--stage-art-grid-line` | `oklch(0.966822 0.01757 239.99)` | (same as light) |
| `--stage-night-base-top` | `oklch(0.283792 0.117327 297.201)` | (same as light) |
| `--stage-night-base-mid` | `oklch(0.227147 0.086086 277.99)` | (same as light) |
| `--stage-night-base-bottom` | `oklch(0.200528 0.055699 261.216)` | (same as light) |
| `--stage-night-top` | `var(--stage-night-base-top)` | (same as light) |
| `--stage-night-mid` | `var(--stage-night-base-mid)` | (same as light) |
| `--stage-night-bottom` | `var(--stage-night-base-bottom)` | (same as light) |
| `--stage-night-highlight` | `oklch(0.707246 0.157418 252.091)` | (same as light) |
| `--stage-night-secondary` | `oklch(0.600473 0.182225 277.296)` | (same as light) |
| `--stage-night-tertiary` | `oklch(0.62583 0.210886 305.994)` | (same as light) |
| `--stage-night-line` | `oklch(0.938794 0.029114 273.103)` | (same as light) |
| `--stage-night-glow-highlight` | `oklch(0.553749 0.176543 271.958)` | (same as light) |
| `--stage-night-glow-secondary` | `oklch(0.345571 0.117466 273.568)` | (same as light) |
| `--stage-night-sparkle` | `oklch(0.880867 0.057747 269.011)` | (same as light) |
| `--radius` | `0.5rem` | (same as light) |
| `--background` | `var(--color-zinc-25)` | `#000` |
| `--app-chrome-background` | `var(--background)` | (same as light) |
| `--toolbar-background` | `var(--app-chrome-background)` | (same as light) |
| `--toolbar-foreground` | `var(--foreground)` | (same as light) |
| `--toolbar-border` | `var(--border)` | (same as light) |
| `--toolbar-control` | `var(--popover)` | (same as light) |
| `--toolbar-control-foreground` | `var(--foreground)` | (same as light) |
| `--toolbar-control-hover` | `var(--accent)` | (same as light) |
| `--surface-raised` | `color-mix(in srgb, var(--card) 20%, transparent)` | `color-mix(in srgb, var(--color-neutral-950) 97%, var(--color-white))` |
| `--foreground` | `var(--color-zinc-900)` | `var(--color-neutral-100)` |
| `--card` | `var(--color-white)` | `color-mix(in srgb, var(--color-neutral-950) 97%, var(--color-white))` |
| `--card-foreground` | `var(--color-zinc-900)` | `var(--color-neutral-100)` |
| `--popover` | `var(--color-white)` | `color-mix(in srgb, var(--color-neutral-950) 97%, var(--color-white))` |
| `--popover-foreground` | `var(--color-zinc-900)` | `var(--color-neutral-100)` |
| `--primary` | `oklch(0.488 0.217 264)` | `oklch(0.571 0.21 264)` |
| `--primary-foreground` | `var(--color-white)` | (same as light) |
| `--secondary` | `var(--color-zinc-50)` | `--alpha(var(--color-white) / 3%)` |
| `--secondary-foreground` | `var(--color-zinc-800)` | `var(--color-neutral-100)` |
| `--muted` | `var(--color-zinc-50)` | `--alpha(var(--color-white) / 3%)` |
| `--muted-foreground` | `var(--color-zinc-500)` | `var(--color-neutral-400)` |
| `--placeholder` | `var(--muted-foreground)` | (same as light) |
| `--secondary-label` | `var(--muted-foreground)` | (same as light) |
| `--icon-muted` | `var(--muted-foreground)` | (same as light) |
| `--message-surface` | `color-mix(in srgb, var(--color-zinc-200) 55%, var(--color-zinc-100))` | `color-mix(in srgb, var(--color-neutral-950) 92%, var(--color-white))` |
| `--message-foreground` | `var(--foreground)` | (same as light) |
| `--message-action` | `var(--primary)` | (same as light) |
| `--message-action-foreground` | `var(--primary-foreground)` | (same as light) |
| `--message-action-hover` | `color-mix(in srgb, var(--primary) 90%, var(--background))` | (same as light) |
| `--accent` | `var(--color-zinc-100)` | `--alpha(var(--color-white) / 4%)` |
| `--accent-foreground` | `var(--color-zinc-900)` | `var(--color-neutral-100)` |
| `--error` | `var(--color-red-500)` | `color-mix(in srgb, var(--color-red-500) 90%, var(--color-white))` |
| `--error-foreground` | `var(--color-red-700)` | `var(--color-red-400)` |
| `--tool-error-icon` | `var(--error)` | `#fca5a5` |
| `--error-surface` | `color-mix(in srgb, var(--error) 8%, transparent)` | `color-mix(in srgb, var(--error) 16%, transparent)` |
| `--destructive` | `var(--error)` | (same as light) |
| `--border` | `var(--color-zinc-200)` | `--alpha(var(--color-white) / 8%)` |
| `--input` | `var(--color-zinc-300)` | `--alpha(var(--color-white) / 11%)` |
| `--ring` | `var(--primary)` | (same as light) |
| `--destructive-foreground` | `var(--error-foreground)` | (same as light) |
| `--info` | `var(--color-blue-500)` | (same as light) |
| `--info-foreground` | `var(--color-blue-700)` | `var(--color-blue-400)` |
| `--guest` | `var(--color-fuchsia-500)` | (same as light) |
| `--guest-foreground` | `var(--color-fuchsia-600)` | `var(--color-fuchsia-300)` |
| `--guest-surface` | `color-mix(in srgb, var(--guest) 14%, var(--message-surface))` | (same as light) |
| `--success` | `var(--color-emerald-500)` | (same as light) |
| `--success-foreground` | `var(--color-emerald-700)` | `var(--color-emerald-400)` |
| `--warning` | `var(--color-amber-500)` | (same as light) |
| `--warning-foreground` | `var(--color-amber-700)` | `var(--color-amber-400)` |
| `--warning-surface` | `color-mix(in srgb, var(--warning) 8%, transparent)` | `color-mix(in srgb, var(--warning) 16%, transparent)` |
| `--update` | `var(--primary)` | (same as light) |
| `--update-foreground` | `var(--primary)` | `var(--color-blue-400)` |
| `--sidebar` | `var(--color-zinc-50)` | `var(--card)` |
| `--sidebar-foreground` | `var(--foreground)` | (same as light) |
| `--sidebar-muted-foreground` | `var(--muted-foreground)` | (same as light) |
| `--sidebar-control-surface` | `var(--color-zinc-100)` | `var(--muted)` |
| `--sidebar-row-hover` | `var(--color-zinc-25)` | `var(--accent)` |
| `--sidebar-row-active` | `var(--color-white)` | `var(--accent)` |
| `--sidebar-row-selected` | `var(--color-white)` | `var(--muted)` |
| `--sidebar-border` | `var(--border)` | (same as light) |
| `--sidebar-stage-fade` | `var(--sidebar)` | `var(--card)` |
| `--code-background` | `color-mix(in srgb, var(--card) 90%, var(--background))` | (same as light) |
| `--code-foreground` | `var(--foreground)` | (same as light) |
| `--terminal-background` | `var(--background)` | (same as light) |
| `--terminal-foreground` | `var(--foreground)` | (same as light) |
| `--terminal-cursor` | `rgb(38 56 78)` | `rgb(180 203 255)` |
| `--terminal-selection-background` | `rgb(37 63 99 / 20%)` | `rgb(180 203 255 / 25%)` |
| `--diff-modified-icon` | `color-mix(in srgb, var(--info-foreground) 50%, var(--muted-foreground))` | `color-mix(in srgb, var(--info-foreground) 65%, transparent)` |
| `--diff-added-icon` | (not set) | `var(--success-foreground)` |
| `--surface-grain` | `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.035'/%3E%3C/svg%3E")` | (same as light) |
| `--surface-grain-size` | `256px 256px` | (same as light) |
| `--diffs-font-family` | `var(--font-mono)` | (same as light) |
| `--diffs-header-font-family` | `var(--font-sans)` | (same as light) |
| `--diff-addition` | `var(--success)` | (same as light) |
| `--diff-deletion` | `var(--destructive)` | (same as light) |
| `--diff-addition-foreground` | `light-dark(var(--color-emerald-700), var(--color-emerald-400))` | (same as light) |
| `--diff-deletion-foreground` | `light-dark(var(--color-red-700), var(--color-red-400))` | (same as light) |

#### Scope: `:root > @variant sm`

| Variable | Light | Dark |
| --- | --- | --- |
| `--workspace-gutter` | `1.25rem` | (same as light) |

#### Scope: `.wco`

| Variable | Light | Dark |
| --- | --- | --- |
| `--native-titlebar-height` | `env(titlebar-area-height, 0px)` | (same as light) |
| `--workspace-topbar-height` | `max(40px, env(titlebar-area-height, 52px))` | (same as light) |
| `--workspace-controls-top` | `env(titlebar-area-y, 0px)` | (same as light) |
| `--workspace-controls-left` | `calc(env(titlebar-area-x, 0px) + 0.75rem)` | (same as light) |
| `--workspace-controls-right` | `calc( 100vw - env(titlebar-area-width, 100vw) - env(titlebar-area-x, 0px) + 0.75rem )` | (same as light) |
| `--workspace-native-controls-inset` | `calc( 100vw - env(titlebar-area-width, 100vw) - env(titlebar-area-x, 0px) + 0.75rem )` | (same as light) |

#### Scope: `@theme`

| Variable | Light | Dark |
| --- | --- | --- |
| `--font-sans` | `-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui, sans-serif` | n/a |
| `--font-mono` | `ui-monospace, "SF Mono", "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace` | n/a |

#### Scope: `@theme inline`

| Variable | Light | Dark |
| --- | --- | --- |
| `--text-2xs` | `0.6875rem` | n/a |
| `--text-2xs--line-height` | `calc(1 / 0.6875)` | n/a |
| `--text-3xs` | `0.625rem` | n/a |
| `--text-3xs--line-height` | `calc(0.875 / 0.625)` | n/a |
| `--text-4xs` | `0.5rem` | n/a |
| `--text-4xs--line-height` | `1` | n/a |
| `--text-5xs` | `0.4375rem` | n/a |
| `--text-5xs--line-height` | `1` | n/a |
| `--inset-shadow-control-highlight` | `0 1px rgb(255 255 255 / 16%)` | n/a |
| `--inset-shadow-control-pressed` | `0 1px rgb(0 0 0 / 8%)` | n/a |
| `--ease-drawer` | `cubic-bezier(0.32, 0.72, 0, 1)` | n/a |
| `--shadow-composer` | `0 1px 2px rgb(0 0 0 / 5%)` | n/a |
| `--shadow-composer-dark` | `0 14px 32px -18px rgb(0 0 0 / 75%)` | n/a |
| `--spacing-composer-seam` | `calc(var(--spacing) * 4 - 1px)` | n/a |
| `--background-image-composer-seam-below` | `linear-gradient( to bottom, transparent 0 1rem, rgb(0 0 0 / 18%) 1rem, transparent calc(1rem + 10px) ), linear-gradient(rgb(255 255 255 / 1%), rgb(255 255 255 / 1%))` | n/a |
| `--background-image-composer-seam-above` | `linear-gradient(var(--chat-composer-attached-tint), var(--chat-composer-attached-tint)), linear-gradient( to top, transparent 0 var(--chat-composer-attachment-overlap), rgb(0 0 0 / 18%) var(--chat-composer-attachment-overlap), transparent calc(var(--chat-composer-attachment-overlap) + 10px) )` | n/a |
| `--color-zinc-25` | `oklch(99.2% 0 0)` | n/a |
| `--animate-skeleton` | `skeleton 2.4s infinite` | n/a |
| `--animate-status-pulse` | `status-pulse 2s infinite` | n/a |
| `--animate-status-ping` | `status-ping 2s infinite` | n/a |
| `--animate-stash-pulse-row` | `stash-pulse-row 1400ms` | n/a |
| `--animate-stash-pulse-row-alt` | `stash-pulse-row-alt 1400ms` | n/a |
| `--animate-stash-pulse-count` | `stash-pulse-count 1400ms step-start` | n/a |
| `--color-warning-foreground` | `var(--warning-foreground)` | n/a |
| `--color-warning` | `var(--warning)` | n/a |
| `--color-warning-surface` | `var(--warning-surface)` | n/a |
| `--color-error-foreground` | `var(--error-foreground)` | n/a |
| `--color-tool-error-icon` | `var(--tool-error-icon)` | n/a |
| `--color-error` | `var(--error)` | n/a |
| `--color-error-surface` | `var(--error-surface)` | n/a |
| `--color-update-foreground` | `var(--update-foreground)` | n/a |
| `--color-update` | `var(--update)` | n/a |
| `--color-success-foreground` | `var(--success-foreground)` | n/a |
| `--color-success` | `var(--success)` | n/a |
| `--color-diff-addition` | `var(--diff-addition)` | n/a |
| `--color-diff-deletion` | `var(--diff-deletion)` | n/a |
| `--color-diff-addition-foreground` | `var(--diff-addition-foreground)` | n/a |
| `--color-diff-deletion-foreground` | `var(--diff-deletion-foreground)` | n/a |
| `--color-info-foreground` | `var(--info-foreground)` | n/a |
| `--color-info` | `var(--info)` | n/a |
| `--color-guest` | `var(--guest)` | n/a |
| `--color-guest-foreground` | `var(--guest-foreground)` | n/a |
| `--color-guest-surface` | `var(--guest-surface)` | n/a |
| `--color-destructive-foreground` | `var(--destructive-foreground)` | n/a |
| `--color-ring` | `var(--ring)` | n/a |
| `--color-input` | `var(--contrast-input)` | n/a |
| `--color-border` | `var(--contrast-border)` | n/a |
| `--color-destructive` | `var(--destructive)` | n/a |
| `--color-accent-foreground` | `var(--contrast-accent-foreground)` | n/a |
| `--color-accent` | `var(--accent)` | n/a |
| `--color-muted-foreground` | `var(--contrast-muted-foreground)` | n/a |
| `--color-muted` | `var(--muted)` | n/a |
| `--color-placeholder` | `var(--contrast-placeholder)` | n/a |
| `--color-secondary-label` | `var(--contrast-secondary-label)` | n/a |
| `--color-icon-muted` | `var(--contrast-icon-muted)` | n/a |
| `--color-secondary-foreground` | `var(--contrast-secondary-foreground)` | n/a |
| `--color-secondary` | `var(--secondary)` | n/a |
| `--color-primary-foreground` | `var(--primary-foreground)` | n/a |
| `--color-primary` | `var(--primary)` | n/a |
| `--color-popover-foreground` | `var(--contrast-popover-foreground)` | n/a |
| `--color-popover` | `var(--popover)` | n/a |
| `--color-card-foreground` | `var(--contrast-card-foreground)` | n/a |
| `--color-card` | `var(--card)` | n/a |
| `--color-code` | `var(--code-background)` | n/a |
| `--color-foreground` | `var(--contrast-foreground)` | n/a |
| `--color-background` | `var(--background)` | n/a |
| `--color-message` | `var(--message-surface)` | n/a |
| `--color-message-foreground` | `var(--contrast-message-foreground)` | n/a |
| `--color-message-action` | `var(--message-action)` | n/a |
| `--color-message-action-foreground` | `var(--message-action-foreground)` | n/a |
| `--color-message-action-hover` | `var(--message-action-hover)` | n/a |
| `--color-sidebar` | `var(--sidebar)` | n/a |
| `--color-sidebar-foreground` | `var(--contrast-sidebar-foreground)` | n/a |
| `--color-sidebar-muted-foreground` | `var(--contrast-sidebar-muted-foreground)` | n/a |
| `--color-sidebar-control-surface` | `var(--sidebar-control-surface)` | n/a |
| `--color-sidebar-row-hover` | `var(--sidebar-row-hover)` | n/a |
| `--color-sidebar-row-active` | `var(--sidebar-row-active)` | n/a |
| `--color-sidebar-row-selected` | `var(--sidebar-row-selected)` | n/a |
| `--color-sidebar-border` | `var(--contrast-sidebar-border)` | n/a |
| `--radius-sm` | `calc(var(--radius) - 4px)` | n/a |
| `--radius-md` | `calc(var(--radius) - 2px)` | n/a |
| `--radius-lg` | `var(--radius)` | n/a |
| `--radius-xl` | `calc(var(--radius) + 4px)` | n/a |
| `--radius-2xl` | `calc(var(--radius) + 8px)` | n/a |
| `--radius-3xl` | `calc(var(--radius) + 12px)` | n/a |

#### Scope: `@utility alert-glass`

| Variable | Light | Dark |
| --- | --- | --- |
| `--alert-glass-tint` | `transparent` | (same as light) |

#### Scope: `@utility alert-glass > &[data-variant="error"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--alert-glass-tint` | `var(--destructive)` | (same as light) |

#### Scope: `@utility alert-glass > &[data-variant="info"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--alert-glass-tint` | `var(--info)` | (same as light) |

#### Scope: `@utility alert-glass > &[data-variant="success"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--alert-glass-tint` | `var(--success)` | (same as light) |

#### Scope: `@utility alert-glass > &[data-variant="warning"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--alert-glass-tint` | `var(--warning)` | (same as light) |

#### Scope: `@utility sidebar-stage-backdrop`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-fade` | `var(--sidebar-stage-fade, var(--app-chrome-background))` | (same as light) |

#### Scope: `@utility live-activity-focus`

| Variable | Light | Dark |
| --- | --- | --- |
| `--live-activity-focus-width` | `4.5rem` | (same as light) |

#### Scope: `@layer components > html[data-theme-id="t3-chat"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-art-top` | `oklch(0.760675 0.141361 348.019)` | `oklch(0.540689 0.143665 347.587)` |
| `--stage-art-mid` | `oklch(0.588093 0.188832 353.138)` | `oklch(0.396586 0.126592 347.6)` |
| `--stage-art-bottom` | `oklch(0.383959 0.135096 348.656)` | `oklch(0.249959 0.079694 340.523)` |
| `--stage-art-highlight` | `oklch(0.949689 0.034241 339.171)` | `oklch(0.921297 0.051708 343.229)` |
| `--stage-art-secondary` | `oklch(0.763402 0.163836 352.525)` | `oklch(0.667398 0.165674 352.549)` |
| `--stage-art-tertiary` | `oklch(0.70819 0.180285 311.949)` | `oklch(0.609315 0.163722 306.315)` |
| `--stage-art-line` | `oklch(0.952158 0.034194 336.179)` | `oklch(0.945349 0.036045 341.433)` |

#### Scope: `@layer components > html[data-theme-id="grove"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-art-top` | `oklch(0.751465 0.112731 157.313)` | `oklch(0.58719 0.09869 157.426)` |
| `--stage-art-mid` | `oklch(0.567105 0.11099 158.859)` | `oklch(0.454979 0.079031 159.756)` |
| `--stage-art-bottom` | `oklch(0.367918 0.067635 160.558)` | `oklch(0.297856 0.050355 161.167)` |
| `--stage-art-highlight` | `oklch(0.976387 0.034353 161.456)` | `oklch(0.952407 0.053872 158.44)` |
| `--stage-art-secondary` | `oklch(0.80968 0.117071 158.817)` | `oklch(0.732591 0.120606 155.853)` |
| `--stage-art-tertiary` | `oklch(0.784102 0.108047 88.516)` | `oklch(0.716282 0.116547 80.563)` |
| `--stage-art-line` | `oklch(0.981098 0.027812 158.718)` | `oklch(0.961577 0.035285 157.03)` |
| `--stage-night-top` | `oklch(0.45805 0.079616 160.092)` | `oklch(0.398632 0.065534 158.601)` |
| `--stage-night-mid` | `oklch(0.368483 0.065631 162.719)` | `oklch(0.290561 0.049694 160.456)` |
| `--stage-night-bottom` | `oklch(0.264797 0.044397 168.088)` | `oklch(0.210147 0.03173 169.818)` |
| `--stage-night-highlight` | `oklch(0.912563 0.055173 158.974)` | `oklch(0.866303 0.057526 156.796)` |
| `--stage-night-secondary` | `oklch(0.665652 0.109731 156.599)` | `oklch(0.586553 0.093722 157.365)` |
| `--stage-night-tertiary` | `oklch(0.698651 0.103024 89.828)` | `oklch(0.6364 0.101769 82.985)` |
| `--stage-night-line` | `oklch(0.945336 0.041923 157.222)` | `oklch(0.913292 0.035718 156.976)` |

#### Scope: `@layer components > html[data-theme-id="ocean"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-art-top` | `oklch(0.792993 0.088072 220.421)` | `oklch(0.59663 0.089167 233.427)` |
| `--stage-art-mid` | `oklch(0.590296 0.116841 243.184)` | `oklch(0.461094 0.084904 243.478)` |
| `--stage-art-bottom` | `oklch(0.409123 0.093718 247.98)` | `oklch(0.294818 0.05947 250.526)` |
| `--stage-art-highlight` | `oklch(0.971217 0.023008 213.615)` | `oklch(0.952907 0.032224 221.27)` |
| `--stage-art-secondary` | `oklch(0.788391 0.090856 215.684)` | `oklch(0.732079 0.09296 224.414)` |
| `--stage-art-tertiary` | `oklch(0.76441 0.099607 187.893)` | `oklch(0.720885 0.095495 190.903)` |
| `--stage-art-line` | `oklch(0.976025 0.019647 212.543)` | `oklch(0.961039 0.027355 219.756)` |

#### Scope: `@layer components > html[data-theme-id="ember"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-art-top` | `oklch(0.782439 0.118806 52.569)` | `oklch(0.597533 0.120694 43.455)` |
| `--stage-art-mid` | `oklch(0.62863 0.15922 39.401)` | `oklch(0.437763 0.101287 34.86)` |
| `--stage-art-bottom` | `oklch(0.404251 0.117664 30.424)` | `oklch(0.264269 0.055858 26.548)` |
| `--stage-art-highlight` | `oklch(0.962469 0.02774 70.95)` | `oklch(0.929214 0.042638 55.801)` |
| `--stage-art-secondary` | `oklch(0.815735 0.11904 53.659)` | `oklch(0.705592 0.137369 43.176)` |
| `--stage-art-tertiary` | `oklch(0.69361 0.159346 24.787)` | `oklch(0.629583 0.158322 24.088)` |
| `--stage-art-line` | `oklch(0.970313 0.02052 67.583)` | `oklch(0.945058 0.033906 58.824)` |
| `--stage-night-top` | `oklch(0.470236 0.102322 39.355)` | `oklch(0.392352 0.081287 36.444)` |
| `--stage-night-mid` | `oklch(0.345367 0.080697 33.217)` | `oklch(0.271305 0.056352 31.135)` |
| `--stage-night-bottom` | `oklch(0.227386 0.056077 27.437)` | `oklch(0.182126 0.028154 27.774)` |
| `--stage-night-highlight` | `oklch(0.903891 0.059281 56.181)` | `oklch(0.851007 0.061294 53.805)` |
| `--stage-night-secondary` | `oklch(0.641705 0.126508 44.376)` | `oklch(0.560789 0.10645 42.953)` |
| `--stage-night-tertiary` | `oklch(0.538694 0.129931 25.865)` | `oklch(0.476228 0.106656 24.165)` |
| `--stage-night-line` | `oklch(0.926348 0.046029 58.73)` | `oklch(0.884931 0.046607 56.556)` |

#### Scope: `@layer components > html[data-theme-id="iris"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-art-top` | `oklch(0.738305 0.113454 298.926)` | `oklch(0.57297 0.145973 295.185)` |
| `--stage-art-mid` | `oklch(0.551826 0.159189 294.531)` | `oklch(0.419499 0.13752 292.131)` |
| `--stage-art-bottom` | `oklch(0.37147 0.133317 289.999)` | `oklch(0.274235 0.095798 286.608)` |
| `--stage-art-highlight` | `oklch(0.949472 0.029204 303.081)` | `oklch(0.916698 0.047206 300.224)` |
| `--stage-art-secondary` | `oklch(0.745085 0.125892 298.647)` | `oklch(0.670994 0.13095 296.689)` |
| `--stage-art-tertiary` | `oklch(0.73066 0.167815 340.964)` | `oklch(0.679357 0.165376 340.439)` |
| `--stage-art-line` | `oklch(0.960278 0.024064 306.969)` | `oklch(0.940582 0.032921 299.076)` |

#### Scope: `@layer components > :is(html[data-theme-id="t3-chat"], html[data-theme-id="ocean"], html[data-theme-id="iris"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-night-top` | `color-mix(in oklch, var(--stage-art-top) 38%, var(--stage-night-base-top))` | (same as light) |
| `--stage-night-mid` | `color-mix(in oklch, var(--stage-art-mid) 38%, var(--stage-night-base-mid))` | (same as light) |
| `--stage-night-bottom` | `color-mix( in oklch, var(--stage-art-bottom) 38%, var(--stage-night-base-bottom) )` | (same as light) |
| `--stage-night-highlight` | `var(--stage-art-highlight)` | (same as light) |
| `--stage-night-secondary` | `color-mix( in oklch, var(--stage-art-secondary) 55%, var(--stage-night-mid) )` | (same as light) |
| `--stage-night-tertiary` | `color-mix( in oklch, var(--stage-art-tertiary) 60%, var(--stage-night-top) )` | (same as light) |
| `--stage-night-line` | `color-mix(in oklch, var(--stage-art-line) 82%, oklch(1 0 0))` | (same as light) |

#### Scope: `@layer components > :is(html[data-theme-id="t3-chat"], html[data-theme-id="grove"], html[data-theme-id="ocean"], html[data-theme-id="ember"], html[data-theme-id="iris"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--stage-art-celeste-highlight` | `var(--stage-art-highlight)` | (same as light) |
| `--stage-art-celeste-secondary` | `var(--stage-art-secondary)` | (same as light) |
| `--stage-art-violet-highlight` | `var(--stage-art-highlight)` | (same as light) |
| `--stage-art-grid-line` | `var(--stage-art-line)` | (same as light) |
| `--stage-night-glow-highlight` | `var(--stage-night-highlight)` | (same as light) |
| `--stage-night-glow-secondary` | `var(--stage-night-secondary)` | (same as light) |
| `--stage-night-sparkle` | `var(--stage-night-line)` | (same as light) |

#### Scope: `@layer components > .settings-slider`

| Variable | Light | Dark |
| --- | --- | --- |
| `--settings-slider-progress` | `0%` | (same as light) |
| `--settings-slider-fill-offset` | `0.5rem` | (same as light) |
| `--settings-slider-fill-position` | `calc( var(--settings-slider-progress) + var(--settings-slider-fill-offset) )` | (same as light) |

#### Scope: `[data-app-sidebar]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--background` | `var(--color-zinc-25)` | `#000` |
| `--foreground` | `var(--color-zinc-900)` | `#f1f3f7` |
| `--card` | `var(--color-white)` | `#000` |
| `--card-foreground` | `var(--color-zinc-900)` | `var(--foreground)` |
| `--accent` | `var(--color-zinc-100)` | `#191a1d` |
| `--accent-foreground` | `var(--color-zinc-900)` | `#f7f9ff` |
| `--muted` | `var(--color-zinc-50)` | `#0a0a0a` |
| `--muted-foreground` | `var(--color-zinc-500)` | `#a3a3a3` |
| `--border` | `var(--color-zinc-200)` | `rgb(255 255 255 / 8%)` |
| `--input` | `var(--color-zinc-300)` | `rgb(255 255 255 / 18%)` |
| `--sidebar` | `var(--color-zinc-50)` | `var(--card)` |
| `--sidebar-foreground` | `var(--color-zinc-900)` | `var(--foreground)` |
| `--sidebar-muted-foreground` | `var(--color-zinc-500)` | `var(--muted-foreground)` |
| `--sidebar-control-surface` | `var(--color-zinc-100)` | `var(--muted)` |
| `--sidebar-row-hover` | `var(--color-zinc-25)` | `color-mix(in srgb, var(--contrast-foreground) 8%, transparent)` |
| `--sidebar-row-active` | `var(--color-white)` | `color-mix(in srgb, var(--contrast-foreground) 11%, transparent)` |
| `--sidebar-row-selected` | `var(--color-white)` | `color-mix(in srgb, var(--contrast-foreground) 7%, transparent)` |
| `--sidebar-border` | `var(--color-zinc-200)` | `var(--border)` |
| `--sidebar-stage-fade` | `var(--sidebar)` | `var(--card)` |
| `--secondary-label` | (not set) | `#8f8f8f` |
| `--contrast-toolbar-foreground` | `color-mix( in oklab, color-mix( in oklab, var(--toolbar-foreground) var(--appearance-contrast-base), var(--toolbar-background) ), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-toolbar-border` | `color-mix( in srgb, color-mix(in srgb, var(--toolbar-border) var(--appearance-contrast-base), transparent), var(--toolbar-foreground) var(--appearance-contrast-border-boost) )` | (same as light) |
| `--contrast-toolbar-control-foreground` | `color-mix( in oklab, color-mix( in oklab, var(--toolbar-control-foreground) var(--appearance-contrast-base), var(--toolbar-control) ), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-input` | `color-mix( in srgb, color-mix(in srgb, var(--input) var(--appearance-contrast-base), transparent), var(--foreground) var(--appearance-contrast-border-boost) )` | (same as light) |
| `--contrast-border` | `color-mix( in srgb, color-mix(in srgb, var(--border) var(--appearance-contrast-base), transparent), var(--foreground) var(--appearance-contrast-border-boost) )` | (same as light) |
| `--contrast-foreground` | `color-mix( in oklab, color-mix(in oklab, var(--foreground) var(--appearance-contrast-base), var(--background)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-muted-foreground` | `color-mix( in oklab, color-mix(in oklab, var(--muted-foreground) var(--appearance-contrast-base), var(--background)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-placeholder` | `color-mix( in oklab, color-mix(in oklab, var(--placeholder) var(--appearance-contrast-base), var(--background)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-secondary-label` | `color-mix( in oklab, color-mix(in oklab, var(--secondary-label) var(--appearance-contrast-base), var(--background)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-icon-muted` | `color-mix( in oklab, color-mix(in oklab, var(--icon-muted) var(--appearance-contrast-base), var(--background)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-card-foreground` | `color-mix( in oklab, color-mix(in oklab, var(--card-foreground) var(--appearance-contrast-base), var(--card)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-popover-foreground` | `color-mix( in oklab, color-mix(in oklab, var(--popover-foreground) var(--appearance-contrast-base), var(--popover)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-accent-foreground` | `color-mix( in oklab, color-mix(in oklab, var(--accent-foreground) var(--appearance-contrast-base), var(--accent)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-secondary-foreground` | `color-mix( in oklab, color-mix( in oklab, var(--secondary-foreground) var(--appearance-contrast-base), var(--secondary) ), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-message-foreground` | `color-mix( in oklab, color-mix( in oklab, var(--message-foreground) var(--appearance-contrast-base), var(--message-surface) ), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-sidebar-foreground` | `color-mix( in oklab, color-mix(in oklab, var(--sidebar-foreground) var(--appearance-contrast-base), var(--sidebar)), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-sidebar-muted-foreground` | `color-mix( in oklab, color-mix( in oklab, var(--sidebar-muted-foreground) var(--appearance-contrast-base), var(--sidebar) ), var(--appearance-contrast-target) var(--appearance-contrast-boost) )` | (same as light) |
| `--contrast-sidebar-border` | `color-mix( in srgb, color-mix(in srgb, var(--sidebar-border) var(--appearance-contrast-base), transparent), var(--sidebar-foreground) var(--appearance-contrast-border-boost) )` | (same as light) |

#### Scope: `html[data-theme-id]:not([data-theme-id=""])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--background` | `var(--app-theme-canvas)` | (same as light) |
| `--app-chrome-background` | `var(--app-theme-chrome)` | (same as light) |
| `--toolbar-background` | `var(--app-theme-toolbar)` | (same as light) |
| `--toolbar-foreground` | `var(--app-theme-toolbar-foreground)` | (same as light) |
| `--toolbar-border` | `var(--app-theme-toolbar-border)` | (same as light) |
| `--toolbar-control` | `var(--app-theme-toolbar-control)` | (same as light) |
| `--toolbar-control-foreground` | `var(--app-theme-toolbar-control-foreground)` | (same as light) |
| `--toolbar-control-hover` | `var(--app-theme-toolbar-control-hover)` | (same as light) |
| `--surface-raised` | `var(--app-theme-surface-raised)` | (same as light) |
| `--foreground` | `var(--app-theme-text)` | (same as light) |
| `--card` | `var(--app-theme-surface)` | (same as light) |
| `--card-foreground` | `var(--app-theme-text)` | (same as light) |
| `--popover` | `var(--app-theme-surface-overlay)` | (same as light) |
| `--popover-foreground` | `var(--app-theme-text)` | (same as light) |
| `--primary` | `var(--app-theme-message-action)` | (same as light) |
| `--primary-foreground` | `var(--app-theme-message-action-foreground)` | (same as light) |
| `--secondary` | `var(--app-theme-secondary)` | (same as light) |
| `--secondary-foreground` | `var(--app-theme-secondary-foreground)` | (same as light) |
| `--muted` | `var(--app-theme-muted)` | (same as light) |
| `--muted-foreground` | `var(--app-theme-muted-foreground)` | (same as light) |
| `--placeholder` | `var(--app-theme-placeholder)` | (same as light) |
| `--secondary-label` | `var(--app-theme-secondary-label)` | (same as light) |
| `--icon-muted` | `var(--app-theme-icon-muted)` | (same as light) |
| `--accent` | `var(--app-theme-accent-surface)` | (same as light) |
| `--accent-foreground` | `var(--app-theme-accent-surface-foreground)` | (same as light) |
| `--message-surface` | `var(--app-theme-message-surface)` | (same as light) |
| `--message-foreground` | `var(--app-theme-message-foreground)` | (same as light) |
| `--message-action` | `var(--app-theme-message-action)` | (same as light) |
| `--message-action-foreground` | `var(--app-theme-message-action-foreground)` | (same as light) |
| `--message-action-hover` | `var(--app-theme-message-action-hover)` | (same as light) |
| `--error` | `var(--app-theme-error)` | (same as light) |
| `--error-foreground` | `var(--app-theme-error-foreground)` | (same as light) |
| `--tool-error-icon` | `var(--error-foreground)` | (same as light) |
| `--error-surface` | `var(--app-theme-error-surface)` | (same as light) |
| `--destructive` | `var(--error)` | (same as light) |
| `--destructive-foreground` | `var(--error-foreground)` | (same as light) |
| `--warning` | `var(--app-theme-warning)` | (same as light) |
| `--warning-foreground` | `var(--app-theme-warning-foreground)` | (same as light) |
| `--warning-surface` | `var(--app-theme-warning-surface)` | (same as light) |
| `--update` | `var(--app-theme-update)` | (same as light) |
| `--update-foreground` | `var(--app-theme-update-foreground)` | (same as light) |
| `--border` | `var(--app-theme-border)` | (same as light) |
| `--input` | `var(--app-theme-input)` | (same as light) |
| `--ring` | `var(--app-theme-focus)` | (same as light) |
| `--sidebar` | `var(--app-theme-sidebar)` | (same as light) |
| `--sidebar-foreground` | `var(--app-theme-sidebar-foreground)` | (same as light) |
| `--sidebar-muted-foreground` | `var(--app-theme-sidebar-muted-foreground)` | (same as light) |
| `--sidebar-control-surface` | `var(--app-theme-sidebar-control-surface)` | (same as light) |
| `--sidebar-row-hover` | `var(--app-theme-sidebar-row-hover)` | (same as light) |
| `--sidebar-row-active` | `var(--app-theme-sidebar-row-active)` | (same as light) |
| `--sidebar-row-selected` | `var(--app-theme-sidebar-row-selected)` | (same as light) |
| `--sidebar-border` | `var(--app-theme-sidebar-border)` | (same as light) |
| `--sidebar-stage-fade` | `var(--app-theme-sidebar)` | (same as light) |
| `--code-background` | `var(--app-theme-code-background)` | (same as light) |
| `--code-foreground` | `var(--app-theme-code-foreground)` | (same as light) |
| `--terminal-background` | `var(--app-theme-terminal-background)` | (same as light) |
| `--terminal-foreground` | `var(--app-theme-terminal-foreground)` | (same as light) |
| `--terminal-cursor` | `var(--app-theme-terminal-cursor)` | (same as light) |
| `--terminal-selection-background` | `var(--app-theme-terminal-selection-background)` | (same as light) |

#### Scope: `html[data-theme-id] [data-chat-header] [data-toolbar-control]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--control-icon-color` | `var(--contrast-toolbar-control-foreground)` | (same as light) |

#### Scope: `html[data-theme-id] [data-workspace-titlebar-controls] [data-slot="tooltip-trigger"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--control-icon-color` | `var(--contrast-toolbar-foreground)` | (same as light) |

#### Scope: `html[data-theme-id] [data-workspace-titlebar-controls] [data-slot="tooltip-trigger"]:disabled`

| Variable | Light | Dark |
| --- | --- | --- |
| `--control-icon-color` | `color-mix( in oklab, var(--contrast-toolbar-foreground) 55%, var(--toolbar-background) )` | (same as light) |

#### Scope: `html[data-theme-id] [data-app-sidebar]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--background` | `var(--app-theme-canvas)` | (same as light) |
| `--foreground` | `var(--app-theme-text)` | (same as light) |
| `--card` | `var(--app-theme-surface)` | (same as light) |
| `--card-foreground` | `var(--app-theme-text)` | (same as light) |
| `--accent` | `var(--app-theme-accent-surface)` | (same as light) |
| `--accent-foreground` | `var(--app-theme-accent-surface-foreground)` | (same as light) |
| `--muted` | `var(--app-theme-muted)` | (same as light) |
| `--muted-foreground` | `var(--app-theme-muted-foreground)` | (same as light) |
| `--secondary-label` | `var(--app-theme-secondary-label)` | (same as light) |
| `--border` | `var(--app-theme-border)` | (same as light) |
| `--input` | `var(--app-theme-input)` | (same as light) |
| `--sidebar` | `var(--app-theme-sidebar)` | (same as light) |
| `--sidebar-foreground` | `var(--app-theme-sidebar-foreground)` | (same as light) |
| `--sidebar-muted-foreground` | `var(--app-theme-sidebar-muted-foreground)` | (same as light) |
| `--sidebar-control-surface` | `var(--app-theme-sidebar-control-surface)` | (same as light) |
| `--sidebar-row-hover` | `var(--app-theme-sidebar-row-hover)` | (same as light) |
| `--sidebar-row-active` | `var(--app-theme-sidebar-row-active)` | (same as light) |
| `--sidebar-row-selected` | `var(--app-theme-sidebar-row-selected)` | (same as light) |
| `--sidebar-border` | `var(--app-theme-sidebar-border)` | (same as light) |
| `--sidebar-stage-fade` | `var(--app-theme-sidebar)` | (same as light) |

#### Scope: `.electron-windows`

| Variable | Light | Dark |
| --- | --- | --- |
| `--desktop-window-right-resize-inset` | `6px` | (same as light) |

#### Scope: `html[data-theme-id="t3-chat"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--surface-grain` | `url("data:image/svg+xml,%3Csvg viewBox='0 0 128 128' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.02745'/%3E%3C/svg%3E")` | (same as light) |
| `--surface-grain-size` | `128px 128px` | (same as light) |

#### Scope: `.pele`

| Variable | Light | Dark |
| --- | --- | --- |
| `--pele-bg` | `var(--background)` | (same as light) |
| `--pele-fg` | `var(--foreground)` | (same as light) |
| `--pele-muted` | `var(--muted-foreground)` | (same as light) |
| `--pele-line` | `var(--muted-foreground)` | (same as light) |
| `--pele-surface` | `var(--secondary)` | (same as light) |
| `--pele-surface-alt` | `var(--accent)` | (same as light) |
| `--pele-border` | `color-mix(in srgb, var(--foreground) 28%, transparent)` | (same as light) |
| `--pele-accent` | `var(--primary)` | (same as light) |
| `--pele-critical` | `var(--destructive)` | (same as light) |

#### Scope: `:is(.chat-markdown, .composer-tiptap) ul`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `1.25rem` | (same as light) |

#### Scope: `:is(.chat-markdown, .composer-tiptap) ol`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `1.25rem` | (same as light) |

#### Scope: `.composer-tiptap ol`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 3ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="3"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 4ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="4"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 5ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="5"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 6ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="6"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 7ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="7"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 8ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="8"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 9ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="9"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 10ch)` | (same as light) |

#### Scope: `.composer-tiptap ol:has(> li[data-marker-width="10"])`

| Variable | Light | Dark |
| --- | --- | --- |
| `--list-gutter` | `max(1.25rem, 11ch)` | (same as light) |

#### Scope: `:root[data-chat-width="wide"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--chat-content-max-width` | `72rem` | (same as light) |

#### Scope: `:root[data-chat-width="full"]`

| Variable | Light | Dark |
| --- | --- | --- |
| `--chat-content-max-width` | `100%` | (same as light) |

#### Scope: `.ultrathink-frame`

| Variable | Light | Dark |
| --- | --- | --- |
| `--ultrathink-spectrum` | `linear-gradient( 120deg, #ff6b6b 0%, #f59e0b 18%, #22c55e 36%, #14b8a6 54%, #3b82f6 72%, #ec4899 90%, #ff6b6b 100% )` | (same as light) |
