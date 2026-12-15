# The Trogon

The website for **thetrogon.com**: a WSJ-style news site for readers, plus a Substack-style dashboard where only you can publish.

- **Readers** get the front page (lead story, latest, section bands, Middle East Briefs column), section pages, archive, search, articles with share/save/text-size/dark mode, comments, a "For you" feed, reading history, push notifications and an installable phone app (PWA).
- **The wall:** your **3 newest articles** (not counting Announcements) are open to everyone. Everything older asks readers to **sign up** (email + password, free). Signing up = full archive + new articles by email. Announcements are always free. Paid plans are built in but switched off.
- **You** get `/admin`: editor with autosave, version history, scheduling, footnotes, embeds, galleries, PDFs, Google Docs/Word import; one-click email to subscribers; stats; subscriber manager; comment moderation; briefs; pages; Substack import.

Tech: Next.js 15 (React 19), PostgreSQL, Tiptap editor. Runs free on Vercel + Neon + Cloudflare R2, or on any Node server.

---

## 1. Run it on your computer (optional)

Needs Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env.local      # then fill in DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, SESSION_SECRET
npm run migrate                 # creates tables, your editor account and the default pages
npm run dev                     # http://localhost:3000, dashboard at /admin
```

## 2. Put it online for free (Vercel + Neon + Cloudflare R2)

| Piece | Service | Free plan |
|---|---|---|
| Website | **Vercel** (Hobby) | Free for non-commercial sites. Deploys automatically from GitHub. |
| Database | **Neon** Postgres | Free, 1 GB, doesn’t expire. |
| Images & PDFs | **Cloudflare R2** | Free up to 10 GB stored, no bandwidth charges. |
| Timer for scheduled posts | **GitHub Actions** | Free on public repos. |

> Vercel’s free plan is for non-commercial use. A free newsletter with no ads or payments fits. If you add paid plans or ads, move to Vercel Pro or Railway; the code works on both unchanged.

### Step 1: Cloudflare R2 (image storage), about 5 minutes
1. Sign up at **dash.cloudflare.com** → **R2 Object Storage** → **Create bucket**, name it `trogon-media`.
2. Open the bucket → **Settings → Public access → R2.dev subdomain → Allow**. Copy the `https://pub-….r2.dev` address. This is `S3_PUBLIC_URL`.
   *(Later, you can connect `media.thetrogon.com` here instead and use that.)*
3. Back on the R2 page → **Manage R2 API Tokens → Create API token**, permission **Object Read & Write**, limited to this bucket.
   Copy the **Access Key ID** (`S3_ACCESS_KEY_ID`), **Secret Access Key** (`S3_SECRET_ACCESS_KEY`) and the **endpoint** `https://<account-id>.r2.cloudflarestorage.com` (`S3_ENDPOINT`).

### Step 2: Vercel + Neon, about 10 minutes
1. Sign up at **vercel.com** with your GitHub account → **Add New → Project** → import `The-Trogon-Website` → don’t deploy yet (or let the first deploy fail; that’s fine).
2. In the project → **Storage → Create Database → Neon** (free). Vercel adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you.
3. **Settings → Environment Variables**, add:
   `SITE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `CRON_SECRET`, the five `S3_*` values from step 1, and `S3_REGION=auto`.
   (Email and push variables can wait; see sections 3 and below.)
4. **Deployments → Redeploy**. The build creates the database tables and your editor account. Open `https://<project>.vercel.app/admin` and sign in.
5. **Domain:** Settings → Domains → add `thetrogon.com` and `www.thetrogon.com`, then add the DNS records Vercel shows at your domain registrar. Change `SITE_URL` if you test on the `.vercel.app` address first.
   *Your Substack lives at `news.thetrogon.com`, a separate subdomain, so it keeps working until you remove it.*

### Step 3: The timer for scheduled posts and newsletters
On GitHub: repo **Settings → Secrets and variables → Actions → New repository secret**, add
`SITE_URL` (e.g. `https://thetrogon.com`) and `CRON_SECRET` (same value as in Vercel).
The workflow in `.github/workflows/cron.yml` then runs every 10 minutes. You can also start it by hand from the **Actions** tab.

Publishing with **Publish now** emails and notifies immediately; the timer is only needed for **scheduled** posts. A scheduled post also goes live the moment anyone visits the site after its time.

### Limits to know on the free setup
- Uploads must be **under 4.5 MB**. Photos are shrunk automatically in your browser; big PDFs need compressing first.
- Neon pauses the database after a few minutes with no visitors; the next page load takes about half a second longer.

