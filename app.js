import { firebaseConfig, company, threeD, trades, projectTypes, projectStatuses, houseMilestones, housePayments } from "./config.js";
import { LocalStore, FirebaseStore } from "./store.js";
import { esc, $, today, addDays, daysBetween, fmtDate, fmtDay, monthLabel, fmtINR, fmtINRShort, fmtNum, timeAgo, clamp, compressImage } from "./util.js";

const store = firebaseConfig ? new FirebaseStore(firebaseConfig) : new LocalStore();
const st = {
  me: null, role: "guest", view: "home", params: {}, projects: [], showcase: [], designs: [], quotes: [], workers: [],
  proj: { id: null, reports: [], photos: [], att: null, attDate: today(), unsub: [] }, tab: "overview", ready: false
};

/* ----------------------------------------------------------------------- */
/*  Small UI helpers                                                       */
/* ----------------------------------------------------------------------- */
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2600); }
async function run(fn, ok) { try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { console.error(e); toast(e.code === "permission-denied" ? "You don't have access to do that" : "Something went wrong – try again"); } }
const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const statusPill = (s) => `<span class="pill ${s === "In progress" ? "info" : s === "Completed" ? "ok" : s === "On hold" ? "warn" : "gold"}">${esc(s || "Planning")}</span>`;
const isOwner = () => st.role === "owner";
const isEng = () => st.role === "engineer";
const isClient = () => st.role === "client";
const canSite = (p) => isOwner() || (isEng() && (p.engineerUids || []).includes(store.uid));
const seesMoney = () => isOwner() || isClient();
const projById = (id) => st.projects.find((p) => p.id === id);
const imgTag = (src, alt = "", cls = "") => src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : `<div class="ph ${cls}"></div>`;

const ICON = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  build: '<path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"/>',
  sofa: '<path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2"/>',
  quote: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6"/>',
  inbox: '<path d="M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  site: '<path d="M2 20h20M6 20V10l6-6 6 6v10M12 4v16"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  cube: '<path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>'
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

