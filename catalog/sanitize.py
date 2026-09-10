"""Strict allow-list sanitizer for vendor-authored rich text.

Mirror of ``frontend/src/lib/sanitizeHtml.ts``. Product descriptions are edited
with a Tiptap rich-text editor that emits HTML; this keeps the small set of
formatting tags and drops everything else (all attributes, every non-listed
tag). With no attributes and no script/style/iframe surviving there is no
injection vector. Applied on write (serializer) and to AI-generated output.
"""

import re

_ALLOWED = {
    "p", "br", "strong", "b", "em", "i", "u", "s",
    "ul", "ol", "li", "h1", "h2", "h3", "h4",
    "blockquote", "code", "pre",
}

_DANGEROUS_BLOCK = re.compile(
    r"<(script|style|iframe|object|embed|noscript|svg|math|template)\b[\s\S]*?</\1>",
    re.IGNORECASE,
)
_COMMENT = re.compile(r"<!--[\s\S]*?-->")
_TAG = re.compile(r"<(/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(/?)>")


def _replace_tag(match: "re.Match[str]") -> str:
    close, name, self_close = match.group(1), match.group(2).lower(), match.group(3)
    if name not in _ALLOWED:
        return ""
    if close:
        return f"</{name}>"
    if name == "br":
        return "<br>"
    return f"<{name}></{name}>" if self_close else f"<{name}>"


def sanitize_rich_text(value):
    """Return ``value`` with only allow-listed formatting tags, no attributes."""
    if not value:
        return ""
    html = _DANGEROUS_BLOCK.sub("", str(value))
    html = _COMMENT.sub("", html)
    return _TAG.sub(_replace_tag, html).strip()


def strip_code_fences(text):
    """Drop a leading ```html / ``` fence and trailing ``` if the model wrapped
    its answer in a Markdown code block."""
    if not text:
        return ""
    t = text.strip()
    if t.startswith("```"):
        t = re.sub(r"^```[a-zA-Z]*\s*\n?", "", t)
        t = re.sub(r"\n?```\s*$", "", t)
    return t.strip()
