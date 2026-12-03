// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { SafeMarkdown } from "../src/renderer/components/SafeMarkdown";

const HOSTILE = [
  "<script>window.__xss = true</script>",
  "<img src=x onerror=alert(1)>",
  '<a href="javascript:alert(1)">click</a>',
  '<iframe src="https://evil.test"></iframe>',
  '<style>body{display:none}</style>',
  "<svg onload=alert(1)>",
  "[x](javascript:alert(1))",
  "![remote](https://evil.test/pixel.png)",
  "<div style=\"background:url(https://evil.test)\">x</div>",
  "normal **markdown** with `code`",
];

describe("SafeMarkdown", () => {
  it("renders the real component without dangerous markup", () => {
    for (const payload of HOSTILE) {
      const html = renderToStaticMarkup(<SafeMarkdown text={payload} />);
      const container = document.createElement("div");
      container.innerHTML = html;
      expect(container.querySelectorAll("script, iframe, img, object, embed, form, input, style").length).toBe(0);
      expect(container.querySelectorAll("[onerror], [onclick], [style]").length).toBe(0);
      const links = [...container.querySelectorAll("a")];
      expect(links.every((link) => !(link.getAttribute("href") ?? "").toLowerCase().startsWith("javascript:"))).toBe(true);
    }
  });

  it("shows a link address as text and keeps only https hrefs", () => {
    const html = renderToStaticMarkup(
      <SafeMarkdown text={"[docs](https://example.com/docs) and [bad](javascript:alert(1))"} />,
    );
    expect(html).toContain('href="https://example.com/docs"');
    expect(html).toContain("https://example.com/docs");
    expect(html).not.toContain("javascript:");
  });

  it("property: hostile mixtures never create a dangerous DOM", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...HOSTILE), { maxLength: 6 }), (parts) => {
        const html = renderToStaticMarkup(<SafeMarkdown text={parts.join("\n\n")} />);
        const container = document.createElement("div");
        container.innerHTML = html;
        expect(container.querySelectorAll("script, iframe, img, object, embed, form, input, style").length).toBe(0);
        expect(container.querySelectorAll("[onerror], [onclick], [style]").length).toBe(0);
        const links = [...container.querySelectorAll("a")];
        expect(links.every((link) => !(link.getAttribute("href") ?? "").toLowerCase().startsWith("javascript:"))).toBe(true);
      }),
      { numRuns: 50 },
    );
  });

  it("escapes raw HTML as text", () => {
    const html = renderToStaticMarkup(<SafeMarkdown text={"<b>not bold</b>"} />);
    expect(html).not.toContain("<b>not bold</b>");
    expect(html).toContain("&lt;b&gt;");
  });
});
