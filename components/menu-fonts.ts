import { Barlow_Condensed, Inter } from "next/font/google";

// Fontes do cardápio do cliente: títulos condensados em caixa alta e texto em Inter.
// Ficam só na tela do cliente (os painéis seguem com Fraunces e Jakarta).
export const menuHeading = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

export const menuText = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});
