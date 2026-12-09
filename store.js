// Data layer for Architecton: one interface, two back ends.
//  - FirebaseStore: live shared data in Cloud Firestore (real use)
//  - LocalStore:    sample data kept in this browser (demo / preview)
//
// Collections
//  users/{uid}            name, email, phone, role: owner|engineer|client|pending, projects:[id]
//  projects/{id}          name, clientName, location, type, status, startDate, endDate, contractValue,
//                         progress, summary, cover, public, clientUids[], engineerUids[], milestones[], payments[]
//    reports/{id}         date, progress, workDone, nextPlan, issues, weather, manpower, by, byName, createdAt
//    photos/{id}          date, caption, thumb, public, by, byName, createdAt      (full image in photoData/{id})
//    attendance/{date}    date, records:{workerId:{n,t,s:P|H|A,ot}}, by, byName, updatedAt
//  workers/{id}           name, trade, phone, dayRate, projectId, active
//  showcase/{projectId}   public copy of a project for guests (no money figures)
//  designs/{id}           title, style, room, description, image, thumb
//  quotes/{id}            name, phone, email, service, location, area, budget, message, status, createdAt
//  secret/owner           pin (never readable from the app)
import { demoArt, today, addDays } from "./util.js";

const PUBLIC_FIELDS = ["name", "location", "type", "status", "startDate", "endDate", "progress", "summary", "cover", "builtUp", "floors"];
export const showcaseOf = (p, gallery = []) => {
  const s = {}; for (const k of PUBLIC_FIELDS) s[k] = p[k] ?? ""; s.gallery = gallery.slice(0, 8); return s;
};

