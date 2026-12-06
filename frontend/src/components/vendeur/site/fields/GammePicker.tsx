'use client';
// Gammes montrées, dans l'ordre : celles actives et visibles en boutique.

import { useEditor } from '../EditorContext';
import OrderedPicker from './OrderedPicker';

export default function GammePicker({ value, onChange, error }: { value: string[]; onChange: (value: string[]) => void; error?: string }) {
  const { gammes } = useEditor();
  return (
    <OrderedPicker
      label="Gammes"
      options={gammes.filter((gamme) => gamme.is_active && gamme.show_on_boutique).map((gamme) => ({ value: gamme.pkId, label: gamme.name }))}
      value={value}
      onChange={onChange}
      min={1}
      max={8}
      addLabel="Ajouter une gamme…"
      emptyText="Créez d’abord une gamme active, visible en boutique."
      error={error}
    />
  );
}
