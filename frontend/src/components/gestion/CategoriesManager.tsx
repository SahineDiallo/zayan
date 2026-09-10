'use client';

import { useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import {
  Check, ChevronDown, ChevronRight, ImagePlus, Loader2, Pencil, Plus, Trash2, X,
} from 'lucide-react';
import {
  useAdminCategories, createCategory, updateCategory, deleteCategory,
  type CategoryNode,
} from '@/src/hooks/useAdminCategories';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';

/* ---------- inline add form ---------- */

function AddForm({ parentId, onDone, onCancel }: {
  parentId: string | null; onDone: () => void; onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (name.trim().length < 2) return;
    setBusy(true); setErr(null);
    try {
      await createCategory({ name, parent_pkId: parentId, image });
      onDone();
    } catch (e) {
      setErr(extractErrorMessage(e, 'Impossible de créer.'));
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="my-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-rose-brand/5 p-2">
        <input
          autoFocus value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="Nom de la catégorie"
          className="h-8 min-w-[180px] flex-1 rounded-md border border-[#e0e0e0] px-2.5 text-sm outline-none focus:border-rose-brand"
        />
        <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[#e0e0e0] px-2 text-xs text-body hover:bg-white">
          <ImagePlus className="h-3.5 w-3.5" />
          {image ? '1 image' : 'Image'}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
        </label>
        <button type="button" onClick={submit} disabled={busy || name.trim().length < 2}
          className="inline-flex h-8 items-center gap-1 rounded-md bg-rose-brand px-3 text-xs font-semibold text-white disabled:opacity-50">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Ajouter
        </button>
        <button type="button" onClick={onCancel} className="inline-flex h-8 items-center rounded-md px-2 text-xs text-body hover:text-foreground">
          Annuler
        </button>
        {err && <p className="w-full text-xs text-discount">{err}</p>}
      </div>
    </motion.div>
  );
}

/* ---------- one tree node ---------- */

function Node({ node, depth, onChanged }: { node: CategoryNode; depth: number; onChanged: () => void }) {
  const [expanded, setExpanded] = useState(depth === 0);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(node.name);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const hasChildren = node.children.length > 0;
  const canAddChild = node.level < 2;

  const saveName = async () => {
    if (editName.trim().length < 2 || editName === node.name) { setEditing(false); return; }
    setBusy(true);
    try { await updateCategory(node.pkId, { name: editName }); onChanged(); }
    finally { setBusy(false); setEditing(false); }
  };
  const toggleActive = async () => {
    setBusy(true);
    try { await updateCategory(node.pkId, { is_active: !node.is_active }); onChanged(); }
    finally { setBusy(false); }
  };
  const setImage = async (f: File) => {
    setBusy(true);
    try { await updateCategory(node.pkId, { image: f }); onChanged(); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    const msg = hasChildren
      ? `Supprimer « ${node.name} » ET ses ${node.children.length} sous-catégorie(s) ?`
      : `Supprimer « ${node.name} » ?`;
    if (!confirm(msg)) return;
    setBusy(true);
    try { await deleteCategory(node.pkId); onChanged(); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <motion.div
        layout
        className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#f8f8f8] ${!node.is_active ? 'opacity-55' : ''}`}
        style={{ marginLeft: depth * 22 }}
      >
        <button type="button" onClick={() => setExpanded((v) => !v)} disabled={!hasChildren}
          className="flex h-5 w-5 shrink-0 items-center justify-center text-body disabled:opacity-0">
          {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md bg-[#f0f0f0]">
          {node.image
            ? <Image src={node.image} alt="" fill className="object-cover" unoptimized />
            : <span className="flex h-full w-full items-center justify-center"><ImagePlus className="h-3.5 w-3.5 text-body" /></span>}
          <input type="file" accept="image/*" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setImage(f); }} />
        </label>

        {editing ? (
          <input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)}
            onBlur={saveName} onKeyDown={(e) => e.key === 'Enter' && saveName()}
            className="h-7 flex-1 rounded-md border border-rose-brand px-2 text-sm outline-none" />
        ) : (
          <button type="button" onDoubleClick={() => setEditing(true)}
            className="flex-1 text-left text-sm font-medium text-foreground">
            {node.name}
            <span className="ml-2 text-xs font-normal text-body">{node.product_count} produit(s)</span>
          </button>
        )}

        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-body" />}

        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button type="button" onClick={toggleActive} title={node.is_active ? 'Masquer' : 'Activer'}
            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${node.is_active ? 'bg-[#1baf7a]/10 text-[#1baf7a]' : 'bg-[#f0f0f0] text-body'}`}>
            {node.is_active ? 'Active' : 'Inactive'}
          </button>
          <button type="button" onClick={() => { setEditing(true); setEditName(node.name); }} className="rounded p-1 text-body hover:text-foreground" title="Renommer">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {canAddChild && (
            <button type="button" onClick={() => { setAdding(true); setExpanded(true); }} className="rounded p-1 text-body hover:text-rose-brand" title="Sous-catégorie">
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
          <button type="button" onClick={remove} className="rounded p-1 text-body hover:text-discount" title="Supprimer">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </motion.div>

      {adding && (
        <div style={{ marginLeft: (depth + 1) * 22 }}>
          <AddForm parentId={node.pkId} onDone={() => { setAdding(false); onChanged(); }} onCancel={() => setAdding(false)} />
        </div>
      )}

      {expanded && node.children.map((c) => (
        <Node key={c.pkId} node={c} depth={depth + 1} onChanged={onChanged} />
      ))}
    </div>
  );
}

/* ---------- full-page modal ---------- */

const CategoriesManager = ({ onClose }: { onClose: () => void }) => {
  const { tree, isLoading, refresh } = useAdminCategories();
  const [addingRoot, setAddingRoot] = useState(false);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px]"
      />
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.985 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="fixed inset-0 z-[71] flex flex-col bg-background"
      >
        <div className="flex items-center justify-between border-b border-[#eee] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-foreground">Catégories</h2>
            <p className="text-xs text-body">Arborescence de la marketplace — 3 niveaux max.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="rounded-full p-2 text-body transition-colors hover:bg-[#f0f0f0] hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-5 py-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-body">{tree.length} catégorie(s) racine</p>
            <button type="button" onClick={() => setAddingRoot(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-brand px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-rose-brand-dark">
              <Plus className="h-4 w-4" /> Nouvelle catégorie
            </button>
          </div>

          {addingRoot && (
            <AddForm parentId={null} onDone={() => { setAddingRoot(false); refresh(); }} onCancel={() => setAddingRoot(false)} />
          )}

          {isLoading ? (
            <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
          ) : tree.length === 0 ? (
            <p className="py-16 text-center text-sm text-body">Aucune catégorie. Créez la première.</p>
          ) : (
            <div className="space-y-0.5">
              {tree.map((n) => <Node key={n.pkId} node={n} depth={0} onChanged={refresh} />)}
            </div>
          )}

          <p className="mt-6 text-xs text-body">
            Astuce : double-cliquez un nom pour le renommer. Cliquez la vignette pour changer l’image.
          </p>
        </div>
      </motion.div>
    </>
  );
};

export default CategoriesManager;