/* ======================================================================== */
/*  Local demo store                                                        */
/* ======================================================================== */
export class LocalStore {
  constructor() {
    this.kind = "demo"; this.key = "architecton-demo-in-v2"; this.listeners = new Set();
    window.addEventListener("storage", (e) => { if (e.key === this.key) this._emit(); });
  }
  _load() { try { return JSON.parse(localStorage.getItem(this.key)) || null; } catch { return this._mem || null; } }
  _save(db) { this._mem = db; try { localStorage.setItem(this.key, JSON.stringify(db)); } catch { /* full or blocked: keep in memory */ } this._emit(); }
  _db() { let db = this._load(); if (!db) { db = seed(); this._save(db); } return db; }
  _emit() { for (const fn of [...this.listeners]) { try { fn(); } catch (e) { console.error(e); } } }
  _sub(fn) { this.listeners.add(fn); fn(); return () => this.listeners.delete(fn); }
  _id(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  async init() {
    let uid = null; try { uid = localStorage.getItem("architecton-demo-uid"); } catch {}
    this._db(); this.uid = uid && uid !== "guest" ? uid : null; return this.uid;
  }
  demoUsers() { return Object.entries(this._db().users).map(([uid, u]) => ({ uid, name: u.name, role: u.role })); }
  switchUser(uid) { this.uid = uid; try { localStorage.setItem("architecton-demo-uid", uid || "guest"); } catch {} this._emit(); }
  resetDemo() { try { localStorage.removeItem(this.key); } catch {} this._mem = null; this._db(); this._emit(); }
  async signIn() { throw Object.assign(new Error("demo"), { code: "demo" }); }
  async signUp() { throw Object.assign(new Error("demo"), { code: "demo" }); }
  async resetPassword() {}
  async signOut() { this.switchUser(null); }

  subscribeMe(cb) { return this._sub(() => cb(this.uid ? this._db().users[this.uid] || null : null)); }
  async saveMyProfile(patch) { const db = this._db(); Object.assign(db.users[this.uid], patch); this._save(db); }
  async claimOwner(pin) { if (String(pin) !== "1234") return false; const db = this._db(); db.users[this.uid].role = "owner"; this._save(db); return true; }
  async listUsers() { return Object.entries(this._db().users).map(([uid, u]) => ({ uid, ...u })); }
  async setUserAccess(uid, role, projects) {
    const db = this._db(); const u = db.users[uid]; if (!u) return;
    u.role = role; u.projects = projects;
    for (const p of Object.values(db.projects)) {
      p.clientUids = (p.clientUids || []).filter((x) => x !== uid); p.engineerUids = (p.engineerUids || []).filter((x) => x !== uid);
      if (projects.includes(p.id)) { if (role === "client") p.clientUids.push(uid); if (role === "engineer") p.engineerUids.push(uid); }
    }
    this._save(db);
  }

  _visible(db) {
    const u = this.uid && db.users[this.uid]; if (!u) return [];
    const all = Object.values(db.projects);
    if (u.role === "owner") return all;
    if (u.role === "engineer") return all.filter((p) => (p.engineerUids || []).includes(this.uid));
    if (u.role === "client") return all.filter((p) => (p.clientUids || []).includes(this.uid));
    return [];
  }
  subscribeProjects(cb) { return this._sub(() => cb(this._visible(this._db()))); }
  async saveProject(p) {
    const db = this._db(); const id = p.id || this._id("p");
    const prev = db.projects[id] || { clientUids: [], engineerUids: [], milestones: [], payments: [], createdAt: Date.now() };
    db.projects[id] = { ...prev, ...p, id, updatedAt: Date.now() };
    this._syncShowcase(db, id); this._save(db); return id;
  }
  async deleteProject(id) {
    const db = this._db(); delete db.projects[id]; delete db.showcase[id]; delete db.reports[id];
    for (const ph of Object.keys(db.photos[id] || {})) delete db.photoData[ph];
    delete db.photos[id];
    for (const k of Object.keys(db.attendance)) if (k.startsWith(id + "|")) delete db.attendance[k];
    for (const w of Object.values(db.workers)) if (w.projectId === id) w.projectId = "";
    this._save(db);
  }
  _syncShowcase(db, id) {
    const p = db.projects[id];
    if (!p || !p.public) { delete db.showcase[id]; return; }
    const gal = Object.values(db.photos[id] || {}).filter((x) => x.public).sort((a, b) => b.createdAt - a.createdAt).map((x) => x.thumb);
    db.showcase[id] = { ...showcaseOf(p, gal), id };
  }
  subscribeShowcase(cb) { return this._sub(() => cb(Object.values(this._db().showcase))); }

  subscribeDesigns(cb) { return this._sub(() => cb(Object.values(this._db().designs).sort((a, b) => b.createdAt - a.createdAt))); }
  async saveDesign(d) { const db = this._db(); const id = d.id || this._id("d"); db.designs[id] = { ...(db.designs[id] || { createdAt: Date.now() }), ...d, id }; this._save(db); }
  async deleteDesign(id) { const db = this._db(); delete db.designs[id]; this._save(db); }

  async submitQuote(q) { const db = this._db(); const id = this._id("q"); db.quotes[id] = { ...q, id, status: "New", createdAt: Date.now() }; this._save(db); }
  subscribeQuotes(cb) { return this._sub(() => cb(Object.values(this._db().quotes).sort((a, b) => b.createdAt - a.createdAt))); }
  async updateQuote(id, patch) { const db = this._db(); Object.assign(db.quotes[id], patch); this._save(db); }
  async deleteQuote(id) { const db = this._db(); delete db.quotes[id]; this._save(db); }

  subscribeWorkers(cb) { return this._sub(() => cb(Object.values(this._db().workers).sort((a, b) => a.name.localeCompare(b.name)))); }
  async saveWorker(w) { const db = this._db(); const id = w.id || this._id("w"); db.workers[id] = { active: true, projectId: "", ...(db.workers[id] || {}), ...w, id }; this._save(db); }
  async deleteWorker(id) { const db = this._db(); delete db.workers[id]; this._save(db); }

  subscribeAttendance(pid, date, cb) { return this._sub(() => cb(this._db().attendance[pid + "|" + date] || null)); }
  async saveAttendance(pid, date, records, byName) {
    const db = this._db(); db.attendance[pid + "|" + date] = { date, records, by: this.uid, byName, updatedAt: Date.now() }; this._save(db);
  }
  async attendanceRange(pid, from, to) {
    const db = this._db(); const out = [];
    for (const [k, v] of Object.entries(db.attendance)) { const [p, d] = k.split("|"); if ((!pid || p === pid) && d >= from && d <= to) out.push({ ...v, projectId: p }); }
    return out;
  }

  subscribeReports(pid, cb) { return this._sub(() => cb(Object.values(this._db().reports[pid] || {}).sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt)))); }
  async saveReport(pid, r) {
    const db = this._db(); const id = r.id || this._id("r"); db.reports[pid] ||= {};
    db.reports[pid][id] = { ...(db.reports[pid][id] || { createdAt: Date.now(), by: this.uid }), ...r, id };
    if (r.progress != null && db.projects[pid]) { db.projects[pid].progress = r.progress; this._syncShowcase(db, pid); }
    this._save(db);
  }
  async deleteReport(pid, id) { const db = this._db(); delete db.reports[pid][id]; this._save(db); }

  subscribePhotos(pid, cb) { return this._sub(() => cb(Object.values(this._db().photos[pid] || {}).sort((a, b) => b.createdAt - a.createdAt))); }
  async addPhoto(pid, ph, full) {
    const db = this._db(); const id = this._id("ph"); db.photos[pid] ||= {};
    db.photos[pid][id] = { ...ph, id, by: this.uid, createdAt: Date.now() }; db.photoData[id] = full; this._syncShowcase(db, pid); this._save(db);
  }
  async getPhotoFull(pid, id) { return this._db().photoData[id] || this._db().photos[pid]?.[id]?.thumb; }
  async setPhotoPublic(pid, id, pub) { const db = this._db(); db.photos[pid][id].public = pub; this._syncShowcase(db, pid); this._save(db); }
  async deletePhoto(pid, id) { const db = this._db(); delete db.photos[pid][id]; delete db.photoData[id]; this._syncShowcase(db, pid); this._save(db); }
}

