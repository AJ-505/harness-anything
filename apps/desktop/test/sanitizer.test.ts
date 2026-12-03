import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";
import { marked } from "marked";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const window = new JSDOM("<!doctype html><html><body></body></html>").window;
const purify = createDOMPurify(window as unknown as Parameters<typeof createDOMPurify>[0]);

const SAFE_TAGS = [
  "p", "br", "strong", "em", "del", "code", "pre", "blockquote",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6",
  "a", "table", "thead", "tbody", "tr", "th", "td", "hr", "span", "img",
];
const SAFE_ATTR = ["href", "title", "alt", "src", "class", "id", "align", "colspan", "rowspan", "start"];

export function sanitizeMarkdown(markdown: string): string {
  const rendered = marked.parse(markdown, { async: false }) as string;
  return String(
    purify.sanitize(rendered, {
      ALLOWED_TAGS: SAFE_TAGS,
      ALLOWED_ATTR: SAFE_ATTR,
      ALLOW_DATA_ATTR: false,
    }),
  );
}

function documentOf(html: string): Document {
  return new JSDOM(`<!doctype html><html><body>${html}</body></html>`).window.document;
}

function assertNoDanger(html: string, label: string): void {
  const doc = documentOf(html);
  const forbiddenElements = doc.querySelectorAll("script,iframe,object,embed,form,style,link,meta,base,svg,math");
  expect(forbiddenElements.length, `${label}: forbidden element`).toBe(0);
  for (const element of Array.from(doc.querySelectorAll("*"))) {
    for (const attribute of Array.from(element.attributes)) {
      expect(attribute.name.toLowerCase().startsWith("on"), `${label}: ${attribute.name}`).toBe(false);
      const value = attribute.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
      expect(value.startsWith("javascript:"), `${label}: ${attribute.name}=${attribute.value}`).toBe(false);
      expect(value.startsWith("vbscript:"), `${label}: ${attribute.name}=${attribute.value}`).toBe(false);
    }
  }
  const lower = html.toLowerCase();
  expect(lower.includes("<script"), `${label}: raw <script`).toBe(false);
  expect(lower.includes("<iframe"), `${label}: raw <iframe`).toBe(false);
  expect(lower.includes("onerror="), `${label}: raw onerror=`).toBe(false);
  expect(lower.includes("javascript:"), `${label}: raw javascript:`).toBe(false);
}

const HOSTILE = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "[x](javascript:alert(1))",
  "![x](javascript:alert(1))",
  "<iframe src=\"javascript:alert(1)\"></iframe>",
  "<iframe srcdoc=\"<script>alert(1)</script>\"></iframe>",
  "<svg/onload=alert(1)>",
  "<svg><script>alert(1)</script></svg>",
  "<a href=\"javascript:alert(1)\">click</a>",
  "<a href=\"JaVaScRiPt:alert(1)\">click</a>",
  "<a href=\" java\tscript:alert(1)\">click</a>",
  "<div onmouseover=\"alert(1)\">hover</div>",
  "<object data=\"javascript:alert(1)\"></object>",
  "<embed src=\"javascript:alert(1)\">",
  "<form action=\"javascript:alert(1)\"><button>go</button></form>",
  "<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>",
  "<!--<script>alert(1)</script>-->",
  "<details open ontoggle=alert(1)>x</details>",
  "[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
  "<img src=\"data:image/svg+xml,<svg onload=alert(1)>\">",
  "<a href=\"vbscript:msgbox(1)\">x</a>",
  "<scr<script>ipt>alert(1)</scr</script>ipt>",
  "**bold** <img src=x onerror=alert(1)> _em_",
];

describe("markdown sanitizer (no production SafeMarkdown exists yet)", () => {
  it("strips every hostile payload in the corpus", () => {
    for (const payload of HOSTILE) {
      const clean = sanitizeMarkdown(payload);
      assertNoDanger(clean, JSON.stringify(payload));
    }
  });

  it("property: hostile markdown mixtures never emit dangerous markup", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...HOSTILE), { maxLength: 6 }), (parts) => {
        const clean = sanitizeMarkdown(parts.join("\n\n"));
        assertNoDanger(clean, parts.join(" | "));
      }),
      { numRuns: 300 },
    );
  });

  it("keeps benign markdown as markup", () => {
    const clean = sanitizeMarkdown("## Title\n\n**bold** and `code`\n\n- one\n- two\n");
    expect(clean).toContain("<h2>");
    expect(clean).toContain("<strong>bold</strong>");
    expect(clean).toContain("<li>one</li>");
  });
});
