// Placeholder content matching the Cosmika template's own demo data.
// This is intentionally static for now — swapping this for real backend
// data (products, categories, vendors) is a separate, later task.

export interface HomeProduct {
  id: string;
  name: string;
  image: string;
  hoverImage: string;
  price: number;
  originalPrice: number;
  rating: number;
  targetDate: string; // ISO date the countdown counts down to
}

const img = (n: string) => `/template/products/${n}-600x600.jpg`;
const imgHover = (n: string) => `/template/products/${n}_02-600x600.jpg`;

const FAR_FUTURE = "2027-06-01T00:00:00";
const NEAR_FUTURE = "2026-09-15T00:00:00";

export const topSellingProducts: HomeProduct[] = [
  { id: "01", name: "Laneige Masque de Nuit pour les Lèvres 20g", image: img("01"), hoverImage: imgHover("01"), price: 19900, originalPrice: 29900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "09", name: "Crème Éclat à la Vitamine C Ceo Afterglow", image: img("09"), hoverImage: imgHover("09"), price: 19000, originalPrice: 19900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "10", name: "Acide Ascorbique 8% + Alpha Arbutine 2% 30ml", image: img("10"), hoverImage: imgHover("10"), price: 29000, originalPrice: 29900, rating: 4, targetDate: NEAR_FUTURE },
  { id: "13", name: "Crème de Nuit Éclat Anti-Taches 50ml", image: img("13"), hoverImage: imgHover("13"), price: 9000, originalPrice: 9900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "14", name: "Rétinoïde Granactive 2% dans le Squalane 30ml", image: img("14"), hoverImage: imgHover("14"), price: 12000, originalPrice: 12500, rating: 4, targetDate: NEAR_FUTURE },
  { id: "15", name: "Ren Acide Hyaluronique 2% + B5 30ml", image: img("15"), hoverImage: imgHover("15"), price: 39000, originalPrice: 39900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "16", name: "Mz Skin Huile Antioxydante Revitalisante 30ml", image: img("16"), hoverImage: imgHover("16"), price: 5000, originalPrice: 5900, rating: 5, targetDate: NEAR_FUTURE },
];

export const highlightProducts: HomeProduct[] = [
  { id: "17", name: "Ren Acide Hyaluronique 2% + B5 30ml", image: img("17"), hoverImage: imgHover("17"), price: 39000, originalPrice: 39900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "18", name: "Capsules de Beauté Nutritives Super C", image: img("18"), hoverImage: imgHover("18"), price: 3300, originalPrice: 5000, rating: 5, targetDate: NEAR_FUTURE },
  { id: "19", name: "Paula's Choice Fluide Hydratant SPF50 60ml", image: img("19"), hoverImage: imgHover("19"), price: 2900, originalPrice: 2900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "20", name: "Eve Lom Huile de Soin Régénérante 30ml", image: img("20"), hoverImage: imgHover("20"), price: 9900, originalPrice: 11900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "21", name: "Mz Skin Huile Antioxydante Revitalisante 30ml", image: img("21"), hoverImage: imgHover("21"), price: 6800, originalPrice: 7100, rating: 5, targetDate: NEAR_FUTURE },
  { id: "22", name: "Charlotte Tilbury Duo Magique pour la Peau", image: img("22"), hoverImage: imgHover("22"), price: 6800, originalPrice: 7100, rating: 5, targetDate: NEAR_FUTURE },
];

export const discountProducts: HomeProduct[] = [
  { id: "23", name: "Laneige Masque de Nuit pour les Lèvres 20g", image: img("23"), hoverImage: imgHover("23"), price: 19900, originalPrice: 29900, rating: 5, targetDate: FAR_FUTURE },
  { id: "24", name: "Acide Ascorbique 8% + Alpha Arbutine 2% 30ml", image: img("24"), hoverImage: imgHover("24"), price: 29000, originalPrice: 29900, rating: 4, targetDate: FAR_FUTURE },
  { id: "01", name: "Crème Éclat à la Vitamine C Ceo Afterglow", image: img("01"), hoverImage: imgHover("01"), price: 19000, originalPrice: 19900, rating: 5, targetDate: FAR_FUTURE },
  { id: "09", name: "Charlotte Tilbury Duo Magique pour la Peau", image: img("09"), hoverImage: imgHover("09"), price: 6800, originalPrice: 7100, rating: 5, targetDate: FAR_FUTURE },
  { id: "10", name: "Crème de Nuit Éclat Anti-Taches 50ml", image: img("10"), hoverImage: imgHover("10"), price: 9000, originalPrice: 9900, rating: 5, targetDate: FAR_FUTURE },
  { id: "13", name: "Ren Acide Hyaluronique 2% + B5 30ml", image: img("13"), hoverImage: imgHover("13"), price: 39000, originalPrice: 39900, rating: 5, targetDate: FAR_FUTURE },
];