/* ---------------- demo seed data (sample only) ---------------- */
function seed() {
  const t = today();
  const users = {
    uOwner: { name: "Subin", email: "info@architecton.in", role: "owner", projects: [] },
    uEng: { name: "Anoop Krishnan", email: "anoop@architecton.in", role: "engineer", projects: ["p1", "p2"] },
    uClient: { name: "Arun Menon", email: "arun@example.com", role: "client", projects: ["p1"] },
    uPend: { name: "Priya Nair", email: "priya@example.com", role: "pending", projects: [] }
  };
  const ms = (arr) => arr.map(([name, done]) => ({ name, done }));
  const pay = (cv, rows) => rows.map(([label, pct, ago, paid]) => ({ label: `${label} (${pct}%)`, amount: Math.round(cv * pct / 100), date: ago == null ? "" : addDays(t, ago), paid }));
  const projects = {
    p1: { id: "p1", name: "Menon Residence – G+1", clientName: "Arun Menon", location: "Green Meadows Layout", type: "Residential house", status: "In progress",
      startDate: addDays(t, -140), endDate: addDays(t, 220), contractValue: 5800000, builtUp: 2450, floors: "G+1", progress: 38, public: true, cover: demoArt(0, "house"),
      summary: "4 BHK contemporary house, 2,450 sq ft, with car porch, sit-out and terrace garden.", clientUids: ["uClient"], engineerUids: ["uEng"],
      milestones: ms([["Agreement & plan approval", 1], ["Site clearing & setting out", 1], ["Foundation", 1], ["Plinth beam", 1], ["Walls up to lintel", 1], ["Roof slab", 0], ["First floor structure", 0], ["Plastering", 0], ["Electrical & plumbing", 0], ["Flooring & tiling", 0], ["Doors, windows & painting", 0], ["Handover", 0]]),
      payments: pay(5800000, [["Advance on agreement", 10, -140, true], ["Foundation complete", 15, -95, true], ["Plinth beam complete", 10, -60, true], ["Lintel level", 10, -12, false], ["Roof slab casting", 15, 25, false], ["Plastering complete", 15, null, false], ["Flooring complete", 15, null, false], ["Handover", 10, null, false]]) },
    p2: { id: "p2", name: "Thomas Villa – Interiors", clientName: "Joseph Thomas", location: "Lake View Enclave", type: "Interior design", status: "In progress",
      startDate: addDays(t, -35), endDate: addDays(t, 45), contractValue: 1450000, builtUp: 2100, floors: "G+1", progress: 62, public: true, cover: demoArt(4, "interior"),
      summary: "Full home interiors: modular kitchen, wardrobes, false ceiling, TV unit and pooja room.", clientUids: [], engineerUids: ["uEng"],
      milestones: ms([["Design & 3D approval", 1], ["False ceiling", 1], ["Modular kitchen", 0], ["Wardrobes & TV unit", 0], ["Pooja room", 0], ["Lighting & handover", 0]]),
      payments: pay(1450000, [["Advance on design approval", 40, -35, true], ["Material delivery", 40, -4, true], ["Handover", 20, null, false]]) },
    p3: { id: "p3", name: "Rahman House – Renovation", clientName: "Faisal Rahman", location: "Old Market Road", type: "Renovation / extension", status: "On hold",
      startDate: addDays(t, -25), endDate: addDays(t, 75), contractValue: 980000, builtUp: 1200, floors: "Ground only", progress: 12, public: false, cover: demoArt(2, "house"),
      summary: "Kitchen extension, new bathrooms and re-flooring.", clientUids: [], engineerUids: [],
      milestones: ms([["Demolition", 1], ["Kitchen extension", 0], ["Bathrooms", 0], ["Flooring", 0], ["Painting", 0]]), payments: [] }
  };
  const showcase = {};
  const team = [["Raju", "Mason", 1000], ["Suresh", "Mason", 1000], ["Manoj", "Bar bender", 950], ["Bijoy", "Centring / shuttering", 950], ["Sajan", "Carpenter", 1050], ["Vinod", "Electrician", 1000], ["Shibu", "Plumber", 1000], ["Ramesh", "Helper", 750], ["Lakshmi", "Helper", 700], ["Dileep", "Painter", 900], ["Ajith", "Helper", 750]];
  const workers = {};
  team.forEach(([n, tr, rate], i) => { const id = "w" + (i + 1); workers[id] = { id, name: n, trade: tr, phone: "", dayRate: rate, projectId: i < 7 || i === 8 ? "p1" : (i < 10 ? "p2" : ""), active: true }; });
  const attendance = {};
  for (let d = 1; d <= 14; d++) {
    const date = addDays(t, -d); if (new Date(date + "T00:00:00Z").getUTCDay() === 0) continue; // Sunday off
    for (const pid of ["p1", "p2"]) {
      const recs = {};
      for (const w of Object.values(workers)) if (w.projectId === pid) { const k = Number(w.id.slice(1)); recs[w.id] = { n: w.name, t: w.trade, s: (d + k * 3) % 11 === 0 ? "A" : ((d + k) % 8 === 0 ? "H" : "P"), ot: d % 4 === 0 && k < 5 ? 2 : 0 }; }
      attendance[pid + "|" + date] = { date, records: recs, by: "uEng", byName: "Anoop Krishnan", updatedAt: Date.now() - d * 86400000 };
    }
  }
  const reports = { p1: {}, p2: {} };
  [[1, 38, "Ground floor lintel concreting completed for all openings. Wall above lintel started on north side.", "Complete walls up to roof level; start roof slab centring on Monday.", "", "Sunny"],
   [5, 35, "Ground floor walls up to lintel level done (90%). Electrical conduits fixed in walls.", "Lintel concreting.", "Cement delivery late by one day.", "Cloudy"],
   [12, 31, "Plinth beam cured. Basement filling and PCC for flooring completed.", "Start ground floor brickwork.", "", "Light rain in the evening"]].forEach(([ago, prog, wd, np, iss, we], i) => {
    reports.p1["r" + i] = { id: "r" + i, date: addDays(t, -ago), progress: prog, workDone: wd, nextPlan: np, issues: iss, weather: we, manpower: 8, by: "uEng", byName: "Anoop Krishnan", createdAt: Date.now() - ago * 86400000 };
  });
  reports.p2.r9 = { id: "r9", date: addDays(t, -2), progress: 62, workDone: "Gypsum false ceiling completed in living and dining. Kitchen base cabinets delivered.", nextPlan: "Install kitchen carcasses and countertop template.", issues: "Client to confirm wardrobe laminate colour.", weather: "Indoor work", manpower: 3, by: "uEng", byName: "Anoop Krishnan", createdAt: Date.now() - 2 * 86400000 };
  const photos = { p1: {}, p2: {} };
  ["Lintel concreting", "Ground floor walls", "Plinth beam", "Foundation"].forEach((cap, i) => { const id = "ph1" + i; photos.p1[id] = { id, date: addDays(t, -i * 4 - 1), caption: cap, thumb: demoArt(i + 1, "house"), public: i < 2, by: "uEng", byName: "Anoop Krishnan", createdAt: Date.now() - (i * 4 + 1) * 86400000 }; });
  ["Living room false ceiling", "Kitchen cabinets"].forEach((cap, i) => { const id = "ph2" + i; photos.p2[id] = { id, date: addDays(t, -i * 3 - 2), caption: cap, thumb: demoArt(i + 3, "interior"), public: true, by: "uEng", byName: "Anoop Krishnan", createdAt: Date.now() - (i * 3 + 2) * 86400000 }; });
  const designs = {};
  [["Contemporary house elevation", "Contemporary", "Elevation", "house"], ["Box-type modern elevation", "Modern", "Elevation", "house"], ["Living room with false ceiling", "Modern", "Living room", "interior"], ["L-shaped modular kitchen", "Modern", "Kitchen", "interior"], ["Teak pooja room", "Traditional", "Pooja room", "interior"], ["Master bedroom with wardrobe", "Minimal", "Bedroom", "interior"], ["Dining with crockery unit", "Warm modern", "Dining", "interior"]].forEach(([title, style, room, kind], i) => {
    const id = "d" + i; designs[id] = { id, title, style, room, description: kind === "house" ? `${style} elevation concept with sit-out, car porch and clean lines.` : `${style} ${room.toLowerCase()} concept with custom joinery and layered lighting.`, image: demoArt(i, kind), thumb: demoArt(i, kind), createdAt: Date.now() - i * 1000 };
  });
  [["Contemporary villa – 3D elevation", "Exterior 3D elevation", "Sample work", "house"], ["Night view – 3D elevation", "Exterior 3D elevation", "Sample work", "house"], ["Living & dining 3D view", "Interior 3D views", "Sample work", "interior"], ["Modular kitchen 3D view", "Interior 3D views", "Sample work", "interior"]].forEach(([title, room, style, kind], i) => {
    const id = "t" + i; designs[id] = { id, cat: "3d", title, room, style, description: "Photo-realistic render prepared from the client's plan.", image: demoArt(i + 2, kind), thumb: demoArt(i + 2, kind), createdAt: Date.now() - (10 + i) * 1000 };
  });
  const quotes = { q1: { id: "q1", name: "Rahul Varma", phone: "+91 98470 00000", email: "rahul@example.com", service: "New house construction", location: "Riverside Colony", plot: "6 cents", builtUp: "2000 sq ft", floors: "G+1", budget: "₹50 lakh – 1 crore", hasPlan: "No", message: "Planning a 4 BHK house with car porch. Need plan, approval and construction.", status: "New", createdAt: Date.now() - 3600000 } };
  const db = { users, projects, showcase, workers, attendance, reports, photos, photoData: {}, designs, quotes };
  for (const id of Object.keys(projects)) {
    const p = projects[id]; if (!p.public) continue;
    const gal = Object.values(photos[id] || {}).filter((x) => x.public).map((x) => x.thumb);
    showcase[id] = { ...showcaseOf(p, gal), id };
  }
  return db;
}