### Alternative: a regular server (Railway or any VPS)
`npm run build`, then `npm start` (it runs the database setup first). Mount a disk and set `UPLOAD_DIR` instead of the `S3_*` variables. Scheduled jobs run inside the server, so the GitHub timer isn’t needed.

## 3. Email (newsletters, welcome and password-reset emails)

1. Create a free account at **resend.com** and add the domain `thetrogon.com`. Add the DNS records it gives you (this stops your newsletter landing in spam).
2. Create an API key → set `RESEND_API_KEY` in Vercel. Set `EMAIL_FROM="The Trogon <newsletter@thetrogon.com>"`. Redeploy.
3. In the dashboard, open any post → Continue → **Send me a test email**.

Until this is set up, emails are only printed in the server log; nothing is sent.
Check Resend’s current pricing: its free tier has a daily sending cap that one newsletter to ~1,250 subscribers will exceed, so plan on its entry paid tier (or another provider) before your first real send.

**Push notifications:** run `npm run vapid:keys` once (or ask me to generate keys), add the three `VAPID_*` values in Vercel, redeploy.

## 4. Bring in your Substack archive

Dashboard → **Import** → upload the Substack export zip → check sections → **Import**.
Posts keep their dates and are never emailed. Images and PDFs are copied into your R2 storage. Importing again updates posts instead of duplicating them. Subscribers are **not** imported: readers sign up on the new site themselves.

Imported posts that were page images stay page images; open any of them in the editor to retype or replace them, add a subheadline, or set a lead image.

**Tell your Substack readers** about the new site (one last Substack post works) so they can sign up there.

## 5. Connect your News Brief script

Dashboard → **Settings → News Brief script → Create key**, then follow the instructions there (add `TROGON_KEY` to the script's properties and paste the small function). Each brief you generate then appears in the home page column and at `/briefs`. Older briefs can be pasted in by hand under **Briefs**.

API: `POST /api/briefs`, header `Authorization: Bearer <key>`, JSON `{"title": "...", "body": "...", "published_at": "optional ISO date"}`.

---

## How things work

- **Publishing:** New post → write → **Continue** → Publish now or Schedule → choose whether to email subscribers and send a push notification. Already-published posts show **Update** instead. Scheduled posts go out automatically (checked every minute).
- **Home page:** Dashboard → **Home page**. Build it from rows (1–4 columns, or main + side) and blocks: top story package (NYT style, optionally boxed), single story, story grid, headline list, Most recent, section divider with links, button, text box, Most read, Middle East Briefs, sign-up box, games promo. Each story slot is a specific article or a rule (Newest, Newest in a section, Most popular); rules never repeat an article shown higher up. Drag blocks between columns; the **Phone** tab lets you reorder or hide blocks for phones. Changes save as a draft: **Preview**, then **Publish**. **Versions** restores earlier layouts.
- **Games:** Flappy Trogon at `/games/flappy-trogon` (signed-in readers only). Three cities: Jerusalem (easy), Dubai (medium), Tehran (hard). Best scores are saved per account and city. The header's **Games** menu lists the games; add new ones in `src/components/GamesMenu.tsx`.
- **Versions:** the editor saves as you type and keeps a version every 10 minutes and on every save/publish. **History** restores any of them.
- **Comments:** readers need an account and must have clicked the confirmation link in their welcome email. Comments appear instantly; delete them or ban users from **Comments**.
- **Sign-in for readers:** email + password, with “Forgot password?” to reset by email. Readers can pause emails or delete their account from their account page.
- **Stats:** built in, no cookies, no IP addresses stored. Optional Plausible: set `PLAUSIBLE_DOMAIN`.
- **Paid plans (dormant):** add Stripe keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`), then turn on in Settings. Posts get a "Paid subscribers only" option.
- **Pages:** About, Privacy Policy and Terms of Use are first drafts under **Pages**. Review them before launch; they aren’t legal advice. They list thetrogonteam@gmail.com as the contact address.

## Where things are

```
migrations/            database schema (runs automatically)
scripts/               migrate, default pages, VAPID key generator
src/lib/               database, auth, wall rules (posts.ts), rendering, email, push, storage, import
.github/workflows/     the 10-minute timer for scheduled posts
src/app/(site)/        reader pages
src/app/admin/         dashboard
src/components/editor/ the editor
src/app/globals.css    reader design; src/app/admin/admin.css dashboard design
public/brand/          logos, icons, share image
```

Sections live in `src/lib/config.ts`. The number of free newest articles is `freeLatestCount` there.