// Generic form dialog. fields: {name,label,type,value,options,required,placeholder,max,min,step,rows}
function dialog({ title, text = "", fields = [], ok = "OK", cancel = "Cancel", danger = false, html = "" }) {
  return new Promise((resolve) => {
    const dlg = $("#dlg"), f = $("#dlgForm");
    const fld = (x) => {
      const v = x.value ?? "", req = x.required ? "required" : "", ph = x.placeholder ? `placeholder="${esc(x.placeholder)}"` : "";
      if (x.type === "select") return `<label class="f">${esc(x.label)}</label><select name="${x.name}" ${req}>${x.options.map((o) => { const [ov, ot] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(v) ? "selected" : ""}>${esc(ot)}</option>`; }).join("")}</select>`;
      if (x.type === "textarea") return `<label class="f">${esc(x.label)}</label><textarea name="${x.name}" rows="${x.rows || 3}" ${req} ${ph} ${x.max ? `maxlength="${x.max}"` : ""}>${esc(v)}</textarea>`;
      if (x.type === "checkbox") return `<label class="chk"><input type="checkbox" name="${x.name}" ${v ? "checked" : ""}> ${esc(x.label)}</label>`;
      if (x.type === "checks") return `<label class="f">${esc(x.label)}</label>${x.options.map(([ov, ot]) => `<label class="chk"><input type="checkbox" name="${x.name}" value="${esc(ov)}" ${(v || []).includes(ov) ? "checked" : ""}> ${esc(ot)}</label>`).join("") || '<div class="muted">None yet</div>'}`;
      return `<label class="f">${esc(x.label)}</label><input name="${x.name}" type="${x.type || "text"}" value="${esc(v)}" ${req} ${ph} ${x.max ? `maxlength="${x.max}"` : ""} ${x.min != null ? `min="${x.min}"` : ""} ${x.maxv != null ? `max="${x.maxv}"` : ""} ${x.step ? `step="${x.step}"` : ""}>`;
    };
    f.innerHTML = `<h3>${esc(title)}</h3>${text ? `<p class="d">${esc(text)}</p>` : ""}${html}${fields.map(fld).join("")}
      <div class="dlg-acts">${cancel ? `<button type="button" class="btn" value="cancel" data-x>${esc(cancel)}</button>` : ""}<button class="btn ${danger ? "danger" : "pri"}" value="ok">${esc(ok)}</button></div>`;
    const done = (v) => { dlg.close(); resolve(v); };
    f.querySelector("[data-x]")?.addEventListener("click", () => done(null));
    f.onsubmit = (e) => {
      e.preventDefault();
      if (!fields.length) return done(true);
      const out = {};
      for (const x of fields) {
        if (x.type === "checkbox") out[x.name] = f.elements[x.name].checked;
        else if (x.type === "checks") out[x.name] = [...f.querySelectorAll(`input[name="${x.name}"]:checked`)].map((i) => i.value);
        else out[x.name] = f.elements[x.name].value.trim();
      }
      done(out);
    };
    dlg.oncancel = () => resolve(null);
    dlg.showModal();
  });
}
const confirmDlg = (title, text, ok = "Delete") => dialog({ title, text, ok, danger: true });

/* ----------------------------------------------------------------------- */
/*  Navigation                                                             */
/* ----------------------------------------------------------------------- */
const NAVS = {
  guest: [["home", "Home", "home"], ["showcase", "Projects", "build"], ["designs", "Interiors", "sofa"], ["studio", "3D Design", "cube"], ["quote", "Quote", "quote"]],
  pending: [["home", "Home", "home"], ["showcase", "Projects", "build"], ["designs", "Interiors", "sofa"], ["studio", "3D Design", "cube"], ["account", "Account", "user"]],
  client: [["home", "My project", "home"], ["updates", "Updates", "camera"], ["designs", "Interiors", "sofa"], ["account", "Account", "user"]],
  engineer: [["home", "Today", "home"], ["sites", "Sites", "site"], ["labour", "Labour", "people"], ["account", "Account", "user"]],
  owner: [["home", "Dashboard", "chart"], ["sites", "Projects", "build"], ["labour", "Labour", "people"], ["requests", "Requests", "inbox"], ["more", "More", "more"]]
};
function go(view, params = {}) { st.view = view; st.params = params; if (view !== "project") closeProject(); window.scrollTo(0, 0); render(); }
function renderNav() {
  const nav = $("#nav"); const items = NAVS[st.role] || NAVS.guest;
  const newQ = st.quotes.filter((q) => q.status === "New").length;
  const cur = st.view === "project" ? (isClient() ? (["reports", "photos"].includes(st.tab) ? "updates" : "home") : "sites") : st.view === "showcaseItem" ? "showcase" : (["users", "publicPreview"].includes(st.view) || (isOwner() && ["studio", "designs"].includes(st.view))) ? "more" : (st.view === "account" && isOwner()) ? "more" : st.view;
  nav.innerHTML = items.map(([v, label, ic]) => `<button data-v="${v}" class="${cur === v ? "on" : ""}">${svg(ic)}${esc(label)}${v === "requests" && newQ ? `<span class="badge">${newQ}</span>` : ""}</button>`).join("");
  nav.hidden = false;
}

/* ----------------------------------------------------------------------- */
/*  Guest: public pages                                                    */
/* ----------------------------------------------------------------------- */
function viewGuestHome() {
  const ongoing = st.showcase.filter((s) => s.status !== "Completed");
  let h = `<div class="hero"><img class="hlogo" src="logo.png" alt=""><div class="kick">${esc(company.tagline.toUpperCase())}</div><h1>${esc(company.name)}</h1><p>${esc(company.about)}</p>
    <div class="acts" style="position:relative;z-index:1"><button class="btn gold" data-v="quote">Request a quotation</button><a class="btn" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.35)" href="https://wa.me/${esc(company.whatsapp)}" target="_blank" rel="noopener">WhatsApp us</a></div>
    <div class="stats"><div><b>${ongoing.length}</b><span>Ongoing projects</span></div><div><b>${interiors().length}</b><span>Interior designs</span></div><div><b>${st.showcase.filter((s) => s.status === "Completed").length}</b><span>Completed</span></div></div></div>`;
  if (st.role === "pending") h = `<div class="msg warn" style="margin:0 0 12px">Your account is waiting for approval. Architecton will give you access to your project shortly.</div>` + h;
  h += `<div class="sec">Ongoing projects<span class="sp"></span><a data-v="showcase">See all</a></div>`;
  h += ongoing.length ? `<div class="tiles">${ongoing.slice(0, 4).map(showTile).join("")}</div>` : `<div class="card empty">Projects will appear here soon.</div>`;
  h += `<div class="sec">Interior designs<span class="sp"></span><a data-v="designs">See all</a></div>`;
  h += interiors().length ? `<div class="tiles">${interiors().slice(0, 4).map(designTile).join("")}</div>` : `<div class="card empty">Designs coming soon.</div>`;
  h += `<div class="sec">3D design service<span class="sp"></span><a data-v="studio">Open</a></div>
    <div class="card row" style="cursor:pointer" data-v2="studio"><div style="color:var(--gold)">${svg("cube").replace("<svg", '<svg width="40" height="40"')}</div><div class="grow"><b>Need 3D views of your house?</b><div class="muted small">Exterior elevations, interiors, floor plans and walkthroughs – for clients anywhere, delivered online.</div></div><span>›</span></div>`;
  h += `<div class="sec">Contact</div><div class="card"><div class="row"><div class="grow"><b>${esc(company.name)}</b><div class="muted">${esc(company.address)}</div><div class="muted">${esc(company.phoneDisplay)} · ${esc(company.email)}</div><div class="muted"><a href="${esc(company.website)}" target="_blank" rel="noopener" style="color:var(--gold)">${esc(company.website.replace(/^https?:\/\//, ""))}</a></div></div></div>
    <div class="acts"><a class="btn pri" href="tel:${esc(company.phone)}">Call</a><a class="btn wa" href="https://wa.me/${esc(company.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn" href="mailto:${esc(company.email)}">Email</a></div></div>`;
  return h;
}
const showTile = (s) => `<div class="tile" data-show="${esc(s.id)}">${imgTag(s.cover, s.name)}<div class="tb"><div class="tt">${esc(s.name)}</div><div class="ts">${esc(s.location)}</div><div class="prog"><i style="width:${clamp(+s.progress || 0, 0, 100)}%"></i></div><div class="ts">${+s.progress || 0}% complete · ${esc(s.status)}</div></div></div>`;
const interiors = () => st.designs.filter((d) => d.cat !== "3d");
const renders = () => st.designs.filter((d) => d.cat === "3d");
const designTile = (d) => `<div class="tile" data-design="${esc(d.id)}">${d.cat === "3d" ? '<span class="badge3d">3D</span>' : ""}${imgTag(d.thumb || d.image, d.title)}<div class="tb"><div class="tt">${esc(d.title)}</div><div class="ts">${esc(d.room)} · ${esc(d.style)}</div></div></div>`;

function viewShowcase() {
  const f = st.params.f || "Ongoing";
  const list = st.showcase.filter((s) => f === "All" || (f === "Completed" ? s.status === "Completed" : s.status !== "Completed"));
  return `<h2>Our projects</h2><div class="tabs">${["Ongoing", "Completed", "All"].map((x) => `<button data-sf="${x}" class="${x === f ? "on" : ""}">${x}</button>`).join("")}</div>
    ${list.length ? `<div class="tiles">${list.map(showTile).join("")}</div>` : `<div class="card empty">No ${f.toLowerCase()} projects to show yet.</div>`}`;
}
function viewShowcaseItem() {
  const s = st.showcase.find((x) => x.id === st.params.id); if (!s) return `<button class="back" data-v="showcase">‹ Projects</button><div class="card empty">Project not found.</div>`;
  return `<button class="back" data-v="showcase">‹ Projects</button>${imgTag(s.cover, s.name, "cover")}
    <div class="card"><div class="row top"><div class="grow"><h2 style="margin:0">${esc(s.name)}</h2><div class="muted">${[s.location, s.type, s.builtUp && fmtNum(s.builtUp) + " sq ft", s.floors].filter(Boolean).map(esc).join(" · ")}</div></div>${statusPill(s.status)}</div>
    <div class="prog" style="margin-top:12px"><i style="width:${clamp(+s.progress || 0, 0, 100)}%"></i></div><div class="muted" style="margin-top:4px">${+s.progress || 0}% complete${s.endDate ? ` · target ${esc(fmtDate(s.endDate, { month: "short", year: "numeric" }))}` : ""}</div>
    ${s.summary ? `<p>${esc(s.summary)}</p>` : ""}</div>
    ${(s.gallery || []).length ? `<div class="sec">Site photos</div><div class="gal">${s.gallery.map((g, i) => `<figure data-pubimg="${i}"><img src="${esc(g)}" alt="Site photo ${i + 1}" loading="lazy"></figure>`).join("")}</div>` : ""}
    <div class="card" style="margin-top:14px"><b>Planning something similar?</b><div class="muted">Tell us about your project and we will send a quotation.</div><div class="acts"><button class="btn gold" data-v="quote">Request a quotation</button></div></div>`;
}
function viewDesigns() {
  const rooms = ["All", ...new Set(interiors().map((d) => d.room).filter(Boolean))];
  const f = st.params.room || "All";
  const list = interiors().filter((d) => f === "All" || d.room === f);
  let h = `<h2>Interior designs<span class="sp"></span>${isOwner() ? '<button class="btn sm pri" id="addDesign">+ Add design</button>' : ""}</h2>`;
  if (rooms.length > 2) h += `<div class="tabs">${rooms.map((r) => `<button data-room="${esc(r)}" class="${r === f ? "on" : ""}">${esc(r)}</button>`).join("")}</div>`;
  h += list.length ? `<div class="tiles">${list.map(designTile).join("")}</div>` : `<div class="card empty">No designs yet.</div>`;
  if (!isOwner()) h += `<div class="card" style="margin-top:14px"><b>Like a style?</b><div class="muted">We can design and fit out your space in the same look.</div><div class="acts"><button class="btn gold" data-v="quote">Request a quotation</button></div></div>`;
  return h;
}
async function openDesign(id) {
  const d = st.designs.find((x) => x.id === id); if (!d) return;
  const v = $("#viewer"); v.querySelector("img").src = d.image || d.thumb; v.querySelector("img").alt = d.title;
  v.querySelector(".vb").innerHTML = `<b>${esc(d.title)}</b><div class="muted">${esc(d.room)} · ${esc(d.style)}</div>${d.description ? `<p style="margin:8px 0 0">${esc(d.description)}</p>` : ""}
    <div class="acts">${d.video ? `<a class="btn sm pri" href="${esc(d.video)}" target="_blank" rel="noopener">▶ Watch video</a>` : ""}${isOwner() ? `<button class="btn sm" data-dedit="${esc(id)}">Edit</button><button class="btn sm danger" data-ddel="${esc(id)}">Delete</button>` : (d.cat === "3d" ? `<button class="btn sm gold" data-v="studio" data-vc="1">Request a 3D design</button>` : `<button class="btn sm gold" data-quotefor="${esc(d.title)}">Get a quote for this look</button>`)}<button class="btn sm" data-vclose>Close</button></div>`;
  v.showModal();
}
async function editDesign(id, cat) {
  const d = id ? st.designs.find((x) => x.id === id) : { cat: cat || "interior" };
  const is3d = d.cat === "3d";
  const v = await dialog({ title: id ? "Edit design" : (is3d ? "Add 3D work" : "Add interior design"), html: id ? "" : `<label class="f">Photo</label><input type="file" name="img" accept="image/*" required>`,
    fields: [{ name: "title", label: "Title", value: d.title, required: true, max: 60 }, { name: "room", label: is3d ? "Type" : "Room", value: d.room, placeholder: is3d ? "e.g. Exterior 3D elevation" : "e.g. Living room", max: 30 }, { name: "style", label: is3d ? "Client / location (optional)" : "Style", value: d.style, placeholder: is3d ? "e.g. Nagercoil" : "e.g. Modern", max: 30 }, { name: "description", label: "Description", type: "textarea", value: d.description, max: 400 }, ...(is3d ? [{ name: "video", label: "Walkthrough video link (optional, e.g. YouTube)", type: "url", value: d.video, max: 200 }] : [])], ok: "Save" });
  if (!v) return;
  const patch = { ...v, id, cat: d.cat || "interior" };
  if (patch.video && !/^https:\/\//.test(patch.video)) return toast("Video link must start with https://");
  if (!id) {
    const file = $("#dlgForm").elements.img?.files?.[0]; if (!file) return toast("Choose a photo");
    patch.image = await compressImage(file, 1400, 0.75, 650000); patch.thumb = await compressImage(file, 480, 0.65, 90000);
  }
  await run(() => store.saveDesign(patch), "Design saved");
}

function viewQuote() {
  const pre = st.params.service || "";
  return `<h2>Request a quotation</h2><div class="card"><p class="muted" style="margin-top:0">Tell us about your house or interior project. We usually reply within one working day.</p>
    <form id="quoteForm">
      <label class="f">Your name</label><input name="name" required maxlength="60" value="${esc(st.me?.name || "")}">
      <div class="grid2"><div><label class="f">Mobile</label><input name="phone" type="tel" required maxlength="20" placeholder="+91 98xxx xxxxx" value="${esc(st.me?.phone || "")}"></div><div><label class="f">Email</label><input name="email" type="email" maxlength="80" value="${esc(st.me?.email || "")}"></div></div>
      <label class="f">Service</label><select name="service">${company.services.map((s) => `<option ${s === pre || (pre && s === "Interior design" && pre.startsWith("Design:")) ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <label class="f">Location</label><input name="location" maxlength="60" placeholder="Place, district">
      <div class="grid2"><div><label class="f">Plot size</label><input name="plot" maxlength="30" placeholder="e.g. 5 cents / 2400 sq ft"></div><div><label class="f">Built-up area</label><input name="builtUp" maxlength="30" placeholder="e.g. 1800 sq ft"></div></div>
      <div class="grid2"><div><label class="f">Floors</label><select name="floors"><option value="">Not sure</option><option>Ground only</option><option>G+1</option><option>G+2</option><option>G+3 or more</option></select></div>
      <div><label class="f">Budget</label><select name="budget"><option value="">Prefer not to say</option><option>Under ₹25 lakh</option><option>₹25–50 lakh</option><option>₹50 lakh – 1 crore</option><option>₹1–2 crore</option><option>Above ₹2 crore</option></select></div></div>
      <label class="chk"><input type="checkbox" name="hasPlan" value="Yes"> I already have an approved building plan</label>
      <label class="f">Project details</label><textarea name="message" rows="4" maxlength="1000" required placeholder="e.g. 4 BHK house with car porch, modern elevation">${pre.startsWith("Design:") ? esc("I like the design \"" + pre.slice(7) + "\". ") : ""}</textarea>
      <div class="acts"><button class="btn gold block">Send request</button></div>
    </form></div>`;
}
async function submitQuote(form) {
  const q = Object.fromEntries(new FormData(form).entries());
  q.hasPlan = q.hasPlan ? "Yes" : "No";
  for (const k in q) q[k] = String(q[k]).trim().slice(0, 1000);
  if (!q.name || !q.phone || !q.message) return toast("Please fill in name, mobile and details");
  const btn = form.querySelector("button"); btn.disabled = true;
  const ok = await run(() => store.submitQuote(q).then(() => true));
  btn.disabled = false;
  if (ok) { $("#view").innerHTML = `<div class="card" style="text-align:center;padding:30px 18px"><div style="font-size:40px">✓</div><h2 style="justify-content:center">Request sent</h2><p class="muted">Thank you, ${esc(q.name)}. Our team will contact you on ${esc(q.phone)}.</p><div class="acts" style="justify-content:center"><button class="btn" data-v="home">Back to home</button></div></div>`; }
}


/* ----------------------------------------------------------------------- */
/*  3D design studio (freelance service)                                   */
/* ----------------------------------------------------------------------- */
function viewStudio() {
  const works = renders();
  let h = `<div class="hero"><img class="hlogo" src="logo.png" alt=""><div class="kick">ARCHITECTON 3D STUDIO</div><h1>See your home before it is built</h1><p>${esc(threeD.intro)}</p>
    <div class="acts" style="position:relative;z-index:1"><button class="btn gold" id="go3dForm">Request a 3D design</button><a class="btn" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.35)" target="_blank" rel="noopener" href="https://wa.me/${esc(company.whatsapp)}?text=${encodeURIComponent("Hello Architecton, I would like a 3D design. I will share my plan here.")}">Send plan on WhatsApp</a></div></div>`;
  if (isOwner()) h += `<div class="acts" style="margin:0 0 6px"><button class="btn sm pri" id="add3d">+ Add 3D work to portfolio</button></div>`;
  h += `<div class="sec">What we make</div><div class="svc">${threeD.services.map(([t, d]) => `<div class="card"><b>${esc(t)}</b><p>${esc(d)}</p><button class="btn sm" data-3d="${esc(t)}">Request this</button></div>`).join("")}</div>`;
  h += `<div class="sec">How it works</div><div class="card"><ol class="steps">${threeD.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>`;
  h += `<div class="sec">Portfolio</div>` + (works.length ? `<div class="tiles">${works.map(designTile).join("")}</div>` : `<div class="card empty">Portfolio coming soon.</div>`);
  const pre = st.params.svc || threeD.services[0][0];
  h += `<div class="sec" id="form3d">Request a 3D design</div><div class="card"><form id="form3dEl">
      <label class="f">Your name</label><input name="name" required maxlength="60" value="${esc(st.me?.name || "")}">
      <div class="grid2"><div><label class="f">Mobile / WhatsApp</label><input name="phone" type="tel" required maxlength="20" placeholder="+91 98xxx xxxxx" value="${esc(st.me?.phone || "")}"></div><div><label class="f">Email</label><input name="email" type="email" maxlength="80" value="${esc(st.me?.email || "")}"></div></div>
      <label class="f">What do you need?</label><select name="service">${threeD.services.map(([t]) => `<option ${t === pre ? "selected" : ""}>${esc(t)}</option>`).join("")}<option>More than one of these</option></select>
      <div class="grid2"><div><label class="f">Built-up area / rooms</label><input name="builtUp" maxlength="40" placeholder="e.g. 1800 sq ft, 3 BHK"></div><div><label class="f">Needed by</label><input name="deadline" type="date" min="${today()}"></div></div>
      <label class="f">Location</label><input name="location" maxlength="60" placeholder="City / country">
      <label class="chk"><input type="checkbox" name="hasPlan" value="Yes"> I have a plan or drawing to share</label>
      <label class="f">Details</label><textarea name="message" rows="4" required maxlength="1000" placeholder="Style you like, number of views, any reference"></textarea>
      <div class="acts"><button class="btn gold block">Send request</button></div>
      <p class="muted small" style="margin:8px 0 0">After sending, share your plan or photos on WhatsApp: ${esc(company.phoneDisplay)}</p></form></div>`;
  return h;
}
async function submit3d(form) {
  const q = Object.fromEntries(new FormData(form).entries());
  q.hasPlan = q.hasPlan ? "Yes" : "No";
  for (const k in q) q[k] = String(q[k]).trim().slice(0, 1000);
  if (!q.name || !q.phone || !q.message) return toast("Please fill in name, mobile and details");
  q.kind = "3d"; q.service = "3D: " + q.service;
  const btn = form.querySelector("button"); btn.disabled = true;
  const ok = await run(() => store.submitQuote(q).then(() => true)); btn.disabled = false;
  if (ok) $("#view").innerHTML = `<div class="card" style="text-align:center;padding:30px 18px"><div style="font-size:40px">✓</div><h2 style="justify-content:center">3D request sent</h2><p class="muted">Thank you, ${esc(q.name)}. Please send your plan or photos on WhatsApp so we can quote quickly.</p><div class="acts" style="justify-content:center"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${esc(company.whatsapp)}?text=${encodeURIComponent(`Hello Architecton, I sent a 3D design request (${q.service.slice(4)}). Sharing my plan here.`)}">Send plan on WhatsApp</a><button class="btn" data-v="studio">Back</button></div></div>`;
}

/* ----------------------------------------------------------------------- */
/*  Sign in (Firebase)                                                     */
/* ----------------------------------------------------------------------- */
const AUTH_ERR = { "auth/invalid-credential": "Wrong email or password.", "auth/wrong-password": "Wrong email or password.", "auth/user-not-found": "No account with this email.", "auth/invalid-email": "That email address doesn't look right.", "auth/email-already-in-use": "An account with this email already exists – sign in instead.", "auth/weak-password": "Password must be at least 6 characters.", "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.", "auth/network-request-failed": "No internet connection." };
function viewSignin() {
  if (store.kind === "demo") return `<div class="card"><h2>Sign in</h2><p class="muted">This is the demo. Use <b>View as</b> in the yellow bar to switch between Owner, Site engineer, Client and Guest.</p><button class="btn" data-v="home">Back</button></div>`;
  const mode = st.params.mode || "in", err = st.params.err || "", info = st.params.info || "";
  return `<div class="card"><h2>${mode === "up" ? "Create an account" : "Sign in"}</h2>
    <p class="muted" style="margin-top:0">For Architecton staff and clients. Guests can browse projects and request quotations without an account.</p>
    <div class="seg" style="margin-bottom:6px"><button data-am="in" class="${mode === "in" ? "on" : ""}">Sign in</button><button data-am="up" class="${mode === "up" ? "on" : ""}">Create account</button></div>
    <form id="authForm">
      ${mode === "up" ? `<label class="f">Full name</label><input name="name" required maxlength="60" autocomplete="name"><label class="f">Mobile</label><input name="phone" type="tel" maxlength="20" autocomplete="tel">` : ""}
      <label class="f">Email</label><input name="email" type="email" required autocomplete="email">
      <label class="f">Password</label><input name="pw" type="password" required minlength="6" autocomplete="${mode === "up" ? "new-password" : "current-password"}">
      ${err ? `<div class="msg bad">${esc(err)}</div>` : ""}${info ? `<div class="msg ok">${esc(info)}</div>` : ""}
      <div class="acts"><button class="btn pri block">${mode === "up" ? "Create account" : "Sign in"}</button></div>
      ${mode === "in" ? `<p style="margin:12px 0 0"><a href="#" id="forgot">Forgot password?</a></p>` : `<p class="muted">After you sign up, Architecton approves your account and links it to your project.</p>`}
    </form></div>`;
}
async function submitAuth(form) {
  const mode = st.params.mode || "in"; const btn = form.querySelector("button.pri"); btn.disabled = true; btn.textContent = "Please wait…";
  const email = form.elements.email.value.trim(), pw = form.elements.pw.value;
  try {
    if (mode === "up") await store.signUp(email, pw, form.elements.name.value.trim(), form.elements.phone.value.trim()); else await store.signIn(email, pw);
    location.reload();
  } catch (e) { console.warn(e); go("signin", { mode, err: AUTH_ERR[e.code] || "Couldn't sign in – please try again." }); }
}

/* ----------------------------------------------------------------------- */
/*  Owner dashboard                                                        */
/* ----------------------------------------------------------------------- */
function viewOwnerHome() {
  const active = st.projects.filter((p) => p.status === "In progress");
  const onSite = st.workers.filter((w) => w.active !== false && w.projectId).length;
  const newQ = st.quotes.filter((q) => q.status === "New");
  const value = st.projects.filter((p) => p.status !== "Completed").reduce((a, p) => a + (+p.contractValue || 0), 0);
  let h = `<div class="kpis">
    <div class="kpi"><span>Active projects</span><b>${active.length}</b><small>${st.projects.length} in total</small></div>
    <div class="kpi"><span>Crew allocated</span><b>${onSite}</b><small>of ${st.workers.filter((w) => w.active !== false).length} workers</small></div>
    <div class="kpi"><span>New requests</span><b>${newQ.length}</b><small>${st.quotes.length} total</small></div>
    <div class="kpi"><span>Open contract value</span><b style="font-size:17px">${fmtINRShort(value)}</b><small>projects not completed</small></div></div>`;
  if (newQ.length) h += `<button class="card row" style="width:100%;border:0;text-align:left;font:inherit;background:var(--goldbg);cursor:pointer" data-v="requests"><span class="grow"><b>${newQ.length} new quotation request${newQ.length > 1 ? "s" : ""}</b><span class="muted" style="display:block">Latest: ${esc(newQ[0].name)} – ${esc(newQ[0].service)}</span></span><span>›</span></button>`;
  h += `<div class="sec">Projects<span class="sp"></span><a data-v="sites">Manage</a></div>`;
  h += st.projects.length ? st.projects.filter((p) => p.status !== "Completed").map(projCard).join("") : `<div class="card empty">No projects yet. <button class="btn sm pri" id="newProject">+ New project</button></div>`;
  h += `<div class="sec">Today's attendance</div><div class="card" id="todayAtt"><div class="muted">Loading…</div></div>`;
  return h;
}
async function fillTodayAtt() {
  const box = $("#todayAtt"); if (!box) return;
  const t = today(); const rows = await store.attendanceRange(null, t, t).catch(() => []);
  const sites = st.projects.filter((p) => p.status === "In progress" || st.workers.some((w) => w.projectId === p.id));
  if (!sites.length) { box.innerHTML = `<div class="empty">No active sites.</div>`; return; }
  box.innerHTML = `<ul class="list">${sites.map((p) => {
    const a = rows.find((r) => r.projectId === p.id); const c = countAtt(a?.records);
    const crew = st.workers.filter((w) => w.projectId === p.id && w.active !== false).length;
    return `<li class="click" data-proj="${esc(p.id)}" data-tab="attendance"><div class="nm"><b>${esc(p.name)}</b><small>${a ? `Marked by ${esc(a.byName || "–")}` : `Not marked yet · ${crew} allocated`}</small></div>${a ? `<span class="pill ok">${c.P} P</span>${c.H ? `<span class="pill warn">${c.H} H</span>` : ""}${c.A ? `<span class="pill bad">${c.A} A</span>` : ""}` : '<span class="pill warn">Pending</span>'}</li>`;
  }).join("")}</ul>`;
}
const countAtt = (rec) => { const c = { P: 0, H: 0, A: 0, ot: 0 }; for (const r of Object.values(rec || {})) { c[r.s] = (c[r.s] || 0) + 1; c.ot += +r.ot || 0; } return c; };
const projCard = (p) => `<div class="card pcard" data-proj="${esc(p.id)}">${imgTag(p.cover, p.name)}<div class="grow"><div class="row"><b class="grow" style="font-size:14.5px">${esc(p.name)}</b>${statusPill(p.status)}</div><div class="muted small">${[p.location, isClient() ? "" : p.clientName].filter(Boolean).map(esc).join(" · ")}</div><div class="prog"><i style="width:${clamp(+p.progress || 0, 0, 100)}%"></i></div><div class="muted small" style="margin-top:3px">${+p.progress || 0}% complete${p.endDate ? ` · due ${esc(fmtDate(p.endDate))}` : ""}</div></div></div>`;

function viewSites() {
  const f = st.params.f || "Active";
  const list = st.projects.filter((p) => f === "All" || (f === "Completed" ? p.status === "Completed" : p.status !== "Completed"));
  return `<h2>${isOwner() ? "Projects" : "My sites"}<span class="sp"></span>${isOwner() ? '<button class="btn sm pri" id="newProject">+ New project</button>' : ""}</h2>
    <div class="tabs">${["Active", "Completed", "All"].map((x) => `<button data-pf="${x}" class="${x === f ? "on" : ""}">${x}</button>`).join("")}</div>
    ${list.length ? list.map(projCard).join("") : `<div class="card empty">${isEng() ? "No sites assigned to you yet. Ask the owner to add you to a project." : "No projects here."}</div>`}`;
}
async function editProject(id) {
  const p = id ? projById(id) : { status: "Planning", type: "Residential house", startDate: today(), progress: 0 };
  const v = await dialog({ title: id ? "Edit project" : "New project", html: `<label class="f">Cover photo ${id ? "(optional – replaces current)" : "(optional)"}</label><input type="file" name="cover" accept="image/*">`, fields: [
    { name: "name", label: "Project name", value: p.name, required: true, max: 70 },
    { name: "clientName", label: "Client name", value: p.clientName, max: 60 },
    { name: "location", label: "Location", value: p.location, max: 70 },
    { name: "type", label: "Type", type: "select", value: p.type, options: projectTypes },
    { name: "status", label: "Status", type: "select", value: p.status, options: projectStatuses },
    { name: "startDate", label: "Start date", type: "date", value: p.startDate },
    { name: "endDate", label: "Target completion", type: "date", value: p.endDate },
    { name: "contractValue", label: "Contract value (₹)", type: "number", value: p.contractValue, min: 0, step: "any" },
    { name: "progress", label: "Progress %", type: "number", value: p.progress, min: 0, maxv: 100 },
    { name: "summary", label: "Short description (shown to guests if public)", type: "textarea", value: p.summary, max: 300 },
    { name: "builtUp", label: "Built-up area (sq ft)", type: "number", value: p.builtUp, min: 0 },
    { name: "floors", label: "Floors", type: "select", value: p.floors || "", options: ["", "Ground only", "G+1", "G+2", "G+3 or more"] },
    { name: "public", label: "Show this project on the public page (no money figures are shown)", type: "checkbox", value: p.public },
    ...(id ? [] : [{ name: "preset", label: "Pre-fill typical house stages and stage-wise payment plan", type: "checkbox", value: true }])
  ], ok: id ? "Save" : "Create project" });
  if (!v) return;
  const patch = { ...v, contractValue: v.contractValue === "" ? null : +v.contractValue, builtUp: v.builtUp === "" ? null : +v.builtUp, progress: clamp(+v.progress || 0, 0, 100), id };
  delete patch.preset;
  if (!id && v.preset) {
    patch.milestones = houseMilestones.map((name) => ({ name, done: false }));
    const cv = +v.contractValue || 0;
    patch.payments = housePayments.map(([label, pct]) => ({ label: `${label} (${pct}%)`, amount: Math.round(cv * pct / 100), date: "", paid: false }));
  }
  const file = $("#dlgForm").elements.cover?.files?.[0];
  if (file) patch.cover = await compressImage(file, 900, 0.7, 120000);
  const nid = await run(() => store.saveProject(patch), id ? "Project saved" : "Project created");
  if (nid && !id) openProject(nid);
}

/* ----------------------------------------------------------------------- */
/*  Project page (owner, engineer, client)                                 */
/* ----------------------------------------------------------------------- */
function openProject(id, tab = "overview") {
  if (st.proj.id !== id) {
    closeProject();
    st.proj.id = id; st.proj.reports = []; st.proj.photos = []; st.proj.attDate = today();
    st.proj.unsub.push(store.subscribeReports(id, (r) => { st.proj.reports = r; if (st.view === "project" || st.view === "updates" || (st.view === "home" && isClient())) render(); }));
    st.proj.unsub.push(store.subscribePhotos(id, (r) => { st.proj.photos = r; if (st.view === "project" || st.view === "updates" || (st.view === "home" && isClient())) render(); }));
    subscribeAtt();
  }
  st.tab = tab; st.view = "project"; window.scrollTo(0, 0); render();
}
function subscribeAtt() {
  st.proj.attUnsub?.(); const id = st.proj.id;
  st.proj.attUnsub = store.subscribeAttendance(id, st.proj.attDate, (a) => { st.proj.att = a; st.proj.attDraft = null; if (st.view === "project") render(); });
}
function closeProject() { for (const u of st.proj.unsub) u?.(); st.proj.unsub = []; st.proj.attUnsub?.(); st.proj.attUnsub = null; st.proj.id = null; }

function viewProject() {
  const p = projById(st.proj.id); if (!p) return `<button class="back" data-v="${isClient() ? "home" : "sites"}">‹ Back</button><div class="card empty">Project not found or you no longer have access.</div>`;
  const tabs = [["overview", "Overview"]];
  if (canSite(p)) tabs.push(["attendance", "Attendance"], ["crew", "Crew"]);
  tabs.push(["reports", "Reports"], ["photos", "Photos"]);
  if (!tabs.some(([k]) => k === st.tab)) st.tab = "overview";
  let h = (isClient() && st.projects.length === 1) ? "" : `<button class="back" data-v="${isClient() ? "home" : "sites"}">‹ ${isClient() ? "My projects" : isOwner() ? "Projects" : "Sites"}</button>`;
  h += `<div class="row top" style="margin-bottom:10px"><div class="grow"><h2 style="margin:0;font-size:18px">${esc(p.name)}</h2><div class="muted">${[p.location, isClient() ? "" : p.clientName].filter(Boolean).map(esc).join(" · ")}</div></div>${statusPill(p.status)}</div>`;
  h += `<div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
  h += st.tab === "overview" ? projOverview(p) : st.tab === "attendance" ? projAttendance(p) : st.tab === "crew" ? projCrew(p) : st.tab === "reports" ? projReports(p) : projPhotos(p);
  return h;
}

function ring(pct) {
  const r = 46, c = 2 * Math.PI * r, v = clamp(+pct || 0, 0, 100);
  return `<svg class="ring" viewBox="0 0 112 112" role="img" aria-label="${v}% complete"><circle cx="56" cy="56" r="${r}" fill="none" stroke="#eceef1" stroke-width="11"/><circle cx="56" cy="56" r="${r}" fill="none" stroke="#b08d57" stroke-width="11" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 56 56)"/><text x="56" y="56" text-anchor="middle" font-size="22" font-weight="700" fill="#1c2128">${v}%</text><text x="56" y="74" text-anchor="middle" font-size="10.5" fill="#6b7280">complete</text></svg>`;
}
function projOverview(p) {
  const t = today(); let h = "";
  if (p.cover) h += imgTag(p.cover, p.name, "cover");
  const total = p.startDate && p.endDate ? Math.max(1, daysBetween(p.startDate, p.endDate)) : null;
  const gone = total ? clamp(daysBetween(p.startDate, t), 0, total) : null;
  const left = p.endDate ? daysBetween(t, p.endDate) : null;
  h += `<div class="card"><div class="row" style="gap:16px">${ring(p.progress)}<div class="grow">
      ${p.builtUp || p.floors ? `<div class="muted small" style="margin-bottom:6px">${[p.builtUp && fmtNum(p.builtUp) + " sq ft", p.floors].filter(Boolean).map(esc).join(" · ")}</div>` : ""}
      <div class="muted small">Start</div><b>${esc(fmtDate(p.startDate))}</b>
      <div class="muted small" style="margin-top:6px">Target completion</div><b>${esc(fmtDate(p.endDate))}</b>
      ${left != null ? `<div class="small" style="margin-top:6px;color:${left < 0 ? "var(--bad)" : "var(--muted)"}">${left < 0 ? `${-left} days past target` : `${left} days remaining`}</div>` : ""}</div></div>
    ${total ? `<div class="timeline"><i style="width:${(gone / total * 100).toFixed(1)}%"></i><b style="left:calc(${clamp(+p.progress || 0, 0, 100)}% - 1px)"></b></div><div class="muted small">Time elapsed ${Math.round(gone / total * 100)}% · work complete ${+p.progress || 0}% <span style="color:var(--gold)">▮</span></div>` : ""}
    ${isOwner() ? `<div class="acts"><button class="btn sm" data-editp="${esc(p.id)}">Edit project</button><button class="btn sm" data-access="${esc(p.id)}">Client & engineer access</button><button class="btn sm danger" data-delp="${esc(p.id)}">Delete</button></div>` : ""}</div>`;
  // manpower + latest report
  const att = st.proj.attDate === t ? st.proj.att : null; const c = countAtt(att?.records);
  const last = st.proj.reports[0];
  h += `<div class="card"><div class="sum"><div><b>${att ? c.P + c.H : "–"}</b><span>On site today</span></div><div><b>${st.proj.reports.length}</b><span>Progress reports</span></div><div><b>${st.proj.photos.length}</b><span>Photos</span></div></div></div>`;
  // milestones
  const ms = p.milestones || [];
  h += `<div class="card"><h2>Milestones<span class="sp"></span>${isOwner() ? `<button class="btn sm" data-ms="${esc(p.id)}">Edit</button>` : ""}</h2>${ms.length ? ms.map((m) => `<div class="ms ${m.done ? "done" : ""}"><i>${m.done ? "✓" : ""}</i><span>${esc(m.name)}</span></div>`).join("") : '<div class="muted">No milestones set yet.</div>'}</div>`;
  // payments
  if (seesMoney()) {
    const pays = p.payments || []; const paid = pays.filter((x) => x.paid).reduce((a, x) => a + (+x.amount || 0), 0);
    const cv = +p.contractValue || 0;
    h += `<div class="card"><h2>Payments<span class="sp"></span>${isOwner() ? `<button class="btn sm" data-pay="${esc(p.id)}">Edit</button>` : ""}</h2>
      <div class="sum"><div><b style="font-size:14px">${fmtINRShort(cv)}</b><span>Contract value</span></div><div><b style="font-size:14px;color:var(--ok)">${fmtINRShort(paid)}</b><span>Paid</span></div><div><b style="font-size:14px">${fmtINRShort(Math.max(cv - paid, 0))}</b><span>Balance</span></div></div>
      ${cv ? `<div class="prog dark" style="margin-top:10px"><i style="width:${clamp(paid / cv * 100, 0, 100).toFixed(1)}%"></i></div>` : ""}
      ${pays.length ? `<div class="tablewrap"><table style="margin-top:10px"><tr><th>Stage</th><th>Due</th><th class="r">Amount</th><th class="r">Status</th></tr>${pays.map((x) => `<tr><td>${esc(x.label)}</td><td>${esc(fmtDate(x.date, { day: "numeric", month: "short" }))}</td><td class="r">${fmtINR(x.amount)}</td><td class="r">${x.paid ? '<span class="pill ok">Paid</span>' : (x.date && x.date < t ? '<span class="pill bad">Due</span>' : '<span class="pill">Upcoming</span>')}</td></tr>`).join("")}</table></div>` : '<div class="muted" style="margin-top:8px">No payment schedule yet.</div>'}</div>`;
  }
  if (last) h += `<div class="sec">Latest report<span class="sp"></span><a data-tab="reports">All reports</a></div><div class="card">${reportBlock(last, p, false)}</div>`;
  if (st.proj.photos.length) h += `<div class="sec">Recent photos<span class="sp"></span><a data-tab="photos">All photos</a></div><div class="gal">${st.proj.photos.slice(0, 6).map(photoFig).join("")}</div>`;
  return h;
}

// Attendance
function projAttendance(p) {
  const date = st.proj.attDate, t = today();
  const crew = st.workers.filter((w) => w.projectId === p.id && w.active !== false);
  const saved = st.proj.att?.records || {};
  const draft = st.proj.attDraft || (st.proj.attDraft = JSON.parse(JSON.stringify(saved)));
  const ids = [...new Set([...crew.map((w) => w.id), ...Object.keys(saved)])];
  const wById = Object.fromEntries(st.workers.map((w) => [w.id, w]));
  const c = countAtt(draft);
  let h = `<div class="card"><div class="row"><button class="btn sm" data-attday="-1">‹</button><div class="grow" style="text-align:center"><b>${esc(fmtDay(date))}</b>${date === t ? ' <span class="pill gold">Today</span>' : ""}<div class="muted small">${st.proj.att ? `Saved by ${esc(st.proj.att.byName || "–")}${st.proj.att.updatedAt ? " · " + timeAgo(st.proj.att.updatedAt) : ""}` : "Not marked yet"}</div></div><button class="btn sm" data-attday="1" ${date >= t ? "disabled" : ""}>›</button></div>
    <div class="sum" style="margin-top:12px"><div><b style="color:var(--ok)">${c.P}</b><span>Present</span></div><div><b style="color:#d97706">${c.H}</b><span>Half day</span></div><div><b style="color:var(--bad)">${c.A}</b><span>Absent</span></div></div></div>`;
  if (!ids.length) return h + `<div class="card empty">No crew allocated to this site yet.${isOwner() ? ' <button class="btn sm" data-tab="crew">Allocate crew</button>' : " Ask the owner to allocate workers."}</div>`;
  h += `<div class="card"><div class="row" style="margin-bottom:6px"><b class="grow">Crew (${ids.length})</b><button class="btn sm" id="allP">All present</button></div><ul class="list">`;
  for (const id of ids) {
    const w = wById[id] || { name: saved[id]?.n || "Removed worker", trade: saved[id]?.t || "" };
    const r = draft[id] || {};
    h += `<li><div class="av">${esc(initials(w.name))}</div><div class="nm"><b>${esc(w.name)}</b><small>${esc(w.trade)}</small></div>
      <div class="att" data-w="${esc(id)}">${["P", "H", "A"].map((s) => `<button type="button" class="${s} ${r.s === s ? "on" : ""}" data-s="${s}" title="${s === "P" ? "Present" : s === "H" ? "Half day" : "Absent"}">${s}</button>`).join("")}</div>
      <input class="ot" type="number" min="0" max="12" step="0.5" placeholder="OT" title="Overtime hours" data-ot="${esc(id)}" value="${r.ot ? esc(r.ot) : ""}"></li>`;
  }
  h += `</ul><div class="muted small" style="margin-top:6px">P = present · H = half day · A = absent · OT = overtime hours</div>
    <div class="acts"><button class="btn pri block" id="saveAtt">Save attendance</button></div></div>`;
  return h;
}
async function saveAtt() {
  const p = projById(st.proj.id); const d = st.proj.attDraft || {};
  const wById = Object.fromEntries(st.workers.map((w) => [w.id, w]));
  const recs = {};
  for (const [id, r] of Object.entries(d)) { if (!r.s) continue; const w = wById[id]; recs[id] = { n: w?.name || r.n || "", t: w?.trade || r.t || "", s: r.s, ot: +r.ot || 0 }; }
  const missing = st.workers.filter((w) => w.projectId === p.id && w.active !== false && !recs[w.id]);
  if (missing.length && !(await dialog({ title: "Some workers not marked", text: `${missing.map((w) => w.name).join(", ")} ${missing.length > 1 ? "have" : "has"} no status. Save anyway?`, ok: "Save" }))) return;
  await run(() => store.saveAttendance(p.id, st.proj.attDate, recs, st.me?.name || ""), "Attendance saved");
}

// Crew
function projCrew(p) {
  const crew = st.workers.filter((w) => w.projectId === p.id && w.active !== false);
  const byTrade = {}; for (const w of crew) (byTrade[w.trade] ||= []).push(w);
  let h = `<div class="card"><h2>Crew on this site (${crew.length})<span class="sp"></span>${isOwner() ? '<button class="btn sm pri" id="allocCrew">Allocate</button>' : ""}</h2>`;
  if (!crew.length) h += `<div class="empty">No workers allocated yet.</div>`;
  else h += Object.entries(byTrade).map(([tr, ws]) => `<h3>${esc(tr)} · ${ws.length}</h3><ul class="list">${ws.map((w) => `<li><div class="av">${esc(initials(w.name))}</div><div class="nm"><b>${esc(w.name)}</b><small>${esc(w.phone || "")}</small></div>${isOwner() ? `<button class="btn sm" data-unalloc="${esc(w.id)}">Remove</button>` : ""}</li>`).join("")}</ul>`).join("");
  h += `</div>`;
  if (!isOwner()) h += `<div class="muted small">Only the owner can change the crew allocation.</div>`;
  return h;
}
async function allocCrew() {
  const p = projById(st.proj.id);
  const opts = st.workers.filter((w) => w.active !== false).map((w) => {
    const other = w.projectId && w.projectId !== p.id ? projById(w.projectId)?.name : "";
    return [w.id, `${w.name} – ${w.trade}${other ? ` (now at ${other})` : ""}`];
  });
  const v = await dialog({ title: "Allocate crew", text: `Tick the workers for ${p.name}. Workers ticked here move from their current site.`, fields: [{ name: "w", label: "Workers", type: "checks", options: opts, value: st.workers.filter((w) => w.projectId === p.id).map((w) => w.id) }], ok: "Save" });
  if (!v) return;
  await run(async () => {
    for (const w of st.workers) {
      const on = v.w.includes(w.id);
      if (on && w.projectId !== p.id) await store.saveWorker({ id: w.id, projectId: p.id });
      if (!on && w.projectId === p.id) await store.saveWorker({ id: w.id, projectId: "" });
    }
  }, "Crew updated");
}

// Reports
function reportBlock(r, p, actions = true) {
  const mine = r.by === store.uid;
  return `<div class="report"><div class="row"><b class="grow">${esc(fmtDay(r.date))}</b>${r.progress != null && r.progress !== "" ? `<span class="pill gold">${esc(r.progress)}% complete</span>` : ""}</div>
    <div class="muted small">${esc(r.byName || "")}${r.weather ? " · " + esc(r.weather) : ""}${r.manpower ? ` · ${esc(r.manpower)} on site` : ""}</div>
    <dl style="margin:0"><dt>Work done</dt><dd>${esc(r.workDone)}</dd>${r.nextPlan ? `<dt>Planned next</dt><dd>${esc(r.nextPlan)}</dd>` : ""}${r.issues ? `<dt>Issues / delays</dt><dd>${esc(r.issues)}</dd>` : ""}</dl>
    ${actions && (isOwner() || mine) ? `<div class="acts"><button class="btn sm" data-redit="${esc(r.id)}">Edit</button><button class="btn sm danger" data-rdel="${esc(r.id)}">Delete</button></div>` : ""}</div>`;
}
function projReports(p) {
  let h = canSite(p) ? `<button class="btn gold block" id="newReport" style="margin-bottom:12px">+ Submit progress report</button>` : "";
  h += st.proj.reports.length ? `<div class="card">${st.proj.reports.map((r) => reportBlock(r, p)).join("")}</div>` : `<div class="card empty">No progress reports yet.</div>`;
  return h;
}
async function editReport(id) {
  const p = projById(st.proj.id); const r = id ? st.proj.reports.find((x) => x.id === id) : {};
  const t = today(); const att = st.proj.attDate === t ? st.proj.att : null; const c = countAtt(att?.records);
  const v = await dialog({ title: id ? "Edit report" : "Progress report", text: p.name, html: id ? "" : `<label class="f">Photos (optional)</label><input type="file" name="photos" accept="image/*" multiple>`, fields: [
    { name: "date", label: "Date", type: "date", value: r.date || t, required: true },
    { name: "progress", label: "Overall progress %", type: "number", value: r.progress ?? p.progress ?? 0, min: 0, maxv: 100, required: true },
    { name: "manpower", label: "Manpower on site", type: "number", value: r.manpower ?? (att ? c.P + c.H : ""), min: 0 },
    { name: "weather", label: "Weather", value: r.weather, placeholder: "e.g. Sunny / Rain stopped work at 3 pm", max: 40 },
    { name: "workDone", label: "Work done", type: "textarea", value: r.workDone, required: true, max: 1500, rows: 4 },
    { name: "nextPlan", label: "Planned next", type: "textarea", value: r.nextPlan, max: 800 },
    { name: "issues", label: "Issues / delays", type: "textarea", value: r.issues, max: 800 }
  ], ok: id ? "Save" : "Submit report" });
  if (!v) return;
  const files = [...($("#dlgForm").elements.photos?.files || [])];
  const rep = { ...v, progress: clamp(+v.progress || 0, 0, 100), manpower: v.manpower === "" ? null : +v.manpower, byName: r.byName || st.me?.name || "" };
  if (id) rep.id = id;
  const ok = await run(() => store.saveReport(p.id, rep).then(() => true), id ? "Report saved" : "Report submitted");
  if (ok && files.length) await uploadPhotos(p.id, files, `Report ${fmtDate(v.date, { day: "numeric", month: "short" })}`, v.date);
}

// Photos
const photoFig = (ph) => `<figure data-photo="${esc(ph.id)}"><img src="${esc(ph.thumb)}" alt="${esc(ph.caption || "Site photo")}" loading="lazy">${ph.public && !isClient() ? '<span class="pub">Public</span>' : ""}<figcaption>${esc(fmtDate(ph.date, { day: "numeric", month: "short" }))}${ph.caption ? " · " + esc(ph.caption) : ""}</figcaption></figure>`;
function projPhotos(p) {
  let h = canSite(p) ? `<div class="card"><b>Add daily photos</b><div class="muted small">Photos are compressed on your phone before upload.</div>
    <div class="grid2" style="margin-top:6px"><div><label class="f">Date</label><input type="date" id="phDate" value="${today()}" max="${today()}"></div><div><label class="f">Caption</label><input id="phCap" maxlength="60" placeholder="e.g. Slab casting"></div></div>
    <div class="acts"><label class="btn gold file block">📷 Choose or take photos<input type="file" id="phFiles" accept="image/*" multiple></label></div></div>` : "";
  if (!st.proj.photos.length) return h + `<div class="card empty">No photos yet.</div>`;
  const byDate = {}; for (const ph of st.proj.photos) (byDate[ph.date] ||= []).push(ph);
  h += Object.keys(byDate).sort().reverse().map((d) => `<div class="sec">${esc(fmtDay(d))} · ${byDate[d].length}</div><div class="gal">${byDate[d].map(photoFig).join("")}</div>`).join("");
  return h;
}
async function uploadPhotos(pid, files, caption, date) {
  let n = 0; toast(`Uploading ${files.length} photo${files.length > 1 ? "s" : ""}…`);
  for (const f of files.slice(0, 12)) {
    try {
      const full = await compressImage(f, 1600, 0.72, 700000), thumb = await compressImage(f, 420, 0.6, 60000);
      await store.addPhoto(pid, { date: date || today(), caption: caption || "", thumb, public: false, byName: st.me?.name || "" }, full); n++;
    } catch (e) { console.error(e); }
  }
  toast(n ? `${n} photo${n > 1 ? "s" : ""} added` : "Upload failed");
}
async function openPhoto(id) {
  const ph = st.proj.photos.find((x) => x.id === id); if (!ph) return;
  const v = $("#viewer"); const img = v.querySelector("img"); img.src = ph.thumb; img.alt = ph.caption || "Site photo";
  const canDel = isOwner() || ph.by === store.uid;
  v.querySelector(".vb").innerHTML = `<b>${esc(ph.caption || "Site photo")}</b><div class="muted small">${esc(fmtDay(ph.date))}${ph.byName ? " · " + esc(ph.byName) : ""}</div>
    <div class="acts">${isOwner() ? `<label class="chk" style="margin:0"><input type="checkbox" data-pubtoggle="${esc(id)}" ${ph.public ? "checked" : ""}> Show on public page</label>` : ""}${canDel ? `<button class="btn sm danger" data-phdel="${esc(id)}">Delete</button>` : ""}<button class="btn sm" data-vclose>Close</button></div>`;
  v.showModal();
  const full = await store.getPhotoFull(st.proj.id, id).catch(() => null); if (full && v.open) img.src = full;
}

// Owner: milestones, payments, access
async function editMilestones(pid) {
  const p = projById(pid);
  const v = await dialog({ title: "Milestones", text: "One milestone per line. Put [x] at the start of completed ones.", fields: [{ name: "t", label: "Milestones", type: "textarea", rows: 8, value: (p.milestones || []).map((m) => (m.done ? "[x] " : "") + m.name).join("\n") }], ok: "Save" });
  if (!v) return;
  const milestones = v.t.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).map((l) => ({ done: /^\[x\]/i.test(l), name: l.replace(/^\[x\]\s*/i, "").slice(0, 80) }));
  await run(() => store.saveProject({ id: pid, milestones }), "Milestones saved");
}
async function editPayments(pid) {
  const p = projById(pid);
  const v = await dialog({ title: "Payment schedule", text: "One stage per line:  Stage | amount | due date (YYYY-MM-DD) | paid or due", fields: [{ name: "t", label: "Stages", type: "textarea", rows: 8, value: (p.payments || []).map((x) => `${x.label} | ${x.amount} | ${x.date || ""} | ${x.paid ? "paid" : "due"}`).join("\n"), placeholder: "Advance on agreement | 450000 | 2026-07-01 | paid" }], ok: "Save" });
  if (!v) return;
  const payments = v.t.split("\n").map((l) => l.split("|").map((s) => s.trim())).filter((a) => a[0]).slice(0, 40).map(([label, amount, date, paid]) => ({ label: label.slice(0, 80), amount: +String(amount || "0").replace(/[^\d.]/g, "") || 0, date: /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? date : "", paid: /^paid|^yes|^y$/i.test(paid || "") }));
  await run(() => store.saveProject({ id: pid, payments }), "Payments saved");
}
async function editAccess(pid) {
  const p = projById(pid); const users = await store.listUsers();
  const clients = users.filter((u) => u.role === "client"), engs = users.filter((u) => u.role === "engineer");
  const v = await dialog({ title: "Project access", text: `Who can open ${p.name}? New sign-ups appear under More → Users once approved.`, fields: [
    { name: "c", label: "Clients", type: "checks", options: clients.map((u) => [u.uid, `${u.name} (${u.email || ""})`]), value: p.clientUids || [] },
    { name: "e", label: "Site engineers", type: "checks", options: engs.map((u) => [u.uid, `${u.name} (${u.email || ""})`]), value: p.engineerUids || [] }
  ], ok: "Save" });
  if (!v) return;
  await run(async () => {
    for (const u of [...clients, ...engs]) {
      const want = (u.role === "client" ? v.c : v.e).includes(u.uid);
      const has = (u.projects || []).includes(pid);
      if (want !== has) await store.setUserAccess(u.uid, u.role, want ? [...(u.projects || []), pid] : (u.projects || []).filter((x) => x !== pid));
    }
  }, "Access updated");
}

/* ----------------------------------------------------------------------- */
/*  Engineer home                                                          */
/* ----------------------------------------------------------------------- */
function viewEngHome() {
  const t = today();
  let h = `<div class="card" style="background:var(--brand);color:#fff"><div class="muted" style="color:var(--gold2)">${esc(fmtDay(t))}</div><h2 style="margin:4px 0 0;font-size:19px">Hello, ${esc(st.me?.name?.split(" ")[0] || "")}</h2><div style="color:#cfd3d9;font-size:13.5px">Mark attendance, then send today's report and photos for each site.</div></div>`;
  const sites = st.projects.filter((p) => p.status !== "Completed");
  if (!sites.length) return h + `<div class="card empty">No sites assigned to you yet.</div>`;
  h += `<div class="sec">My sites today</div>`;
  for (const p of sites) {
    const crew = st.workers.filter((w) => w.projectId === p.id && w.active !== false).length;
    h += `<div class="card"><div class="row"><div class="grow"><b>${esc(p.name)}</b><div class="muted small">${esc(p.location || "")} · ${crew} crew allocated</div></div>${statusPill(p.status)}</div>
      <div class="muted small" id="eng-att-${esc(p.id)}" style="margin-top:6px">Checking attendance…</div>
      <div class="acts"><button class="btn sm pri" data-proj="${esc(p.id)}" data-tab="attendance">Attendance</button><button class="btn sm" data-proj="${esc(p.id)}" data-tab="reports">Report</button><button class="btn sm" data-proj="${esc(p.id)}" data-tab="photos">Photos</button></div></div>`;
  }
  return h;
}
async function fillEngAtt() {
  const t = today(); const rows = await store.attendanceRange(null, t, t).catch(() => null);
  for (const p of st.projects) {
    const el = document.getElementById("eng-att-" + p.id); if (!el) continue;
    let a = rows ? rows.find((r) => r.projectId === p.id) : null;
    if (!rows) a = (await store.attendanceRange(p.id, t, t).catch(() => []))[0];
    const c = countAtt(a?.records);
    el.innerHTML = a ? `<span class="pill ok">Attendance done</span> ${c.P} present${c.H ? `, ${c.H} half` : ""}${c.A ? `, ${c.A} absent` : ""}` : `<span class="pill warn">Attendance not marked</span>`;
  }
}

/* ----------------------------------------------------------------------- */
/*  Client                                                                 */
/* ----------------------------------------------------------------------- */
function viewClientHome() {
  if (!st.projects.length) return `<div class="card"><h2>Welcome, ${esc(st.me?.name || "")}</h2><p class="muted">Your project will appear here once Architecton links it to your account.</p></div>` + viewGuestHome();
  if (st.projects.length === 1) { if (st.proj.id !== st.projects[0].id) { setTimeout(() => openProject(st.projects[0].id), 0); return `<div class="loading">Loading…</div>`; } }
  return `<h2>My projects</h2>${st.projects.map(projCard).join("")}`;
}
function viewUpdates() {
  if (!st.projects.length) return `<div class="card empty">No project linked yet.</div>`;
  const pid = st.params.pid || st.proj.id || st.projects[0].id;
  if (st.proj.id !== pid) { setTimeout(() => { openProject(pid, "reports"); }, 0); return `<div class="loading">Loading…</div>`; }
  return "";
}

/* ----------------------------------------------------------------------- */
/*  Labour (owner + engineer)                                              */
/* ----------------------------------------------------------------------- */
function viewLabour() {
  const tab = st.params.tab || (isOwner() ? "workers" : "allocation");
  const tabs = isOwner() ? [["workers", "Workers"], ["allocation", "Allocation"], ["summary", "Monthly summary"]] : [["allocation", "Allocation"], ["summary", "Monthly summary"]];
  let h = `<h2>Labour</h2><div class="tabs">${tabs.map(([k, l]) => `<button data-ltab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
  if (tab === "workers") {
    const q = (st.params.q || "").toLowerCase();
    const list = st.workers.filter((w) => !q || (w.name + " " + w.trade).toLowerCase().includes(q));
    h += `<div class="row" style="margin-bottom:10px"><input id="wq" placeholder="Search name or trade" value="${esc(st.params.q || "")}"><button class="btn pri" id="addWorker" style="white-space:nowrap">+ Worker</button></div>`;
    h += list.length ? `<div class="card"><ul class="list">${list.map((w) => `<li class="click" data-wedit="${esc(w.id)}"><div class="av">${esc(initials(w.name))}</div><div class="nm"><b>${esc(w.name)}${w.active === false ? ' <span class="pill">Inactive</span>' : ""}</b><small>${esc(w.trade)}${w.dayRate ? ` · ₹${esc(w.dayRate)}/day` : ""}</small></div><span class="muted small" style="text-align:right">${w.projectId ? esc(projById(w.projectId)?.name || "–") : "Unallocated"}</span></li>`).join("")}</ul></div>` : `<div class="card empty">No workers yet. Add your labour team to start marking attendance.</div>`;
  } else if (tab === "allocation") {
    const sites = st.projects.filter((p) => p.status !== "Completed");
    const act = st.workers.filter((w) => w.active !== false);
    const groups = [...sites.map((p) => [p.id, p.name]), ["", "Unallocated / standby"]];
    for (const [pid, name] of groups) {
      const ws = act.filter((w) => (w.projectId || "") === pid && (pid === "" || sites.some((s) => s.id === pid)));
      if (!isOwner() && pid === "") continue;
      h += `<div class="card"><h2>${esc(name)}<span class="sp"></span><span class="pill">${ws.length}</span></h2>${ws.length ? `<ul class="list">${ws.map((w) => `<li><div class="av">${esc(initials(w.name))}</div><div class="nm"><b>${esc(w.name)}</b><small>${esc(w.trade)}</small></div>${isOwner() ? `<select data-move="${esc(w.id)}" style="width:auto;max-width:46%;padding:6px">${groups.map(([gid, gn]) => `<option value="${esc(gid)}" ${gid === pid ? "selected" : ""}>${esc(gid ? gn : "Standby")}</option>`).join("")}</select>` : ""}</li>`).join("")}</ul>` : '<div class="muted">No one allocated.</div>'}</div>`;
    }
    if (!sites.length) h += `<div class="card empty">No active projects.</div>`;
  } else {
    h += `<div class="card" id="labSum"><div class="muted">Loading…</div></div>`;
  }
  return h;
}
async function fillLabourSummary() {
  const box = $("#labSum"); if (!box) return;
  const ym = st.params.ym || today().slice(0, 7);
  const from = ym + "-01", to = addDays(addDays(from, 32).slice(0, 7) + "-01", -1);
  const pid = st.params.lp || "";
  let rows = [];
  if (isOwner()) rows = await store.attendanceRange(pid || null, from, to).catch(() => []);
  else for (const p of st.projects) if (!pid || p.id === pid) rows.push(...await store.attendanceRange(p.id, from, to).catch(() => []));
  const per = {};
  for (const a of rows) for (const [wid, r] of Object.entries(a.records || {})) {
    const x = per[wid] ||= { n: r.n, t: r.t, P: 0, H: 0, A: 0, ot: 0, sites: new Set() };
    x[r.s]++; x.ot += +r.ot || 0; x.sites.add(a.projectId);
  }
  const wById = Object.fromEntries(st.workers.map((w) => [w.id, w]));
  const list = Object.entries(per).sort((a, b) => a[1].n.localeCompare(b[1].n));
  let tot = { md: 0, ot: 0, cost: 0 };
  const body = list.map(([wid, x]) => {
    const md = x.P + x.H / 2; const rate = +wById[wid]?.dayRate || 0; const cost = md * rate + x.ot * (rate / 8);
    tot.md += md; tot.ot += x.ot; tot.cost += cost;
    return `<tr><td><b>${esc(x.n)}</b><div class="muted small">${esc(x.t)}</div></td><td class="r">${x.P}</td><td class="r">${x.H}</td><td class="r">${x.A}</td><td class="r"><b>${fmtNum(md, 1)}</b></td><td class="r">${fmtNum(x.ot, 1)}</td>${isOwner() ? `<td class="r">${rate ? fmtNum(cost) : "–"}</td>` : ""}</tr>`;
  }).join("");
  const months = [0, 1, 2, 3, 4, 5].map((i) => addDays(today().slice(0, 7) + "-15", -30 * i).slice(0, 7));
  box.innerHTML = `<div class="grid2"><div><label class="f">Month</label><select id="lsMonth">${months.map((m) => `<option value="${m}" ${m === ym ? "selected" : ""}>${esc(monthLabel(m))}</option>`).join("")}</select></div>
    <div><label class="f">Site</label><select id="lsSite"><option value="">All sites</option>${st.projects.map((p) => `<option value="${esc(p.id)}" ${p.id === pid ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div></div>
    ${list.length ? `<div class="sum" style="margin-top:12px"><div><b>${fmtNum(tot.md, 1)}</b><span>Man-days</span></div><div><b>${fmtNum(tot.ot, 1)}</b><span>OT hours</span></div><div><b style="font-size:14px">${isOwner() ? fmtINRShort(tot.cost) : list.length}</b><span>${isOwner() ? "Wages (est.)" : "Workers"}</span></div></div>
    <div class="tablewrap"><table style="margin-top:10px"><tr><th>Worker</th><th class="r">P</th><th class="r">H</th><th class="r">A</th><th class="r">Days</th><th class="r">OT h</th>${isOwner() ? '<th class="r">₹</th>' : ""}</tr>${body}</table></div>
    ${isOwner() ? `<div class="muted small" style="margin-top:8px">Wages = days × day wage + OT hours × (day wage ÷ 8). Half day counts as 0.5. Sunday is not counted unless marked.</div><div class="acts"><button class="btn sm" id="csvLab">Download CSV</button></div>` : ""}` : `<div class="empty">No attendance recorded for ${esc(monthLabel(ym))}.</div>`}`;
  st.labCsv = [["Worker", "Trade", "Present", "Half", "Absent", "Man-days", "OT hours", "Day wage (INR)"], ...list.map(([wid, x]) => [x.n, x.t, x.P, x.H, x.A, x.P + x.H / 2, x.ot, wById[wid]?.dayRate || ""])];
}
async function editWorker(id) {
  const w = id ? st.workers.find((x) => x.id === id) : { active: true };
  const v = await dialog({ title: id ? "Edit worker" : "Add worker", fields: [
    { name: "name", label: "Name", value: w.name, required: true, max: 50 },
    { name: "trade", label: "Trade", type: "select", value: w.trade || "Helper", options: trades },
    { name: "phone", label: "Mobile", type: "tel", value: w.phone, max: 20 },
    { name: "dayRate", label: "Day wage (₹)", type: "number", value: w.dayRate, min: 0, step: "any" },
    { name: "projectId", label: "Site", type: "select", value: w.projectId || "", options: [["", "Standby / unallocated"], ...st.projects.filter((p) => p.status !== "Completed").map((p) => [p.id, p.name])] },
    { name: "active", label: "Active (uncheck when the worker leaves)", type: "checkbox", value: w.active !== false }
  ], ok: "Save", html: id ? `<div class="acts" style="margin-top:0"><button type="button" class="btn sm danger" data-wdel="${esc(id)}">Delete worker</button></div>` : "" });
  if (!v) return;
  await run(() => store.saveWorker({ ...v, dayRate: v.dayRate === "" ? null : +v.dayRate, id }), "Worker saved");
}

/* ----------------------------------------------------------------------- */
/*  Requests (quotations)                                                  */
/* ----------------------------------------------------------------------- */
function viewRequests() {
  const f = st.params.f || "Open";
  const list = st.quotes.filter((q) => f === "All" || (f === "3D" ? q.kind === "3d" : f === "Open" ? q.status !== "Closed" : q.status === f));
  const cls = { New: "bad", Contacted: "info", Quoted: "gold", Won: "ok", Closed: "" };
  let h = `<h2>Quotation requests</h2><div class="tabs">${["Open", "New", "3D", "Quoted", "Won", "Closed", "All"].map((x) => `<button data-qf="${x}" class="${x === f ? "on" : ""}">${x}</button>`).join("")}</div>`;
  if (!list.length) return h + `<div class="card empty">No requests here.</div>`;
  h += list.map((q) => `<div class="card"><div class="row top"><div class="grow"><b>${esc(q.name)}</b><div class="muted small">${[q.service, q.location, q.plot && "Plot " + q.plot, q.builtUp && q.builtUp + (q.kind === "3d" ? "" : " built-up"), q.floors, q.budget, q.deadline && "Needed by " + fmtDate(q.deadline), q.hasPlan === "Yes" ? (q.kind === "3d" ? "Has plan to share" : "Has approved plan") : ""].filter(Boolean).map(esc).join(" · ")}</div></div>${q.kind === "3d" ? '<span class="pill info">3D</span> ' : ""}<span class="pill ${cls[q.status] || ""}">${esc(q.status)}</span></div>
    <p style="margin:8px 0;white-space:pre-wrap">${esc(q.message)}</p><div class="muted small">${q.createdAt ? esc(new Date(q.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })) : ""}</div>
    <div class="acts"><a class="btn sm pri" href="tel:${esc(q.phone)}">Call</a><a class="btn sm wa" target="_blank" rel="noopener" href="https://wa.me/${esc(String(q.phone).replace(/\D/g, ""))}?text=${encodeURIComponent(`Hello ${q.name}, thank you for contacting ${company.name} about your ${String(q.service).replace(/^3D: /, "3D design – ").toLowerCase()} enquiry.`)}">WhatsApp</a>${q.email ? `<a class="btn sm" href="mailto:${esc(q.email)}">Email</a>` : ""}
    <select data-qstat="${esc(q.id)}" style="width:auto;padding:5px 8px;font-size:12.5px">${["New", "Contacted", "Quoted", "Won", "Closed"].map((s) => `<option ${s === q.status ? "selected" : ""}>${s}</option>`).join("")}</select><button class="btn sm danger" data-qdel="${esc(q.id)}">Delete</button></div></div>`).join("");
  return h;
}

/* ----------------------------------------------------------------------- */
/*  More (owner) and account                                               */
/* ----------------------------------------------------------------------- */
function viewMore() {
  return `<h2>More</h2>
    <div class="card"><ul class="list">
      <li class="click" data-v="users"><div class="av">${svg("people").replace("<svg", '<svg width="18" height="18"')}</div><div class="nm"><b>Users & access</b><small>Approve sign-ups, set roles, link clients and engineers to projects</small></div><span>›</span></li>
      <li class="click" data-v="designs"><div class="av">${svg("sofa").replace("<svg", '<svg width="18" height="18"')}</div><div class="nm"><b>Interior designs</b><small>Gallery shown to guests</small></div><span>›</span></li>
      <li class="click" data-v="studio"><div class="av">${svg("cube").replace("<svg", '<svg width="18" height="18"')}</div><div class="nm"><b>3D design studio</b><small>Freelance 3D portfolio and service page</small></div><span>›</span></li>
      <li class="click" data-v="publicPreview"><div class="av">${svg("build").replace("<svg", '<svg width="18" height="18"')}</div><div class="nm"><b>Public page preview</b><small>See what guests see</small></div><span>›</span></li>
      <li class="click" data-v="account"><div class="av">${svg("user").replace("<svg", '<svg width="18" height="18"')}</div><div class="nm"><b>My account</b><small>${esc(st.me?.email || "")}</small></div><span>›</span></li>
    </ul></div>`;
}
function viewUsers() { return `<button class="back" data-v="more">‹ More</button><h2>Users & access</h2><div id="userList" class="card"><div class="muted">Loading…</div></div>`; }
async function fillUsers() {
  const box = $("#userList"); if (!box) return;
  const users = await store.listUsers();
  const order = { pending: 0, owner: 1, engineer: 2, client: 3 };
  users.sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9) || String(a.name).localeCompare(String(b.name)));
  const roleName = { pending: "Waiting for approval", owner: "Owner", engineer: "Site engineer", client: "Client" };
  box.innerHTML = users.length ? `<ul class="list">${users.map((u) => `<li class="${u.uid !== store.uid ? "click" : ""}" ${u.uid !== store.uid ? `data-uedit="${esc(u.uid)}"` : ""}><div class="av">${esc(initials(u.name))}</div><div class="nm"><b>${esc(u.name)}${u.uid === store.uid ? " (you)" : ""}</b><small>${esc(u.email || "")}${(u.projects || []).length ? " · " + (u.projects || []).map((pid) => esc(projById(pid)?.name || "")).filter(Boolean).join(", ") : ""}</small></div><span class="pill ${u.role === "pending" ? "warn" : u.role === "owner" ? "gold" : u.role === "engineer" ? "info" : "ok"}">${esc(roleName[u.role] || u.role)}</span></li>`).join("")}</ul>` : `<div class="empty">No users yet.</div>`;
  st.userCache = users;
}
async function editUser(uid) {
  const u = (st.userCache || []).find((x) => x.uid === uid); if (!u) return;
  const v = await dialog({ title: u.name, text: u.email || "", fields: [
    { name: "role", label: "Role", type: "select", value: u.role, options: [["pending", "Waiting for approval (no access)"], ["client", "Client – sees only linked projects"], ["engineer", "Site engineer – attendance, reports, photos"], ["owner", "Owner – full access"]] },
    { name: "projects", label: "Linked projects (clients and engineers)", type: "checks", options: st.projects.map((p) => [p.id, p.name]), value: u.projects || [] }
  ], ok: "Save" });
  if (!v) return;
  await run(() => store.setUserAccess(uid, v.role, v.role === "client" || v.role === "engineer" ? v.projects : []), "Access saved");
  fillUsers();
}
function viewAccount() {
  const roleName = { pending: "Waiting for approval", owner: "Owner", engineer: "Site engineer", client: "Client" };
  return `${isOwner() ? '<button class="back" data-v="more">‹ More</button>' : ""}<h2>My account</h2><div class="card"><div class="row"><div class="av" style="width:46px;height:46px;font-size:16px">${esc(initials(st.me?.name))}</div><div class="nm"><b>${esc(st.me?.name || "")}</b><small>${esc(st.me?.email || store.email || "")}</small></div><span class="pill gold">${esc(roleName[st.role] || st.role)}</span></div>
    <div class="acts"><button class="btn" id="editMe">Edit name & mobile</button>${st.role === "pending" && store.kind === "firebase" ? '<button class="btn" id="claimOwner">I am the owner</button>' : ""}${store.kind === "firebase" ? '<button class="btn danger" id="signout">Sign out</button>' : ""}</div></div>
    <div class="card"><b>${esc(company.name)}</b><div class="muted">${esc(company.address)} · ${esc(company.email)}</div><div class="acts"><a class="btn sm" href="tel:${esc(company.phone)}">Call office</a><a class="btn sm wa" href="https://wa.me/${esc(company.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a></div></div>`;
}

/* ----------------------------------------------------------------------- */
/*  Render                                                                 */
/* ----------------------------------------------------------------------- */
function render() {
  if (!st.ready) return;
  const signedIn = !!store.uid && !!st.me;
  $("#meBtn").hidden = !signedIn; if (signedIn) $("#meBtn").textContent = initials(st.me.name) + " · " + ({ owner: "Owner", engineer: "Engineer", client: "Client", pending: "Pending" }[st.role] || "");
  $("#signinBtn").hidden = signedIn || store.kind === "demo" || st.view === "signin";
  renderNav();
  const v = $("#view"); const y = window.scrollY;
  const views = {
    home: () => isOwner() ? viewOwnerHome() : isEng() ? viewEngHome() : isClient() ? viewClientHome() : viewGuestHome(),
    showcase: viewShowcase, showcaseItem: viewShowcaseItem, designs: viewDesigns, quote: viewQuote, signin: viewSignin,
    studio: viewStudio, sites: viewSites, project: viewProject, labour: viewLabour, requests: viewRequests, more: viewMore, users: viewUsers, account: viewAccount,
    updates: viewUpdates, publicPreview: () => `<button class="back" data-v="more">‹ More</button><div class="msg warn" style="margin:0 0 12px">Preview of the guest home page</div>` + viewGuestHome()
  };
  const allowed = { guest: ["home", "showcase", "showcaseItem", "designs", "studio", "quote", "signin"], pending: ["home", "showcase", "showcaseItem", "designs", "studio", "quote", "account"],
    client: ["home", "project", "updates", "designs", "studio", "quote", "account", "showcase", "showcaseItem"], engineer: ["home", "sites", "project", "labour", "account", "designs", "studio"],
    owner: Object.keys(views) };
  if (!(allowed[st.role] || allowed.guest).includes(st.view)) st.view = "home";
  v.innerHTML = (views[st.view] || views.home)();
  if (st.view === "project" || st.view === "home") window.scrollTo(0, y);
  if (st.view === "home" && isOwner()) fillTodayAtt();
  if (st.view === "home" && isEng()) fillEngAtt();
  if (st.view === "labour" && (st.params.tab === "summary")) fillLabourSummary();
  if (st.view === "users") fillUsers();
}

/* ----------------------------------------------------------------------- */
/*  Events                                                                 */
/* ----------------------------------------------------------------------- */
document.addEventListener("click", async (ev) => {
  const t = ev.target.closest("button,a,[data-proj],[data-show],[data-design],[data-photo],[data-pubimg],[data-v2],li.click"); if (!t) return;
  const d = t.dataset;
  if (d.v2) return go(d.v2);
  if (d["3d"]) { st.params.svc = d["3d"]; const s = $("#form3dEl select[name=service]"); if (s) s.value = d["3d"]; $("#form3d")?.scrollIntoView({ behavior: "smooth" }); return; }
  if (d.v && d.vc) { $("#viewer").close(); return go(d.v); }
  if (d.v) { ev.preventDefault?.(); if (d.v === "users" || d.v === "designs" || d.v === "publicPreview" || d.v === "account") $("#viewer").open && $("#viewer").close(); return go(d.v); }
  if (d.proj) return openProject(d.proj, d.tab || "overview");
  if (d.tab && st.view === "project") { st.tab = d.tab; if (d.tab === "attendance") st.proj.attDraft = null; window.scrollTo(0, 0); return render(); }
  if (d.show) return go("showcaseItem", { id: d.show });
  if (d.sf) return go("showcase", { f: d.sf });
  if (d.design) return openDesign(d.design);
  if (d.room) return go("designs", { room: d.room });
  if (d.pubimg != null) { const s = st.showcase.find((x) => x.id === st.params.id); const v = $("#viewer"); v.querySelector("img").src = s.gallery[+d.pubimg]; v.querySelector(".vb").innerHTML = `<b>${esc(s.name)}</b><div class="acts"><button class="btn sm" data-vclose>Close</button></div>`; return v.showModal(); }
  if (d.photo) return openPhoto(d.photo);
  if (d.vclose != null) return $("#viewer").close();
  if (d.quotefor) { $("#viewer").close(); return go("quote", { service: "Design:" + d.quotefor }); }
  if (d.dedit) { $("#viewer").close(); return editDesign(d.dedit); }
  if (d.ddel) { $("#viewer").close(); if (await confirmDlg("Delete design?", "It will be removed from the public gallery.")) await run(() => store.deleteDesign(d.ddel), "Design deleted"); return; }
  if (d.phdel) { $("#viewer").close(); if (await confirmDlg("Delete photo?", "This can't be undone.")) await run(() => store.deletePhoto(st.proj.id, d.phdel), "Photo deleted"); return; }
  if (d.am) return go("signin", { mode: d.am });
  if (d.pf) return go("sites", { f: d.pf });
  if (d.qf) return go("requests", { f: d.qf });
  if (d.qdel) { if (await confirmDlg("Delete request?", "This can't be undone.")) await run(() => store.deleteQuote(d.qdel), "Request deleted"); return; }
  if (d.ltab) return go("labour", { tab: d.ltab });
  if (d.wedit) return editWorker(d.wedit);
  if (d.wdel) { $("#dlg").close(); if (await confirmDlg("Delete worker?", "Past attendance records keep the name.")) await run(() => store.deleteWorker(d.wdel), "Worker deleted"); return; }
  if (d.uedit) return editUser(d.uedit);
  if (d.editp) return editProject(d.editp);
  if (d.delp) { const p = projById(d.delp); if (await confirmDlg("Delete project?", `${p.name} with all its reports, photos and attendance will be deleted for everyone. This can't be undone.`)) { await run(() => store.deleteProject(d.delp), "Project deleted"); go("sites"); } return; }
  if (d.access) return editAccess(d.access);
  if (d.ms) return editMilestones(d.ms);
  if (d.pay) return editPayments(d.pay);
  if (d.unalloc) return run(() => store.saveWorker({ id: d.unalloc, projectId: "" }), "Removed from site");
  if (d.redit) return editReport(d.redit);
  if (d.rdel) { if (await confirmDlg("Delete report?", "This can't be undone.")) await run(() => store.deleteReport(st.proj.id, d.rdel), "Report deleted"); return; }
  if (d.attday) { const nd = addDays(st.proj.attDate, +d.attday); if (nd > today()) return; st.proj.attDate = nd; st.proj.att = null; st.proj.attDraft = null; subscribeAtt(); return render(); }
  if (d.s && t.parentElement?.dataset.w) { const wid = t.parentElement.dataset.w; st.proj.attDraft[wid] = { ...(st.proj.attDraft[wid] || {}), s: d.s }; [...t.parentElement.children].forEach((b) => b.classList.toggle("on", b === t)); updateAttSum(); return; }
  switch (t.id) {
    case "home": return go("home");
    case "signinBtn": return go("signin");
    case "meBtn": return go("account");
    case "newProject": return editProject(null);
    case "addDesign": return editDesign(null, "interior");
    case "add3d": return editDesign(null, "3d");
    case "go3dForm": return $("#form3d")?.scrollIntoView({ behavior: "smooth" });
    case "addWorker": return editWorker(null);
    case "allocCrew": return allocCrew();
    case "newReport": return editReport(null);
    case "saveAtt": return saveAtt();
    case "allP": { const p = projById(st.proj.id); for (const w of st.workers.filter((x) => x.projectId === p.id && x.active !== false)) st.proj.attDraft[w.id] = { ...(st.proj.attDraft[w.id] || {}), s: "P" }; return render(); }
    case "csvLab": { const csv = st.labCsv.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `labour-${st.params.ym || today().slice(0, 7)}.csv`; a.click(); return; }
    case "editMe": { const v = await dialog({ title: "My details", fields: [{ name: "name", label: "Name", value: st.me?.name, required: true, max: 60 }, { name: "phone", label: "Mobile", type: "tel", value: st.me?.phone, max: 20 }], ok: "Save" }); if (v) await run(() => store.saveMyProfile(v), "Saved"); return; }
    case "claimOwner": { const v = await dialog({ title: "Owner access", text: "Enter the owner PIN set in the Firebase console.", fields: [{ name: "p", label: "PIN", type: "password", required: true }], ok: "Confirm" }); if (v) toast((await store.claimOwner(v.p)) ? "You are now the owner" : "Wrong PIN"); return; }
    case "signout": if (await dialog({ title: "Sign out?", ok: "Sign out" })) { await store.signOut(); location.reload(); } return;
    case "forgot": { ev.preventDefault(); const email = $("#authForm").elements.email.value.trim(); if (!email) return go("signin", { err: "Enter your email first, then tap Forgot password." }); try { await store.resetPassword(email); go("signin", { info: "Password reset email sent." }); } catch (e) { go("signin", { err: AUTH_ERR[e.code] || "Couldn't send the email." }); } return; }
    case "resetDemo": if (await confirmDlg("Reset demo data?", "All demo changes on this device will be replaced with the sample data.", "Reset")) { store.resetDemo(); location.reload(); } return;
  }
});
function updateAttSum() {
  const c = countAtt(st.proj.attDraft); const b = document.querySelectorAll("#view .sum b");
  if (b.length >= 3) { b[0].textContent = c.P; b[1].textContent = c.H; b[2].textContent = c.A; }
}
document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.dataset.ot) { const id = t.dataset.ot; st.proj.attDraft[id] = { ...(st.proj.attDraft[id] || {}), ot: t.value }; }
  if (t.id === "wq") { st.params.q = t.value; const pos = t.selectionStart; render(); const n = $("#wq"); n.focus(); n.setSelectionRange(pos, pos); }
});
document.addEventListener("change", async (ev) => {
  const t = ev.target;
  if (t.dataset.move != null && t.dataset.move) return run(() => store.saveWorker({ id: t.dataset.move, projectId: t.value }), "Allocation updated");
  if (t.dataset.qstat) return run(() => store.updateQuote(t.dataset.qstat, { status: t.value }), "Status updated");
  if (t.dataset.pubtoggle) return run(() => store.setPhotoPublic(st.proj.id, t.dataset.pubtoggle, t.checked), t.checked ? "Shown on public page" : "Hidden from public page");
  if (t.id === "phFiles" && t.files.length) { const files = [...t.files]; await uploadPhotos(st.proj.id, files, $("#phCap").value.trim(), $("#phDate").value || today()); return; }
  if (t.id === "lsMonth") { st.params.ym = t.value; return fillLabourSummary(); }
  if (t.id === "lsSite") { st.params.lp = t.value; return fillLabourSummary(); }
  if (t.id === "asUser") { store.switchUser(t.value || null); location.reload(); }
});
document.addEventListener("submit", (ev) => {
  if (ev.target.id === "quoteForm") { ev.preventDefault(); submitQuote(ev.target); }
  if (ev.target.id === "form3dEl") { ev.preventDefault(); submit3d(ev.target); }
  if (ev.target.id === "authForm") { ev.preventDefault(); submitAuth(ev.target); }
});
$("#viewer").addEventListener("click", (e) => { if (e.target.id === "viewer") $("#viewer").close(); });

