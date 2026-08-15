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
  { id: "01", name: "Laneige Lip Sleeping Mask Nuit Pure 20g", image: img("01"), hoverImage: imgHover("01"), price: 199, originalPrice: 299, rating: 5, targetDate: NEAR_FUTURE },
  { id: "09", name: "Ceo Afterglow Brightening Vitamin C Cream", image: img("09"), hoverImage: imgHover("09"), price: 190, originalPrice: 199, rating: 5, targetDate: NEAR_FUTURE },
  { id: "10", name: "Ascorbic Acid 8% + Alpha Arbutin 2% 30ml", image: img("10"), hoverImage: imgHover("10"), price: 290, originalPrice: 299, rating: 4, targetDate: NEAR_FUTURE },
  { id: "13", name: "Overnight Glow Dark Spot Sleeping Cream 50ml", image: img("13"), hoverImage: imgHover("13"), price: 90, originalPrice: 99, rating: 5, targetDate: NEAR_FUTURE },
  { id: "14", name: "Granactive Retinoid 2% In Squalane 30ml", image: img("14"), hoverImage: imgHover("14"), price: 120, originalPrice: 125, rating: 4, targetDate: NEAR_FUTURE },
  { id: "15", name: "Ren Hyaluronic Acid 2% + B5 30ml", image: img("15"), hoverImage: imgHover("15"), price: 390, originalPrice: 399, rating: 5, targetDate: NEAR_FUTURE },
  { id: "16", name: "Mz Skin Reviving Antioxidant Glow Oil 30ml", image: img("16"), hoverImage: imgHover("16"), price: 50, originalPrice: 59, rating: 5, targetDate: NEAR_FUTURE },
];

export const highlightProducts: HomeProduct[] = [
  { id: "17", name: "Ren Hyaluronic Acid 2% + B5 30ml", image: img("17"), hoverImage: imgHover("17"), price: 390, originalPrice: 399, rating: 5, targetDate: NEAR_FUTURE },
  { id: "18", name: "Super C Smart Nutrient Beauty Capsules", image: img("18"), hoverImage: imgHover("18"), price: 33, originalPrice: 50, rating: 5, targetDate: NEAR_FUTURE },
  { id: "19", name: "Paula's Resist Hydrating Fluid Spf50 60ml", image: img("19"), hoverImage: imgHover("19"), price: 29, originalPrice: 29, rating: 5, targetDate: NEAR_FUTURE },
  { id: "20", name: "Eve Lom Renewal Treatment Oil 30ml", image: img("20"), hoverImage: imgHover("20"), price: 119, originalPrice: 99, rating: 5, targetDate: NEAR_FUTURE },
  { id: "21", name: "Mz Skin Reviving Antioxidant Glow Oil 30ml", image: img("21"), hoverImage: imgHover("21"), price: 68, originalPrice: 71, rating: 5, targetDate: NEAR_FUTURE },
  { id: "22", name: "Charlotte Tilbury Magic Skin Duo", image: img("22"), hoverImage: imgHover("22"), price: 68, originalPrice: 71, rating: 5, targetDate: NEAR_FUTURE },
];

export const discountProducts: HomeProduct[] = [
  { id: "23", name: "Laneige Lip Sleeping Mask Nuit Pure 20g", image: img("23"), hoverImage: imgHover("23"), price: 199, originalPrice: 299, rating: 5, targetDate: FAR_FUTURE },
  { id: "24", name: "Ascorbic Acid 8% + Alpha Arbutin 2% 30ml", image: img("24"), hoverImage: imgHover("24"), price: 290, originalPrice: 299, rating: 4, targetDate: FAR_FUTURE },
  { id: "01", name: "Ceo Afterglow Brightening Vitamin C Cream", image: img("01"), hoverImage: imgHover("01"), price: 190, originalPrice: 199, rating: 5, targetDate: FAR_FUTURE },
  { id: "09", name: "Charlotte Tilbury Magic Skin Duo", image: img("09"), hoverImage: imgHover("09"), price: 68, originalPrice: 71, rating: 5, targetDate: FAR_FUTURE },
  { id: "10", name: "Overnight Glow Dark Spot Sleeping Cream 50ml", image: img("10"), hoverImage: imgHover("10"), price: 90, originalPrice: 99, rating: 5, targetDate: FAR_FUTURE },
  { id: "13", name: "Ren Hyaluronic Acid 2% + B5 30ml", image: img("13"), hoverImage: imgHover("13"), price: 390, originalPrice: 399, rating: 5, targetDate: FAR_FUTURE },
];

