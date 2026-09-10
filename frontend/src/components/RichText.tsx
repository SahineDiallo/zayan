import { sanitizeRichText } from '@/src/lib/sanitizeHtml';

interface RichTextProps {
  html: string | null | undefined;
  className?: string;
}

/**
 * Renders vendor-authored rich text (Tiptap HTML) safely — sanitized to a small
 * allow-list of formatting tags. Use anywhere a `description` written in the
 * vendor dashboard is shown to buyers.
 */
const RichText = ({ html, className }: RichTextProps) => {
  const clean = sanitizeRichText(html);
  if (!clean) return null;
  return (
    <div
      className={`[&_p]:mb-2 last:[&_p]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1 [&_strong]:font-semibold [&_em]:italic [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_h4]:font-semibold ${className ?? ''}`}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
};

export default RichText;
