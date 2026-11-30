// ==========================================
// HOMEPAGE PHOTOGRAPHY
// ==========================================
// Real photographs from Unsplash, used under the Unsplash License.
// Sources, photographers and licence checks: src/assets/photos/CREDITS.md

import heroFans768 from "../../assets/photos/hero-server-fans-768.webp";
import heroFans1280 from "../../assets/photos/hero-server-fans-1280.webp";
import heroFans1280Jpg from "../../assets/photos/hero-server-fans-1280.jpg";
import heroFans1920 from "../../assets/photos/hero-server-fans-1920.webp";
import uptime720 from "../../assets/photos/uptime-taylor-vick-720.webp";
import uptime1200 from "../../assets/photos/uptime-taylor-vick-1200.webp";
import uptime1200Jpg from "../../assets/photos/uptime-taylor-vick-1200.jpg";
import ssl720 from "../../assets/photos/ssl-sasun-bughdaryan-720.webp";
import ssl1200 from "../../assets/photos/ssl-sasun-bughdaryan-1200.webp";
import ssl1200Jpg from "../../assets/photos/ssl-sasun-bughdaryan-1200.jpg";
import analytics720 from "../../assets/photos/analytics-carlos-muza-720.webp";
import analytics1200 from "../../assets/photos/analytics-carlos-muza-1200.webp";
import analytics1200Jpg from "../../assets/photos/analytics-carlos-muza-1200.jpg";

export const HERO_PHOTO = {
  webpSrcSet: `${heroFans768} 768w, ${heroFans1280} 1280w, ${heroFans1920} 1920w`,
  fallback: heroFans1280Jpg,
  width: 1920,
  height: 1080,
  credit: { name: "Winston Chen", url: "https://unsplash.com/@winstonchen" },
};

export const FEATURE_PHOTOS = {
  uptime: {
    webpSrcSet: `${uptime720} 720w, ${uptime1200} 1200w`,
    fallback: uptime1200Jpg,
    alt: "Server racks in a data center with network cables and status lights",
    credit: { name: "Taylor Vick", url: "https://unsplash.com/@tvick" },
  },
  ssl: {
    webpSrcSet: `${ssl720} 720w, ${ssl1200} 1200w`,
    fallback: ssl1200Jpg,
    alt: "A locked padlock resting on a computer keyboard",
    credit: { name: "Sasun Bughdaryan", url: "https://unsplash.com/@sasun1990" },
  },
  analytics: {
    webpSrcSet: `${analytics720} 720w, ${analytics1200} 1200w`,
    fallback: analytics1200Jpg,
    alt: "A laptop on a glass desk showing a website analytics dashboard",
    credit: { name: "Carlos Muza", url: "https://unsplash.com/@kmuza" },
  },
};