/* ======================================================================== */
/*  Firebase store                                                          */
/* ======================================================================== */
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";

export class FirebaseStore {
  constructor(config) { this.kind = "firebase"; this.config = config; this.role = null; }
  async init() {
    const [{ initializeApp }, auth, fs] = await Promise.all([import(FB + "firebase-app.js"), import(FB + "firebase-auth.js"), import(FB + "firebase-firestore.js")]);
    this.fs = fs; this.fa = auth;
    const app = initializeApp(this.config);
    this.auth = auth.getAuth(app); this.db = fs.getFirestore(app);
    await auth.setPersistence(this.auth, auth.browserLocalPersistence);
    const user = await new Promise((res) => { const off = auth.onAuthStateChanged(this.auth, (u) => { off(); res(u); }); });
    this.uid = user ? user.uid : null; this.email = user ? user.email : null;
    return this.uid;
  }
  async signIn(email, pw) { const c = await this.fa.signInWithEmailAndPassword(this.auth, email, pw); this.uid = c.user.uid; this.email = c.user.email; return this.uid; }
  async signUp(email, pw, name, phone) {
    const c = await this.fa.createUserWithEmailAndPassword(this.auth, email, pw); this.uid = c.user.uid; this.email = c.user.email;
    await this.fs.setDoc(this._d("users", this.uid), { name, phone: phone || "", email, role: "pending", projects: [], createdAt: this.fs.serverTimestamp() });
    return this.uid;
  }
  async resetPassword(email) { await this.fa.sendPasswordResetEmail(this.auth, email); }
  async signOut() { await this.fa.signOut(this.auth); this.uid = null; }

