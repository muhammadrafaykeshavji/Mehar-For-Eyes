const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "";

export const siteConfig = {
  name: "Mehar for Eyes",
  description:
    "Eyeglass frames, prescription lenses, sunglasses, and kids eyewear at Mehar for Eyes. Fitted in person or ordered over WhatsApp.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  whatsappNumber,
  phone: whatsappNumber ? "+" + whatsappNumber : "",
  address: {
    street: "Soldier Bazar No. 2",
    locality: "Karachi",
    region: "Sindh",
    country: "PK",
  },
  hours: "Mon–Sat, 11:00 AM – 9:00 PM",
};

