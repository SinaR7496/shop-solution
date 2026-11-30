/**
 * Fonts shared by homepage showcase components (HeroBanner, PromoCards).
 * next/font self-hosts them at build time; the browser makes no Google request.
 */
import { Inter } from "next/font/google";

export const showcaseSans = Inter({ subsets: ["latin"], display: "swap" });
