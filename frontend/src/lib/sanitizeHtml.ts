/**
 * Strict allow-list sanitizer for vendor-authored rich text.
 *
 * The vendor product description is edited with Tiptap (StarterKit) which emits
 * HTML — paragraphs, bold, italic, bullet / ordered lists. Rendering that string
 * as plain text shows the raw `<p>…</p>` tags to buyers; rendering it as raw HTML
 * is an XSS hole. This sanitizer is the middle ground.
 *
 * Security model: every attribute is dropped, and every tag outside `ALLOWED`
 * is removed (its text content is kept). With no attributes and no
 * script/style/iframe/svg/a surviving, there is no injection vector left.
 *
 * It is a deterministic string transform (no DOM), so it produces the exact same
 * output on the server and in the browser — no hydration mismatch.
 */

const ALLOWED = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4',
  'blockquote', 'code', 'pre',
]);

export function sanitizeRichText(input: string | null | undefined): string {
  if (!input) return '';
  let html = String(input);

  // 1. Drop dangerous elements together with their content.
  html = html.replace(
    /<(script|style|iframe|object|embed|noscript|svg|math|template)\b[\s\S]*?<\/\1>/gi,
    '',
  );
  // 2. Drop HTML comments.
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // 3. Walk every tag: keep allow-listed ones as bare tags, strip the rest
  //    (their inner text stays).
  html = html.replace(
    /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>/g,
    (_match, close: string, name: string, selfClose: string) => {
      const tag = name.toLowerCase();
      if (!ALLOWED.has(tag)) return '';
      if (close) return `</${tag}>`;
      if (tag === 'br') return '<br>';
      return selfClose ? `<${tag}></${tag}>` : `<${tag}>`;
    },
  );

  return html.trim();
}

/** True when the rich text has no visible content (empty, whitespace, `<p></p>`). */
export function isBlankRichText(input: string | null | undefined): boolean {
  if (!input) return true;
  return (
    sanitizeRichText(input)
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .trim().length === 0
  );
}
