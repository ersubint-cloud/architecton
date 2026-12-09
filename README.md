# Architecton

Company app for **Architecton Construction & Interiors**, Thuckalay — www.architecton.in

- **Guests** (no login): ongoing projects, interior designs, 3D design services, quotation requests.
- **Clients**: their own project dashboard, progress, reports and photos.
- **Site engineer**: daily labour attendance, progress reports and site photos.
- **Owner**: everything above, plus crew allocation, labour team, requests and user access.

Built with plain JavaScript and Firebase (Auth + Firestore). Deployed to GitHub Pages by `.github/workflows/deploy.yml`.
Security rules are in `firestore.rules` (publish them in the Firebase console).