  _d(...p) { return this.fs.doc(this.db, ...p); }
  _c(...p) { return this.fs.collection(this.db, ...p); }
  _ms(t) { return t && typeof t.toMillis === "function" ? t.toMillis() : (t ?? null); }
  _rows(qs) { return qs.docs.map((d) => { const x = d.data(); for (const k of ["createdAt", "updatedAt"]) if (k in x) x[k] = this._ms(x[k]); return { ...x, id: d.id }; }); }
  _err(cb, empty) { return (e) => { console.error(e); cb(empty); }; }

  subscribeMe(cb) {
    return this.fs.onSnapshot(this._d("users", this.uid), (s) => { const u = s.exists() ? s.data() : null; this.role = u?.role || null; this.myProjects = u?.projects || []; cb(u); }, this._err(cb, null));
  }
  async saveMyProfile(patch) { const clean = {}; for (const k of ["name", "phone"]) if (k in patch) clean[k] = patch[k]; await this.fs.updateDoc(this._d("users", this.uid), clean); }
  async claimOwner(pin) {
    try { await this.fs.updateDoc(this._d("users", this.uid), { role: "owner", pin: String(pin) }); await this.fs.updateDoc(this._d("users", this.uid), { pin: this.fs.deleteField() }); return true; }
    catch (e) { console.warn(e); return false; }
  }
  async listUsers() { return this._rows(await this.fs.getDocs(this._c("users"))).map((u) => ({ ...u, uid: u.id })); }
  async setUserAccess(uid, role, projects) {
    const { writeBatch, arrayUnion, arrayRemove } = this.fs;
    const all = this._rows(await this.fs.getDocs(this._c("projects")));
    const b = writeBatch(this.db);
    b.update(this._d("users", uid), { role, projects });
    for (const p of all) {
      const upd = { clientUids: arrayRemove(uid), engineerUids: arrayRemove(uid) };
      b.update(this._d("projects", p.id), upd);
    }
    await b.commit();
    const b2 = writeBatch(this.db);
    for (const pid of projects) {
      if (role === "client") b2.update(this._d("projects", pid), { clientUids: arrayUnion(uid) });
      if (role === "engineer") b2.update(this._d("projects", pid), { engineerUids: arrayUnion(uid) });
    }
    await b2.commit();
  }