export const departmentProducts: HomeProduct[] = [
  { id: "14", name: "Laneige Lip Sleeping Mask Nuit Pure 20g", image: img("14"), hoverImage: imgHover("14"), price: 199, originalPrice: 299, rating: 5, targetDate: NEAR_FUTURE },
  { id: "15", name: "Ceo Afterglow Brightening Vitamin C Cream", image: img("15"), hoverImage: imgHover("15"), price: 190, originalPrice: 199, rating: 5, targetDate: NEAR_FUTURE },
  { id: "16", name: "Granactive Retinoid 2% In Squalane 30ml", image: img("16"), hoverImage: imgHover("16"), price: 120, originalPrice: 125, rating: 4, targetDate: NEAR_FUTURE },
  { id: "17", name: "Charlotte Tilbury Magic Skin Duo", image: img("17"), hoverImage: imgHover("17"), price: 68, originalPrice: 71, rating: 5, targetDate: NEAR_FUTURE },
  { id: "18", name: "Overnight Glow Dark Spot Sleeping Cream 50ml", image: img("18"), hoverImage: imgHover("18"), price: 90, originalPrice: 99, rating: 5, targetDate: NEAR_FUTURE },
  { id: "19", name: "Ren Hyaluronic Acid 2% + B5 30ml", image: img("19"), hoverImage: imgHover("19"), price: 390, originalPrice: 399, rating: 5, targetDate: NEAR_FUTURE },
  { id: "20", name: "Eve Lom Renewal Treatment Oil 30ml", image: img("20"), hoverImage: imgHover("20"), price: 99, originalPrice: 119, rating: 5, targetDate: NEAR_FUTURE },
];

export interface HomeCategory {
  id: string;
  name: string;
  image: string;
  count: number;
}

export const popularCategories: HomeCategory[] = [
  { id: "concealer", name: "Powder concealer", image: "/template/categories/cat01.jpg", count: 3 },
  { id: "brightening", name: "Brightening", image: "/template/categories/cat02.jpg", count: 6 },
  { id: "vitamin-c", name: "Vitamin C", image: "/template/categories/cat03.jpg", count: 8 },
  { id: "moisturiser", name: "Moisturiser", image: "/template/categories/cat04.jpg", count: 15 },
  { id: "creams", name: "Creams", image: "/template/categories/cat05.jpg", count: 15 },
  { id: "concealer-2", name: "Concealer", image: "/template/categories/cat06.jpg", count: 13 },
  { id: "serum", name: "Serum", image: "/template/categories/cat08.jpg", count: 16 },
];

export const departments = [
  { id: "foundation", name: "Foundation" },
  { id: "concealer", name: "Concealer" },
  { id: "creams", name: "Creams" },
  { id: "serums", name: "Serums" },
  { id: "skincare", name: "Skincare" },
];

export interface Testimonial {
  id: string;
  text: string;
  name: string;
  rating: number;
}

export const testimonials: Testimonial[] = [
  { id: "1", text: "Pair text with an image to focus on your chosen product, collection, or blog post. Add details on availability, style.", name: "Kristin Won", rating: 5 },
  { id: "2", text: "There was a small mistake in the order. In return, I got the correct order and I could keep the wrong one for myself.", name: "Johny Duo", rating: 5 },
  { id: "3", text: "Absolutely love this serum! It leaves my skin glowing, smooth, and hydrated without any greasy residue.", name: "Hansin Boip", rating: 5 },
  { id: "4", text: "This moisturizer gives my skin a fresh, dewy glow and feels so lightweight! My complexion has never looked better!", name: "Vyom Yan", rating: 5 },
];

export interface BlogPost {
  id: string;
  image: string;
  date: string;
  author: string;
  title: string;
}

export const blogPosts: BlogPost[] = [
  { id: "1", image: "/template/blog/blog-15-1024x673.jpg", date: "9 février 2026", author: "Zayan", title: "How to Write a Blog Post Your Readers Will Love in 5 Steps" },
  { id: "2", image: "/template/blog/blog-16-1024x673.jpg", date: "7 février 2026", author: "Zayan", title: "9 Content Marketing Trends and Ideas to Increase Traffic" },
  { id: "3", image: "/template/blog/blog-17-1024x673.jpg", date: "5 février 2026", author: "Zayan", title: "The Ultimate Guide to Marketing Strategies to Improve Sales" },
  { id: "4", image: "/template/blog/blog-18-1024x673.jpg", date: "3 février 2026", author: "Zayan", title: "50 Best Sales Questions to Determine Your Customer's Needs" },
];
