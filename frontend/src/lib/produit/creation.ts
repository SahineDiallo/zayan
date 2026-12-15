// Création d'un produit : contrôles du formulaire, erreurs du serveur et
// liste « À compléter ». Fonctions pures, testées par node:test.

export type NewProductField = 'name' | 'price' | 'stock' | 'category' | 'barcode';
export type FieldErrors = Partial<Record<NewProductField, string>>;

// Ordre des champs sur la page : la page défile jusqu'au premier en erreur.
const FIELD_ORDER: NewProductField[] = ['name', 'price', 'stock', 'category', 'barcode'];

export function validateNewProduct(form: {
  name: string;
  price: string;
  stock: string;
  hasCategory: boolean;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors.name = 'Indiquez le nom du produit.';
  const price = Number(form.price);
  if (!form.price.trim() || !Number.isFinite(price) || price <= 0) {
    errors.price = 'Le prix doit être supérieur à 0.';
  }
  if (form.stock.trim()) {
    const stock = Number(form.stock);
    if (!Number.isInteger(stock) || stock < 0) errors.stock = 'Indiquez un nombre entier, 0 ou plus.';
  }
  if (!form.hasCategory) errors.category = 'Choisissez une catégorie.';
  return errors;
}

export function firstInvalidField(errors: FieldErrors): NewProductField | null {
  return FIELD_ORDER.find((field) => errors[field]) ?? null;
}

function firstMessage(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return null;
}

// Réponse 400 de POST /products/ → message sous chaque champ, et le reste
// (limite de l'offre, erreur générale) dans `rest`.
export function serverFieldErrors(body: unknown): { fields: FieldErrors; rest: string | null } {
  const fields: FieldErrors = {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { fields, rest: null };
  const data = body as Record<string, unknown>;
  const variant = (data.default_variant && typeof data.default_variant === 'object'
    ? data.default_variant
    : {}) as Record<string, unknown>;
  const sources: [NewProductField, unknown][] = [
    ['name', data.name],
    ['category', data.category_pkId],
    ['price', variant.price],
    ['stock', variant.stock],
    ['barcode', variant.barcode],
  ];
  for (const [field, value] of sources) {
    const message = firstMessage(value);
    if (message) fields[field] = message;
  }
  const rest = firstMessage(data.detail) ?? firstMessage(data.non_field_errors);
  return { fields, rest };
}

export function isDescriptionEmpty(html: string | null | undefined): boolean {
  const text = (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .trim();
  return text.length === 0;
}

export type ChecklistItem = { key: 'photos' | 'description' | 'category'; label: string; anchor: string };

// Ce qu'il manque à une fiche pour que les clients s'y retrouvent.
export function productChecklist(product: {
  images?: unknown[] | null;
  description?: string | null;
  category?: unknown;
}): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  if (!product.images?.length) {
    items.push({ key: 'photos', label: 'Ajoutez au moins une photo', anchor: 'photos' });
  }
  if (isDescriptionEmpty(product.description)) {
    items.push({ key: 'description', label: 'Écrivez une description', anchor: 'informations' });
  }
  if (!product.category) {
    items.push({ key: 'category', label: 'Choisissez une catégorie', anchor: 'informations' });
  }
  return items;
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