  subscribeProjects(cb) {
    const { query, where, onSnapshot } = this.fs;
    let q = this._c("projects");
    if (this.role === "engineer") q = query(q, where("engineerUids", "array-contains", this.uid));
    else if (this.role === "client") q = query(q, where("clientUids", "array-contains", this.uid));
    else if (this.role !== "owner") { cb([]); return () => {}; }
    return onSnapshot(q, (qs) => cb(this._rows(qs)), this._err(cb, []));
  }
  async saveProject(p) {
    const { setDoc, serverTimestamp } = this.fs;
    const data = { ...p }; delete data.id; data.updatedAt = serverTimestamp();
    let id = p.id;
    if (!id) { const ref = this.fs.doc(this._c("projects")); id = ref.id; Object.assign(data, { clientUids: [], engineerUids: [], milestones: data.milestones || [], payments: data.payments || [], createdAt: serverTimestamp() }); }
    await setDoc(this._d("projects", id), data, { merge: true });
    await this._syncShowcase(id);
    return id;
  }
  async deleteProject(id) {
    const { getDocs, deleteDoc } = this.fs;
    for (const sub of ["reports", "photos", "attendance"]) {
      const qs = await getDocs(this._c("projects", id, sub));
      for (const d of qs.docs) { if (sub === "photos") await deleteDoc(this._d("photoData", d.id)).catch(() => {}); await deleteDoc(d.ref); }
    }
    await deleteDoc(this._d("showcase", id)).catch(() => {});
    await deleteDoc(this._d("projects", id));
  }
  async _syncShowcase(id) {
    if (this.role !== "owner" && this.role !== "engineer") return;
    try {
      const s = await this.fs.getDoc(this._d("projects", id)); const p = s.data();
      if (!p || !p.public) { if (this.role === "owner") await this.fs.deleteDoc(this._d("showcase", id)); return; }
      const { query, where, getDocs } = this.fs;
      const ph = this._rows(await getDocs(query(this._c("projects", id, "photos"), where("public", "==", true))));
      ph.sort((a, b) => b.createdAt - a.createdAt);
      await this.fs.setDoc(this._d("showcase", id), showcaseOf(p, ph.map((x) => x.thumb)));
    } catch (e) { console.warn("showcase", e); }
  }
  subscribeShowcase(cb) { return this.fs.onSnapshot(this._c("showcase"), (qs) => cb(this._rows(qs)), this._err(cb, [])); }

