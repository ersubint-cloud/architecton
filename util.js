// Small shared helpers: escaping, formatting, dates (India time), image compression.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);

const TZ = 330; // India, UTC+5:30
export function today() { return ymd(new Date(Date.now() + TZ * 60000)); }
export function ymd(d) { return d.toISOString().slice(0, 10); }
export function addDays(dateStr, n) { const d = new Date(dateStr + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ymd(d); }
export function daysBetween(a, b) { return Math.round((new Date(b + "T00:00:00Z") - new Date(a + "T00:00:00Z")) / 86400000); }
export function fmtDate(s, opts = { day: "numeric", month: "short", year: "numeric" }) {
  if (!s) return "–";
  return new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
}
export function fmtDay(s) { return fmtDate(s, { weekday: "short", day: "numeric", month: "short" }); }
export function monthLabel(ym) { return new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }); }
// Indian rupees with lakh/crore grouping: ₹ 48,50,000
export function fmtINR(n, dec = 0) {
  if (n == null || n === "" || isNaN(n)) return "–";
  return "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
// Short form for big figures: ₹48.5 L, ₹1.25 Cr
export function fmtINRShort(n) {
  if (n == null || n === "" || isNaN(n)) return "–";
  const v = Number(n);
  if (Math.abs(v) >= 1e7) return "₹" + (v / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 2 }) + " Cr";
  if (Math.abs(v) >= 1e5) return "₹" + (v / 1e5).toLocaleString("en-IN", { maximumFractionDigits: 2 }) + " L";
  return fmtINR(v);
}
export function fmtNum(n, dec = 0) { return Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
export function timeAgo(ms) {
  if (!ms) return "";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago";
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Resize and compress a photo in the browser so it fits comfortably in a Firestore document.
export function compressImage(file, maxDim, quality = 0.72, maxBytes = 700000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width: w, height: h } = img;
      const k = Math.min(1, maxDim / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
      let q = quality, out = c.toDataURL("image/jpeg", q);
      while (out.length * 0.75 > maxBytes && q > 0.35) { q -= 0.08; out = c.toDataURL("image/jpeg", q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image")); };
    img.src = url;
  });
}

// Placeholder artwork for demo data (tiny SVGs, no external images).
export function demoArt(seed, kind = "build") {
  const pals = [["#2b3440", "#b08d57"], ["#33414f", "#d4b483"], ["#3c4a3e", "#c9a66b"], ["#4a3b35", "#e0b07a"], ["#24323f", "#8fb3c9"], ["#3d3a4b", "#c7a8d9"]];
  const [a, b] = pals[seed % pals.length];
  let shapes;
  if (kind === "interior") {
    shapes = `<rect x="0" y="230" width="640" height="130" fill="${b}" opacity=".35"/><rect x="70" y="150" width="210" height="110" rx="14" fill="${b}" opacity=".85"/><rect x="60" y="230" width="230" height="45" rx="10" fill="${b}"/><rect x="380" y="70" width="170" height="120" fill="#fff" opacity=".18"/><circle cx="465" cy="250" r="34" fill="#fff" opacity=".25"/><rect x="455" y="250" width="20" height="70" fill="#fff" opacity=".25"/><line x1="420" y1="0" x2="420" y2="45" stroke="#fff" stroke-width="3" opacity=".4"/><circle cx="420" cy="55" r="12" fill="${b}"/>`;
  } else if (kind === "house") {
    const w = 300 + (seed % 3) * 30, x = 320 - w / 2;
    shapes = `<rect x="0" y="300" width="640" height="60" fill="#000" opacity=".28"/><rect x="${x}" y="190" width="${w}" height="112" fill="${b}" opacity=".9"/><rect x="${x + 40}" y="96" width="${w * 0.62}" height="94" fill="${b}" opacity=".75"/><path d="M${x - 18} 192 L${x + w + 18} 192 L${x + w + 18} 178 L${x - 18} 178Z" fill="#fff" opacity=".35"/><path d="M${x + 22} 98 L${x + 40 + w * 0.62 + 18} 98 L${x + 40 + w * 0.62 + 18} 84 L${x + 22} 84Z" fill="#fff" opacity=".35"/><rect x="${x + 30}" y="225" width="58" height="48" fill="#11161c" opacity=".55"/><rect x="${x + w - 110}" y="215" width="44" height="87" fill="#11161c" opacity=".6"/><rect x="${x + 70}" y="122" width="70" height="44" fill="#11161c" opacity=".5"/><rect x="${x + 160}" y="122" width="40" height="44" fill="#fff" opacity=".2"/><circle cx="${x - 60}" cy="250" r="34" fill="#4c7a52" opacity=".7"/><rect x="${x - 63}" y="270" width="6" height="32" fill="#2b2b2b"/>`;
  } else {
    const blocks = [0, 1, 2, 3, 4].map((i) => { const hh = 90 + ((seed * 37 + i * 53) % 150); return `<rect x="${60 + i * 105}" y="${320 - hh}" width="85" height="${hh}" fill="${b}" opacity="${0.45 + i * 0.1}"/>`; }).join("");
    shapes = `${blocks}<rect x="0" y="318" width="640" height="42" fill="#000" opacity=".25"/><line x1="560" y1="40" x2="560" y2="320" stroke="${b}" stroke-width="6"/><line x1="470" y1="48" x2="600" y2="48" stroke="${b}" stroke-width="6"/><line x1="490" y1="48" x2="490" y2="110" stroke="#fff" stroke-width="2" opacity=".6"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="#11161c"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/>${shapes}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
