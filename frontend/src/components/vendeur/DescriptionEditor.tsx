'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Italic, List, ListOrdered, Redo, Undo } from 'lucide-react';
import { labelClass } from '@/src/lib/formStyles';

interface DescriptionEditorProps {
  value: string;
  onChange: (html: string) => void;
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

const DescriptionEditor = ({ value, onChange }: DescriptionEditorProps) => {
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

  return (
    <div>
      <label className={labelClass}>
        Description <span className="text-discount">*</span>
      </label>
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

export default DescriptionEditor;