export const departmentProducts: HomeProduct[] = [
  { id: "14", name: "Laneige Masque de Nuit pour les Lèvres 20g", image: img("14"), hoverImage: imgHover("14"), price: 19900, originalPrice: 29900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "15", name: "Crème Éclat à la Vitamine C Ceo Afterglow", image: img("15"), hoverImage: imgHover("15"), price: 19000, originalPrice: 19900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "16", name: "Rétinoïde Granactive 2% dans le Squalane 30ml", image: img("16"), hoverImage: imgHover("16"), price: 12000, originalPrice: 12500, rating: 4, targetDate: NEAR_FUTURE },
  { id: "17", name: "Charlotte Tilbury Duo Magique pour la Peau", image: img("17"), hoverImage: imgHover("17"), price: 6800, originalPrice: 7100, rating: 5, targetDate: NEAR_FUTURE },
  { id: "18", name: "Crème de Nuit Éclat Anti-Taches 50ml", image: img("18"), hoverImage: imgHover("18"), price: 9000, originalPrice: 9900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "19", name: "Ren Acide Hyaluronique 2% + B5 30ml", image: img("19"), hoverImage: imgHover("19"), price: 39000, originalPrice: 39900, rating: 5, targetDate: NEAR_FUTURE },
  { id: "20", name: "Eve Lom Huile de Soin Régénérante 30ml", image: img("20"), hoverImage: imgHover("20"), price: 9900, originalPrice: 11900, rating: 5, targetDate: NEAR_FUTURE },
];

export interface HomeCategory {
  id: string;
  name: string;
  image: string;
  count: number;
}

export const popularCategories: HomeCategory[] = [
  { id: "concealer", name: "Anti-cernes poudre", image: "/template/categories/cat01.jpg", count: 3 },
  { id: "brightening", name: "Éclat", image: "/template/categories/cat02.jpg", count: 6 },
  { id: "vitamin-c", name: "Vitamine C", image: "/template/categories/cat03.jpg", count: 8 },
  { id: "moisturiser", name: "Hydratant", image: "/template/categories/cat04.jpg", count: 15 },
  { id: "creams", name: "Crèmes", image: "/template/categories/cat05.jpg", count: 15 },
  { id: "concealer-2", name: "Anti-cernes", image: "/template/categories/cat06.jpg", count: 13 },
  { id: "serum", name: "Sérum", image: "/template/categories/cat08.jpg", count: 16 },
];

export const departments = [
  { id: "foundation", name: "Fond de teint" },
  { id: "concealer", name: "Anti-cernes" },
  { id: "creams", name: "Crèmes" },
  { id: "serums", name: "Sérums" },
  { id: "skincare", name: "Soins de la peau" },
];

export interface Testimonial {
  id: string;
  text: string;
  name: string;
  rating: number;
}

export const testimonials: Testimonial[] = [
  { id: "1", text: "Livraison rapide et produits 100% authentiques. Je recommande Zayan à toutes mes amies !", name: "Fatou N.", rating: 5 },
  { id: "2", text: "Il y a eu une petite erreur dans ma commande, mais le service client a très vite corrigé le problème. Très professionnel !", name: "Awa D.", rating: 5 },
  { id: "3", text: "J'adore ce sérum ! Ma peau est éclatante, douce et hydratée, sans aucun effet gras.", name: "Mariama S.", rating: 5 },
  { id: "4", text: "Cette crème hydratante donne à ma peau un éclat frais et léger. Mon teint n'a jamais été aussi beau !", name: "Bineta F.", rating: 5 },
];

export interface BlogPost {
  id: string;
  image: string;
  date: string;
  author: string;
  title: string;
}

export const blogPosts: BlogPost[] = [
  { id: "1", image: "/template/blog/blog-15-1024x673.jpg", date: "9 février 2026", author: "Zayan", title: "Comment Bien Choisir sa Routine de Soins Adaptée à sa Peau" },
  { id: "2", image: "/template/blog/blog-16-1024x673.jpg", date: "7 février 2026", author: "Zayan", title: "5 Tendances Maquillage à Adopter cette Saison" },
  { id: "3", image: "/template/blog/blog-17-1024x673.jpg", date: "5 février 2026", author: "Zayan", title: "Le Guide Ultime pour Hydrater sa Peau au Climat Sénégalais" },
  { id: "4", image: "/template/blog/blog-18-1024x673.jpg", date: "3 février 2026", author: "Zayan", title: "Nos Astuces pour Prendre Soin de ses Cheveux Naturellement" },
];