let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstall = e; $("#installBtn").hidden = false; });
$("#installBtn").addEventListener("click", async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $("#installBtn").hidden = true; });

/* ----------------------------------------------------------------------- */
/*  Start                                                                  */
/* ----------------------------------------------------------------------- */
(async function start() {
  try { await store.init(); }
  catch (e) { console.error(e); $("#view").innerHTML = `<div class="card"><h2>Can't connect</h2><p class="muted">Check your internet connection and try again.</p><button class="btn pri" onclick="location.reload()">Retry</button></div>`; return; }
  if (store.kind === "demo") {
    $("#demo").style.display = "flex";
    const roleName = { owner: "Owner", engineer: "Site engineer", client: "Client", pending: "Pending sign-up" };
    $("#asUser").innerHTML = `<option value="">Guest (not signed in)</option>` + store.demoUsers().map((u) => `<option value="${esc(u.uid)}" ${u.uid === store.uid ? "selected" : ""}>${esc(roleName[u.role] || u.role)} – ${esc(u.name)}</option>`).join("");
  }
  let subs = [];
  const startRole = () => {
    for (const u of subs) u?.(); subs = [];
    subs.push(store.subscribeShowcase((s) => { st.showcase = s; render(); }));
    subs.push(store.subscribeDesigns((d) => { st.designs = d; render(); }));
    if (["owner", "engineer", "client"].includes(st.role)) subs.push(store.subscribeProjects((p) => { st.projects = p; render(); }));
    if (["owner", "engineer"].includes(st.role)) subs.push(store.subscribeWorkers((w) => { st.workers = w; render(); }));
    if (st.role === "owner") subs.push(store.subscribeQuotes((q) => { st.quotes = q; render(); }));
  };
  if (store.uid) {
    let first = true;
    store.subscribeMe((me) => {
      const prev = st.role; st.me = me; st.role = me?.role || "pending"; store.role = st.role;
      if (first || prev !== st.role) { first = false; st.projects = []; st.workers = []; st.quotes = []; startRole(); }
      st.ready = true; render();
    });
  } else { st.role = "guest"; startRole(); st.ready = true; render(); }
})();
