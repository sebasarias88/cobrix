// Generates PWA icons from the Cobrix mark. Run with: yarn icons
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const mark = (bg, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" ${bg === "rounded" ? 'rx="14"' : ""} fill="#0b1622"/>
<g transform="translate(${pad} ${pad}) scale(${(64 - pad * 2) / 64})">
<path d="M45 19.5A18 18 0 1 0 45 44.5" fill="none" stroke="#2ec4a6" stroke-width="6" stroke-linecap="round"/>
<circle cx="45" cy="19.5" r="3.2" fill="#0b1622" stroke="#2ec4a6" stroke-width="2.4"/>
<circle cx="14" cy="32" r="4" fill="#e6edf3"/>
<circle cx="45" cy="44.5" r="5.6" fill="#2ec4a6"/>
<circle cx="45" cy="44.5" r="2.2" fill="#0b1622"/>
</g></svg>`;

mkdirSync("public/icons", { recursive: true });
const jobs = [
  ["public/icons/icon-192.png", 192, mark("rounded", 2)],
  ["public/icons/icon-512.png", 512, mark("rounded", 2)],
  ["public/icons/maskable-512.png", 512, mark("square", 12)],
  ["public/icons/apple-touch-icon.png", 180, mark("square", 8)],
  ["public/icons/badge-96.png", 96, mark("square", 4)],
  ["src/app/icon.png", 64, mark("rounded", 2)],
];
for (const [file, size, svg] of jobs) {
  await sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(file);
  console.log("✓", file);
}
