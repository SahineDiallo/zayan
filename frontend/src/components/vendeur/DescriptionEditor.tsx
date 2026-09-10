'use client';

import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Italic, List, ListOrdered, Loader2, Redo, Sparkles, Undo, X } from 'lucide-react';
import { labelClass } from '@/src/lib/formStyles';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';

interface DescriptionEditorProps {
  value: string;
  onChange: (html: string) => void;
  /** When a product name is available, an "AI suggestion" button is shown. */
  aiContext?: { name?: string; category?: string };
}

const ToolbarButton = ({
  active,
  onClick,
  children,
  label,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  label: string;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active}
    className={`p-1.5 rounded transition-colors ${active ? 'bg-primary/10 text-primary' : 'text-body hover:bg-[#f5f5f5] hover:text-foreground'}`}
  >
    {children}
  </button>
);

const DescriptionEditor = ({ value, onChange, aiContext }: DescriptionEditorProps) => {
  const editor = useEditor({
    extensions: [StarterKit],
    content: value,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'min-h-32 px-3.5 py-2.5 text-sm outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_strong]:font-bold [&_em]:italic',
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  });

  // Keep the editor in sync when `value` is replaced from outside (e.g. the AI
  // button, or the parent finishing its initial fetch after the editor mounted).
  useEffect(() => {
    if (!editor) return;
    const incoming = value || '';
    if (incoming !== editor.getHTML()) {
      editor.commands.setContent(incoming, { emitUpdate: false });
    }
  }, [value, editor]);

  const aiName = aiContext?.name?.trim() || '';
  const [aiOpen, setAiOpen] = useState(false);
  const [aiNotes, setAiNotes] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!aiOpen) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setAiOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [aiOpen]);

  const runAi = async () => {
    if (!editor || aiName.length < 2) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await apiClient.post<{ description: string }>('/ai/product-description/', {
        name: aiName,
        category: aiContext?.category ?? '',
        notes: aiNotes.trim(),
      });
      if (res?.description) {
        editor.commands.setContent(res.description, { emitUpdate: false });
        onChange(res.description);
        setAiOpen(false);
        setAiNotes('');
      } else {
        setAiError('Réponse vide, réessayez.');
      }
    } catch (e) {
      setAiError(extractErrorMessage(e, 'La génération a échoué.'));
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label className={labelClass}>
          Description <span className="text-discount">*</span>
        </label>
        {aiName.length >= 2 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setAiOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Suggérer avec l&apos;IA
            </button>

            {aiOpen && (
              <div
                ref={panelRef}
                className="absolute right-0 z-20 mt-2 w-72 rounded-lg border border-[#e0e0e0] bg-white p-3 shadow-lg"
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-foreground">Générer une description</p>
                  <button type="button" onClick={() => setAiOpen(false)} aria-label="Fermer" className="text-body hover:text-foreground">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mb-2 text-[11px] leading-snug text-body">
                  À partir de « {aiName} ». Ajoutez quelques détails (facultatif) : texture,
                  usage, public, parfum…
                </p>
                <textarea
                  value={aiNotes}
                  onChange={(e) => setAiNotes(e.target.value)}
                  rows={3}
                  maxLength={600}
                  placeholder="Ex. crème hydratante au karité, peaux sèches, sans parfum"
                  className="w-full resize-none rounded-md border border-[#e0e0e0] px-2.5 py-2 text-xs outline-none focus:border-primary"
                />
                {aiError && <p className="mt-1.5 text-[11px] text-discount">{aiError}</p>}
                <button
                  type="button"
                  onClick={runAi}
                  disabled={aiBusy}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60"
                >
                  {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {aiBusy ? 'Génération…' : 'Générer'}
                </button>
                {!isBlank(value) && (
                  <p className="mt-1.5 text-[11px] text-body">La description actuelle sera remplacée.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border border-[#e0e0e0] rounded-[3px] focus-within:border-primary transition-colors overflow-hidden">
        {editor && (
          <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-[#e0e0e0] bg-[#fafafa]">
            <ToolbarButton label="Gras" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
              <Bold className="w-3.5 h-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Italique" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
              <Italic className="w-3.5 h-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Liste à puces" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
              <List className="w-3.5 h-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Liste numérotée" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
              <ListOrdered className="w-3.5 h-3.5" />
            </ToolbarButton>
            <span className="w-px h-4 bg-[#e0e0e0] mx-1" />
            <ToolbarButton label="Annuler" onClick={() => editor.chain().focus().undo().run()}>
              <Undo className="w-3.5 h-3.5" />
            </ToolbarButton>
            <ToolbarButton label="Rétablir" onClick={() => editor.chain().focus().redo().run()}>
              <Redo className="w-3.5 h-3.5" />
            </ToolbarButton>
          </div>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};

function isBlank(html: string) {
  return !html || html.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim().length === 0;
}

export default DescriptionEditor;
