import { useMemo } from "react";
import type { MouseEvent } from "react";
import DOMPurify from "dompurify";
import { Marked, type Tokens } from "marked";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(value: string): string | null {
  const href = value.trim();
  return /^https?:\/\//i.test(href) ? href : null;
}

const markdown = new Marked({ gfm: true, breaks: false });

markdown.use({
  renderer: {
    html(token: Tokens.HTML | Tokens.Tag): string {
      return `<span class="md-raw">${escapeHtml(token.text)}</span>`;
    },
    link(token: Tokens.Link): string {
      const label = escapeHtml(token.text);
      const href = safeHref(token.href);
      if (!href) return label;
      const address = escapeHtml(href);
      return `<a class="md-link" href="${address}" target="_blank" rel="noreferrer">${label}</a> (<code class="md-link-address">${address}</code>)`;
    },
    image(token: Tokens.Image): string {
      const label = escapeHtml(token.text.length > 0 ? token.text : "image");
      const address = escapeHtml(token.href);
      return `<span class="md-image">Image: ${label}${address ? ` (${address})` : ""}</span>`;
    },
  },
});

const PURIFY_CONFIG = {
  FORBID_TAGS: [
    "style",
    "form",
    "input",
    "button",
    "textarea",
    "select",
    "option",
    "iframe",
    "script",
    "object",
    "embed",
    "link",
    "meta",
    "base",
    "img",
    "video",
    "audio",
    "source",
  ],
  FORBID_ATTR: ["style", "srcset", "ismap"],
  ADD_ATTR: ["target", "rel"],
  ALLOW_DATA_ATTR: false,
};

function renderMarkdown(text: string): string {
  const html = markdown.parse(text, { async: false });
  return DOMPurify.sanitize(html, PURIFY_CONFIG);
}

interface SafeMarkdownProps {
  text: string;
  className?: string;
  onLinkClick?(href: string): void;
}

export function SafeMarkdown({ text, className, onLinkClick }: SafeMarkdownProps) {
  const html = useMemo(() => renderMarkdown(text), [text]);

  function handleClick(event: MouseEvent<HTMLDivElement>): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a");
    if (!(anchor instanceof HTMLAnchorElement)) return;

    event.preventDefault();
    const href = anchor.getAttribute("href");
    if (href && onLinkClick) onLinkClick(href);
  }

  return (
    <div
      className={className ? `markdown ${className}` : "markdown"}
      onClick={handleClick}
      onAuxClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