  subscribeDesigns(cb) { return this.fs.onSnapshot(this._c("designs"), (qs) => cb(this._rows(qs).sort((a, b) => b.createdAt - a.createdAt)), this._err(cb, [])); }
  async saveDesign(d) {
    const data = { ...d }; delete data.id;
    if (d.id) await this.fs.updateDoc(this._d("designs", d.id), data);
    else await this.fs.setDoc(this.fs.doc(this._c("designs")), { ...data, createdAt: this.fs.serverTimestamp() });
  }
  async deleteDesign(id) { await this.fs.deleteDoc(this._d("designs", id)); }

  async submitQuote(q) { await this.fs.setDoc(this.fs.doc(this._c("quotes")), { ...q, status: "New", createdAt: this.fs.serverTimestamp() }); }
  subscribeQuotes(cb) { return this.fs.onSnapshot(this._c("quotes"), (qs) => cb(this._rows(qs).sort((a, b) => b.createdAt - a.createdAt)), this._err(cb, [])); }
  async updateQuote(id, patch) { await this.fs.updateDoc(this._d("quotes", id), patch); }
  async deleteQuote(id) { await this.fs.deleteDoc(this._d("quotes", id)); }

  subscribeWorkers(cb) { return this.fs.onSnapshot(this._c("workers"), (qs) => cb(this._rows(qs).sort((a, b) => a.name.localeCompare(b.name))), this._err(cb, [])); }
  async saveWorker(w) {
    const data = { ...w }; delete data.id;
    if (w.id) await this.fs.setDoc(this._d("workers", w.id), data, { merge: true });
    else await this.fs.setDoc(this.fs.doc(this._c("workers")), { active: true, projectId: "", ...data });
  }
  async deleteWorker(id) { await this.fs.deleteDoc(this._d("workers", id)); }

