// ---------------------------------------------------------------------------
// Architecton – configuration
//
// firebaseConfig: paste the web app config from Firebase console → Project
// settings → Your apps. Leave it as null to run in DEMO MODE (sample data saved
// on this device only).
// ---------------------------------------------------------------------------
export const firebaseConfig = {
  apiKey: "AIzaSyC_QY7UNmdioFqyJ7tgke2qm4i8sL1myaM",
  authDomain: "architecton-35e36.firebaseapp.com",
  projectId: "architecton-35e36",
  storageBucket: "architecton-35e36.firebasestorage.app",
  messagingSenderId: "522934143356",
  appId: "1:522934143356:web:ec4eef705a808cd7d77cf9"
};

// Company details shown to guests.
export const company = {
  name: "Architecton Construction & Interiors",
  tagline: "Your Vision, Our Mission",
  about: "We design and build homes in and around Thuckalay – from plan approval and foundation to interiors and handover – with regular updates you can follow on your phone.",
  phone: "+918056649873",          // used for the Call button
  phoneDisplay: "+91 80566 49873",
  whatsapp: "918056649873",        // international format, digits only
  email: "info@architecton.in",
  website: "https://www.architecton.in",
  address: "Thuckalay, Kanyakumari District, Tamil Nadu, India",
  services: ["New house construction", "House renovation / extension", "Interior design", "Modular kitchen & wardrobes", "Elevation design", "Commercial building", "Other"]
};

// Freelance 3D design service (its own menu for guests).
export const threeD = {
  intro: "Photo-realistic 3D views of your house and interiors before you build – for homeowners, builders and architects anywhere. Send your plan or a rough sketch; we deliver online.",
  services: [
    ["Exterior 3D elevation", "Day and night views of your house front, with materials and colours you can change before construction."],
    ["Interior 3D views", "Living, kitchen, bedroom and pooja room views with furniture, lighting and finishes."],
    ["3D floor plan", "Furnished top view of each floor so the family can understand the layout easily."],
    ["Walkthrough video", "A short animated walk around and through the house, ready to share on WhatsApp."]
  ],
  steps: ["Share your plan, sketch or photos on WhatsApp or the form", "We confirm the scope, price and delivery date", "You get a first preview and tell us the changes", "Final high-resolution images or video are delivered online"]
};

export const trades = ["Mason", "Bar bender", "Centring / shuttering", "Carpenter", "Electrician", "Plumber", "Tile setter", "Painter", "Welder / fabricator", "Gypsum / false ceiling", "Helper", "Supervisor", "Other"];
export const projectTypes = ["Residential house", "Villa", "Renovation / extension", "Interior design", "Commercial building"];
export const projectStatuses = ["Planning", "In progress", "On hold", "Completed"];

// Typical stages for a new residential house (pre-filled; edit per project).
export const houseMilestones = ["Agreement & plan approval", "Site clearing & setting out", "Foundation", "Plinth beam", "Walls up to lintel", "Roof slab", "First floor structure", "Plastering", "Electrical & plumbing", "Flooring & tiling", "Doors, windows & painting", "Handover"];
// Typical stage-wise payment plan, % of contract value (pre-filled; edit per project).
export const housePayments = [["Advance on agreement", 10], ["Foundation complete", 15], ["Plinth beam complete", 10], ["Lintel level", 10], ["Roof slab casting", 15], ["Plastering complete", 15], ["Flooring complete", 15], ["Handover", 10]];
