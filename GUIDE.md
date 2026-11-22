# Mehar for Eyes — Owner's Guide & UAT Checklist

## 1. Daily Local Startup

See `DOCKER.md` for full Docker commands. In brief:

1. **Start Backend + Postgres** (terminal 1):

   ```powershell
   cd backend
   docker compose up -d
   ```

2. **Start Website** (terminal 2, in project root):

   ```powershell
   npm run dev
   ```

3. **URLs:**
   - **Storefront:** [http://localhost:3000](http://localhost:3000)
   - **Admin Portal:** [http://localhost:3000/admin](http://localhost:3000/admin) *(local login details are in `LOCAL_CREDENTIALS.md`)*

---

## 2. Managing Frames (`/admin`)

- **Add a Frame:** Click **＋ Add New Frame** → upload up to **8 photos** (drag or use `←` / `→` arrows; the **1st photo** is the cover image) → fill Name, Brand, Category (`Eyeglasses` / `Sunglasses`), Gender, Frame Shape, Material, Color, Price (PKR), Description → toggle **In Stock** and **Featured** (Featured frames show on the homepage & Quick Preview card) → click **Create product**.
- **Quick Stock / Featured Toggle:** Toggle **In Stock** or **Featured** directly on the `/admin` frame table without opening each item.
- **Edit / Delete:** Click **Edit** or **Delete** on any product row.

---

## 3. Customizing Everything (`/admin/settings` — ✦ Theme & Studio Customizer)

Use the **Live Preview** on the right (toggle **Desktop** / **Mobile**) and click **Save** after any edit:

1. **1. Theme & Layout** — Color theme presets (or custom hex colors), Hero Layout (`Bento`, `Cinematic`, `Split`), Card Style, background couture print & intensity.
2. **2. Hero Photo & Widgets**
   - **Hero Lookbook Carousel:** Click **+ Add Slide Photo(s)** (up to 8 slides), reorder slides (`←` / `→`), delete slides, customize header labels, toggle **Anatomy Pins** ON/OFF per slide, and **click directly on the photo** to place pins (`01`, `02`, `03`…).
   - **Feature Toggles:** Turn ON/OFF:
     - **Top Announcement Bar**
     - **Virtual Face Try-On & 3D Models** *(default OFF — hides Try-On on product pages & the 3D generator box in Edit Product)*
     - **AI Optical Stylist Chatbot** *(default ON — backed by `GEMINI_API_KEY` in `backend/.env` / `.env.prod`, with Shop FAQ notes editable right in Admin; turn OFF to show a direct WhatsApp button instead)*
     - **Interactive Face Shape Frame Finder**
     - **Prescription Lenses & Coatings Guide** *(plus edit lens packages & starting prices)*
3. **3. Shop & WhatsApp** — Shop Name, Tagline, real **WhatsApp & Phone number** (e.g., `03001234567`), shop address, hours, and Google Maps embed URL/iframe.
4. **4. Home Page Copy** — Edit Hero headline, subtitle, CTAs, and homepage section headings/bullet points.
5. **5. Collection & About** — Edit Collection header copy and your About Us story, intro, and services list.

---

## 4. UAT (User Acceptance Testing) Checklist

Test these in Chrome on both **Desktop** and **Mobile (`375px` via F12 DevTools)** before going live:

- [ ] **Admin Login / Session:** Log in at `/admin`, refresh page (stays logged in), log out, verify `/admin` redirects to `/admin/login`.
- [ ] **Product CRUD:** Add a test frame with 2+ photos, reorder them so #2 becomes Cover, toggle Featured & In Stock, verify on `/` & `/collection`, edit price, then delete it.
- [ ] **Hero Carousel & Pins:** Add a 2nd slide in Tab 2, toggle pins ON/OFF, click the photo to move a pin, Save, verify `/` auto-slides and `‹ 01/02 ›` / dots / pin clicks work.
- [ ] **Section Toggles:** Toggle Announcement Bar, Face Shape Guide, Lens Guide, and Virtual Try-On OFF → Save → verify hidden on `/` and `/collection/<slug>`.
- [ ] **Collection Search & Filters:** Test Category, Gender, Shape filters and keyword search on `/collection`, plus clearing filters.
- [ ] **Product Detail & WhatsApp Order:** Test `+ / −` Zoom, hover for `2.6× Optical Loupe`, pick a lens package & prescription option, click **Order on WhatsApp** → confirm `wa.me/<your-real-number>` opens with frame name, price, lens selection, and product URL.
- [ ] **Mobile Responsiveness:** Verify `/`, `/collection`, `/collection/<slug>`, `/about`, and `/admin` at `375px` width with no horizontal scroll or cut-off buttons.
- [ ] **404 Handling:** Open `/does-not-exist` and `/collection/non-existent-frame` → clean error page with navigation back.

---

## 5. Production Go-Live Checklist (Your Actions)

1. Update **WhatsApp number, phone, address, hours, and map embed** in Admin Settings (**Tab 3**).
2. Replace the **6 seeded demo frames** with your real inventory & prices.
3. Review/save your Hero Carousel slides & brand copy (**Tabs 1, 2, 4, 5**).
4. Point your domain (`A` record) to your Ubuntu VPS IP.
5. On the VPS, copy `.env.prod.example` to `.env.prod` and set real `DOMAIN`, `ACME_EMAIL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `POSTGRES_PASSWORD`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD_HASH` (escape `$` as `$$` in `.env.prod`).
6. Deploy using `docker-compose.prod.yml` (see `DOCKER.md`), or configure GitHub repository secrets (`SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, optional `DEPLOY_PATH`) so pushes to `main` deploy automatically.