  subscribeAttendance(pid, date, cb) { return this.fs.onSnapshot(this._d("projects", pid, "attendance", date), (s) => cb(s.exists() ? s.data() : null), this._err(cb, null)); }
  async saveAttendance(pid, date, records, byName) {
    await this.fs.setDoc(this._d("projects", pid, "attendance", date), { date, records, by: this.uid, byName, updatedAt: this.fs.serverTimestamp() });
  }
  async attendanceRange(pid, from, to) {
    const { query, where, getDocs, collectionGroup } = this.fs;
    if (pid) {
      const qs = await getDocs(query(this._c("projects", pid, "attendance"), where("date", ">=", from), where("date", "<=", to)));
      return qs.docs.map((d) => ({ ...d.data(), projectId: pid }));
    }
    const qs = await getDocs(query(collectionGroup(this.db, "attendance"), where("date", ">=", from), where("date", "<=", to)));
    return qs.docs.map((d) => ({ ...d.data(), projectId: d.ref.parent.parent.id }));
  }

  subscribeReports(pid, cb) {
    return this.fs.onSnapshot(this._c("projects", pid, "reports"), (qs) => cb(this._rows(qs).sort((a, b) => (b.date + (b.createdAt || 0)).localeCompare(a.date + (a.createdAt || 0)))), this._err(cb, []));
  }
  async saveReport(pid, r) {
    const data = { ...r }; delete data.id;
    if (r.id) await this.fs.updateDoc(this._d("projects", pid, "reports", r.id), data);
    else await this.fs.setDoc(this.fs.doc(this._c("projects", pid, "reports")), { ...data, by: this.uid, createdAt: this.fs.serverTimestamp() });
    if (r.progress != null) { await this.fs.updateDoc(this._d("projects", pid), { progress: r.progress, updatedAt: this.fs.serverTimestamp() }); await this._syncShowcase(pid); }
  }
  async deleteReport(pid, id) { await this.fs.deleteDoc(this._d("projects", pid, "reports", id)); }

  subscribePhotos(pid, cb) { return this.fs.onSnapshot(this._c("projects", pid, "photos"), (qs) => cb(this._rows(qs).sort((a, b) => b.createdAt - a.createdAt)), this._err(cb, [])); }
  async addPhoto(pid, ph, full) {
    const ref = this.fs.doc(this._c("projects", pid, "photos"));
    await this.fs.setDoc(this._d("photoData", ref.id), { projectId: pid, data: full });
    await this.fs.setDoc(ref, { ...ph, by: this.uid, createdAt: this.fs.serverTimestamp() });
    if (ph.public) await this._syncShowcase(pid);
  }
  async getPhotoFull(pid, id) { const s = await this.fs.getDoc(this._d("photoData", id)); return s.exists() ? s.data().data : null; }
  async setPhotoPublic(pid, id, pub) { await this.fs.updateDoc(this._d("projects", pid, "photos", id), { public: pub }); await this._syncShowcase(pid); }
  async deletePhoto(pid, id) { await this.fs.deleteDoc(this._d("projects", pid, "photos", id)); await this.fs.deleteDoc(this._d("photoData", id)).catch(() => {}); await this._syncShowcase(pid); }
}
