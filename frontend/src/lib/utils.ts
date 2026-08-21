import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ProductVariant.image defaults to a placeholder path on the backend rather
// than being null, so `variant.image || product.image` never actually falls
// back — this treats that placeholder as "no real image".
export function hasRealImage(url: string | null | undefined): url is string {
  return Boolean(url) && !url!.includes('product-default.png');
}
