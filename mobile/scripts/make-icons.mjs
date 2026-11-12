// Draws the app icons (run once: node scripts/make-icons.mjs) with the server's SVG renderer.
// icon.png 1024 (full square), android-icon-foreground.png (pin only, in the adaptive-icon safe zone),
// android-icon-background.png (gradient), android-icon-monochrome.png, splash-icon.png.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../server/package.json', import.meta.url));
const { Resvg } = require('@resvg/resvg-js');
const out = (name, svg, size) => fs.writeFileSync(new URL(`../assets/${name}`, import.meta.url), new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());

const bg = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4C86FF"/><stop offset="0.55" stop-color="#1A56F0"/><stop offset="1" stop-color="#0E36C9"/></linearGradient>
  <radialGradient id="glow" cx="0.3" cy="0.2" r="0.8"><stop offset="0" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
  <rect width="1024" height="1024" fill="url(#g)"/><rect width="1024" height="1024" fill="url(#glow)"/>
  <g stroke="#ffffff" stroke-opacity="0.12" stroke-width="10" fill="none"><path d="M-40 700 C 220 600, 380 820, 640 700 S 980 560, 1080 640"/><path d="M-40 300 C 260 380, 420 180, 700 280 S 960 420, 1080 330"/><path d="M300 -40 L 380 1080"/><path d="M760 -40 L 680 1080"/></g>`;
// a map pin with a pulse ring and a small shop-front dot inside
const pin = (color = '#ffffff', inner = '#1A56F0') => `
  <ellipse cx="512" cy="800" rx="150" ry="34" fill="#000" fill-opacity="0.18"/>
  <circle cx="512" cy="430" r="250" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="18"/>
  <path d="M512 180c-118 0-214 94-214 210 0 156 214 390 214 390s214-234 214-390c0-116-96-210-214-210z" fill="${color}"/>
  <circle cx="512" cy="392" r="92" fill="${inner}"/>
  <circle cx="512" cy="392" r="38" fill="#F59E0B"/>`;

out('icon.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg}${pin()}</svg>`, 1024);
out('android-icon-background.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg}</svg>`, 1024);
// adaptive foreground: shrunk into the middle 66% (the safe zone launchers never crop)
out('android-icon-foreground.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g transform="translate(174 174) scale(0.66)">${pin()}</g></svg>`, 1024);
out('android-icon-monochrome.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g transform="translate(174 174) scale(0.66)">${pin('#ffffff', '#000000')}</g></svg>`, 1024);
out('splash-icon.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="230" fill="#1A56F0"/>${bg.replace('<rect width="1024" height="1024" fill="url(#g)"/>', '<rect width="1024" height="1024" rx="230" fill="url(#g)"/>').replace('<rect width="1024" height="1024" fill="url(#glow)"/>', '<rect width="1024" height="1024" rx="230" fill="url(#glow)"/>')}${pin()}</svg>`, 512);
// a small copy for the websites' "get the app" sections
const web = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><clipPath id="r"><rect width="1024" height="1024" rx="230"/></clipPath><g clip-path="url(#r)">${bg}${pin()}</g></svg>`, { fitTo: { mode: 'width', value: 256 } }).render().asPng();
for (const p of ['../../mapsite/public/app-qr-icon.png', '../../dashboard/public/app-qr-icon.png']) fs.writeFileSync(new URL(p, import.meta.url), web);
console.log('icons ok');
