import sanitizeHtml from "sanitize-html";
import { decodeHTML } from "entities";
import { validateUrl } from "./values.ts";
export function sanitizeDescription(
  html: string | null | undefined,
  text?: string | null,
) {
  if (!html)
    return {
      html: text
        ? "<p>" +
          text
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll("\n", "<br>") +
          "</p>"
        : null,
      text: text ?? null,
    };
  const decoded = decodeHTML(html);
  const clean = sanitizeHtml(decoded, {
    allowedTags: [
      "p",
      "br",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "ul",
      "ol",
      "li",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "blockquote",
      "pre",
      "code",
      "a",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "caption",
      "hr",
    ],
    allowedAttributes: {
      a: ["href", "title", "rel"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https"],
    allowProtocolRelative: false,
    nonTextTags: [
      "script",
      "style",
      "textarea",
      "option",
      "iframe",
      "object",
      "svg",
      "math",
    ],
    transformTags: {
      a: (_tag, attrs) => ({
        tagName: "a",
        attribs: {
          ...(validateUrl(attrs.href)
            ? { href: validateUrl(attrs.href)! }
            : {}),
          ...(attrs.title ? { title: attrs.title } : {}),
          rel: "noopener noreferrer",
        },
      }),
    },
  });
  const plain = decodeHTML(
    sanitizeHtml(
      clean.replace(/<\/(p|h[1-6]|li|tr|blockquote)>|<br\s*\/?>/gi, "\n"),
      { allowedTags: [], allowedAttributes: {} },
    ),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
  return { html: clean || null, text: plain || null };
}
export const decodeEntities = (text: string) => decodeHTML(text);
