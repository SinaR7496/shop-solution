/**
 * Mock product catalogue — stand-in for Marketplace `GET /products`
 * and `GET /products/{productId}` until the backend is connected.
 *
 * Images are local files in public/assets/images/products (photos from Unsplash).
 * The extra P-3 / P-4 views (-portrait, -landscape, -detail) are crops of the main
 * photo, added to test the gallery with several images and non-square formats.
 * The per-colour photos of P-1 and P-11 (-white, -navy, -teal, …) are crops of
 * the multi-colour photos, used to test showing the chosen variation's image.
 */

import { Product } from "@/features/storefront/types/product";

const IMAGE_BASE = "/assets/images/products";

export const mockProducts: Product[] = [
  {
    productId: "P-1",
    name: "Cotton T-Shirt",
    sellerName: "Bavaria Textiles",
    category: "Fashion",
    price: 19.99,
    images: [
      `${IMAGE_BASE}/cotton-t-shirt.jpg`,
      `${IMAGE_BASE}/cotton-t-shirt-colours.jpg`,
      `${IMAGE_BASE}/cotton-t-shirt-white.jpg`,
      `${IMAGE_BASE}/cotton-t-shirt-black.jpg`,
      `${IMAGE_BASE}/cotton-t-shirt-navy.jpg`,
    ],
    summary: "Everyday crew-neck tee made from soft organic cotton.",
    description:
      "A classic crew-neck T-shirt with a regular fit. The mid-weight organic cotton keeps its shape wash after wash and feels soft from the first wear.",
    details: [
      "100% organic cotton, 180 g/m²",
      "Regular fit, crew neck",
      "Machine washable at 40 °C",
    ],
    variations: [
      {
        label: "Colour",
        options: ["White", "Black", "Navy"],
        images: {
          White: `${IMAGE_BASE}/cotton-t-shirt-white.jpg`,
          Black: `${IMAGE_BASE}/cotton-t-shirt-black.jpg`,
          Navy: `${IMAGE_BASE}/cotton-t-shirt-navy.jpg`,
        },
      },
      { label: "Size", options: ["S", "M", "L", "XL"] },
    ],
    inStock: true,
  },
  {
    productId: "P-2",
    name: "Ceramic Coffee Mug",
    sellerName: "Donau Home",
    category: "Home & Living",
    price: 8.5,
    images: [`${IMAGE_BASE}/coffee-mug.jpg`],
    summary: "Hand-glazed stoneware mug that holds 300 ml.",
    description:
      "A sturdy stoneware mug with a matte white glaze and a comfortable handle. Each mug is glazed by hand, so the finish varies slightly from piece to piece.",
    details: [
      "Capacity 300 ml",
      "Glazed stoneware",
      "Dishwasher and microwave safe",
    ],
    inStock: true,
  },
  {
    productId: "P-3",
    name: "Canvas Travel Backpack",
    sellerName: "Isar Outdoor",
    category: "Sports & Outdoor",
    price: 49.0,
    images: [
      `${IMAGE_BASE}/travel-backpack.jpg`,
      `${IMAGE_BASE}/travel-backpack-portrait.jpg`,
      `${IMAGE_BASE}/travel-backpack-landscape.jpg`,
      `${IMAGE_BASE}/travel-backpack-detail.jpg`,
    ],
    summary: "22-litre daypack with a padded laptop sleeve.",
    description:
      "A water-repellent canvas backpack for commuting and weekend trips. The main compartment has a padded sleeve for laptops up to 15 inches, and the front pocket keeps small items within reach.",
    details: [
      "Volume 22 l",
      'Padded 15" laptop sleeve',
      "Water-repellent canvas",
    ],
    // Only Navy has its own photo; choosing Olive leaves the gallery as it is
    variations: [
      {
        label: "Colour",
        options: ["Navy", "Olive"],
        images: { Navy: `${IMAGE_BASE}/travel-backpack.jpg` },
      },
    ],
    inStock: true,
  },
  {
    productId: "P-4",
    name: "Wireless Over-Ear Headphones",
    sellerName: "Alpen Audio",
    category: "Electronics",
    price: 79.9,
    originalPrice: 99.9,
    images: [
      `${IMAGE_BASE}/wireless-headphones.jpg`,
      `${IMAGE_BASE}/wireless-headphones-landscape.jpg`,
      `${IMAGE_BASE}/wireless-headphones-portrait.jpg`,
    ],
    summary: "Bluetooth headphones with up to 30 hours of battery life.",
    description:
      "Closed-back wireless headphones with soft memory-foam ear cushions. One charge lasts up to 30 hours, and ten minutes of charging gives three more hours of playback.",
    details: [
      "Bluetooth 5.3",
      "Up to 30 h battery life",
      "USB-C fast charging",
      "Foldable design",
    ],
    inStock: true,
  },
  {
    productId: "P-5",
    name: "Minimalist Smartwatch",
    sellerName: "Alpen Audio",
    category: "Electronics",
    price: 129.0,
    images: [`${IMAGE_BASE}/smartwatch.jpg`],
    summary: "Slim smartwatch with heart-rate tracking and a 7-day battery.",
    description:
      "A lightweight smartwatch with a round display and a soft silicone strap. It tracks steps, heart rate and sleep, and shows notifications from your phone.",
    details: [
      '1.3" round display',
      "Heart-rate and sleep tracking",
      "Up to 7 days battery life",
      "Water resistant to 50 m",
    ],
    variations: [
      { label: "Case size", options: ["40 mm", "44 mm"] },
      { label: "Strap", options: ["White", "Black"] },
    ],
    inStock: true,
  },
  {
    productId: "P-6",
    name: "Instant Camera",
    sellerName: "Lichtbild Studio",
    category: "Electronics",
    price: 89.0,
    images: [`${IMAGE_BASE}/instant-camera.jpg`],
    summary: "Point-and-shoot camera that prints your photos on the spot.",
    description:
      "An analogue instant camera with a built-in flash and a self-timer. Press the shutter and watch the photo develop in your hand within minutes.",
    details: [
      "Built-in flash and self-timer",
      "Rechargeable battery via USB",
      "Film sold separately",
    ],
    inStock: false,
  },
  {
    productId: "P-7",
    name: "Metal Desk Lamp",
    sellerName: "Donau Home",
    category: "Home & Living",
    price: 34.9,
    images: [`${IMAGE_BASE}/desk-lamp.jpg`],
    summary: "Adjustable work lamp in powder-coated steel.",
    description:
      "A desk lamp with an adjustable arm and a pivoting shade, so the light falls exactly where you need it. The powder-coated steel is easy to wipe clean.",
    details: [
      "Adjustable arm and shade",
      "E27 socket, max. 40 W",
      "Cable length 1.8 m",
    ],
    inStock: true,
  },
  {
    productId: "P-8",
    name: "Insulated Water Bottle",
    sellerName: "Isar Outdoor",
    category: "Sports & Outdoor",
    price: 22.5,
    images: [`${IMAGE_BASE}/water-bottle.jpg`],
    summary: "Stainless-steel bottle that keeps drinks cold for 24 hours.",
    description:
      "A double-walled stainless-steel bottle with a leak-proof screw cap. It keeps drinks cold for up to 24 hours or hot for up to 12 hours.",
    details: [
      "Double-walled stainless steel",
      "Leak-proof screw cap",
      "BPA free",
    ],
    variations: [{ label: "Size", options: ["500 ml", "750 ml"] }],
    inStock: true,
  },
  {
    productId: "P-9",
    name: "Scandinavian Dining Chair",
    sellerName: "Donau Home",
    category: "Home & Living",
    price: 64.0,
    images: [`${IMAGE_BASE}/dining-chair.jpg`],
    summary: "Shell chair with solid beech legs and a padded seat.",
    description:
      "A dining chair with a curved shell seat, a padded cushion and solid beech legs. It is quick to assemble and supports up to 120 kg.",
    details: [
      "Solid beech legs",
      "Padded seat cushion",
      "Load capacity 120 kg",
      "Assembly required",
    ],
    inStock: true,
  },
  {
    productId: "P-10",
    name: "Succulent in Ceramic Pot",
    sellerName: "Grünwerk",
    category: "Home & Living",
    price: 12.9,
    images: [`${IMAGE_BASE}/succulent-pot.jpg`],
    summary: "Easy-care haworthia in a mint-green pot.",
    description:
      "A haworthia succulent delivered in a glazed ceramic pot. It needs little water and is happy on a bright windowsill.",
    details: [
      "Pot diameter 9 cm",
      "Water every two weeks",
      "Bright spot, no direct midday sun",
    ],
    inStock: true,
  },
  {
    productId: "P-11",
    name: "Non-Slip Yoga Mat",
    sellerName: "Isar Outdoor",
    category: "Sports & Outdoor",
    price: 27.9,
    images: [
      `${IMAGE_BASE}/yoga-mat.jpg`,
      `${IMAGE_BASE}/yoga-mat-teal.jpg`,
      `${IMAGE_BASE}/yoga-mat-black.jpg`,
      `${IMAGE_BASE}/yoga-mat-purple.jpg`,
    ],
    summary: "6 mm mat with a textured, non-slip surface.",
    description:
      "A cushioned yoga mat with a textured surface that grips on both sides. It rolls up tightly and comes with a carrying strap.",
    details: [
      "183 × 61 cm, 6 mm thick",
      "Non-slip on both sides",
      "Carrying strap included",
    ],
    variations: [
      {
        label: "Colour",
        options: ["Teal", "Black", "Purple"],
        images: {
          Teal: `${IMAGE_BASE}/yoga-mat-teal.jpg`,
          Black: `${IMAGE_BASE}/yoga-mat-black.jpg`,
          Purple: `${IMAGE_BASE}/yoga-mat-purple.jpg`,
        },
      },
    ],
    inStock: true,
  },
  {
    productId: "P-12",
    name: "Suede Derby Shoes",
    sellerName: "Bavaria Textiles",
    category: "Fashion",
    price: 74.0,
    originalPrice: 89.0,
    images: [`${IMAGE_BASE}/suede-shoes.jpg`],
    summary: "Handmade suede lace-ups with a stitched leather sole.",
    description:
      "Derby shoes in soft suede with brogue detailing and a stitched leather sole. The leather insole moulds to your foot over time.",
    details: [
      "Suede upper, leather lining",
      "Stitched leather sole",
      "Runs true to size",
    ],
    variations: [
      { label: "Size", options: ["39", "40", "41", "42", "43", "44"] },
    ],
    inStock: true,
  },
  {
    productId: "P-13",
    name: "Leather Biker Jacket",
    sellerName: "Bavaria Textiles",
    category: "Fashion",
    price: 149.0,
    images: [`${IMAGE_BASE}/leather-jacket.jpg`],
    summary: "Classic biker jacket in smooth black leather.",
    description:
      "A biker jacket cut from smooth lamb leather, with an asymmetric zip, zipped cuffs and a quilted lining. A piece that looks better the longer you wear it.",
    details: ["100% lamb leather", "Quilted lining", "Asymmetric front zip"],
    variations: [{ label: "Size", options: ["S", "M", "L", "XL"] }],
    inStock: true,
  },
  {
    productId: "P-14",
    name: "Fleece Hoodie",
    sellerName: "Bavaria Textiles",
    category: "Fashion",
    price: 44.9,
    images: [`${IMAGE_BASE}/fleece-hoodie.jpg`],
    summary: "Warm brushed-fleece hoodie with a kangaroo pocket.",
    description:
      "A relaxed-fit hoodie made from brushed fleece. The lined hood and ribbed cuffs keep the warmth in on cold days.",
    details: [
      "80% cotton, 20% recycled polyester",
      "Relaxed fit",
      "Kangaroo pocket",
    ],
    variations: [{ label: "Size", options: ["S", "M", "L", "XL"] }],
    inStock: true,
  },
];

/** Categories in the order they appear in the catalogue. */
export const productCategories: string[] = Array.from(
  new Set(mockProducts.map((product) => product.category)),
);

export function getProductById(productId: string): Product | undefined {
  return mockProducts.find((product) => product.productId === productId);
}

export function getProductsByCategory(category: string): Product[] {
  return mockProducts.filter((product) => product.category === category);
}
