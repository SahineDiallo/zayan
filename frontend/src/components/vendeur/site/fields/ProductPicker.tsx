'use client';
// Produits choisis, dans l'ordre ; chaque ajout compte dans la limite
// « produits mis en avant » de l'offre.

import { useDocumentRoom, useEditor } from '../EditorContext';
import OrderedPicker from './OrderedPicker';

export default function ProductPicker({ value, onChange, error }: { value: string[]; onChange: (value: string[]) => void; error?: string }) {
  const { products } = useEditor();
  const { ask } = useDocumentRoom('featured_products');
  return (
    <OrderedPicker
      label="Produits"
      options={products.map((product) => ({ value: product.pkId, label: product.name }))}
      value={value}
      onChange={onChange}
      min={1}
      max={12}
      addLabel="Ajouter un produit…"
      emptyText="Ajoutez d’abord des produits à votre boutique."
      canAdd={() => ask(1)}
      error={error}
    />
  );
}
