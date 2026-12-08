# The Trogon

The website for **thetrogon.com**: a WSJ-style news site for readers, plus a Substack-style dashboard where only you can publish.

- **Readers** get the front page (lead story, latest, section bands, Middle East Briefs column), section pages, archive, search, articles with share/save/text-size/dark mode, comments, a "For you" feed, reading history, push notifications and an installable phone app (PWA).
- **The wall:** your **3 newest articles** (not counting Announcements) are open to everyone. Everything older asks for a **free account** (email only). Announcements are always free. Paid plans are built in but switched off.
- **You** get `/admin`: editor with autosave, version history, scheduling, footnotes, embeds, galleries, PDFs, Google Docs/Word import; one-click email to subscribers; stats; subscriber manager; comment moderation; briefs; pages; Substack import.

Tech: Next.js 15 (React 19), PostgreSQL, Tiptap editor, images on your own server.

---

## 1. Run it on your computer (optional)

Needs Node 20+ and PostgreSQL.

```bash
npm install
cp .env.example .env.local      # then fill in DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, SESSION_SECRET
npm run migrate                 # creates tables, your editor account and the default pages
npm run dev                     # http://localhost:3000, dashboard at /admin
```

## 2. Put it online (Railway)

1. Push this folder to your GitHub repo (`thetrogonteam-png/The-Trogon-Website`).
2. On railway.com: **New Project → Deploy from GitHub repo**, pick the repo.
3. In the project, **+ New → Database → PostgreSQL**. Railway gives the web service a `DATABASE_URL` automatically (if not, add it as a reference variable).
4. On the web service, **Settings → Volumes → Add volume**, mount path `/data`. This is where uploaded images and PDFs live, so they survive redeploys.
5. **Variables** on the web service (see `.env.example` for all of them):
   | Variable | Value |
   |---|---|
   | `SITE_URL` | `https://thetrogon.com` |
   | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | your login (a long password) |
   | `SESSION_SECRET` | any long random string |
   | `UPLOAD_DIR` | `/data/uploads` |
   | `RESEND_API_KEY`, `EMAIL_FROM` | see step 3 below |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | run `npm run vapid:keys` once and paste the output |
6. Build command: `npm run build`. Start command: `npm start` (it runs the database migrations first).
7. **Domain:** Settings → Networking → Custom domain → `thetrogon.com` (and `www.thetrogon.com`). Add the DNS records Railway shows at your domain registrar.
   *Your Substack currently lives at `news.thetrogon.com`. That's a separate subdomain, so it keeps working until you remove it.*

## 3. Email (newsletters + sign-in links)

1. Create a free account at **resend.com** and add the domain `thetrogon.com`. Add the DNS records it gives you (this stops your newsletter landing in spam).
2. Create an API key → set `RESEND_API_KEY`. Set `EMAIL_FROM="The Trogon <news@thetrogon.com>"`.
3. In the dashboard, open any post → Continue → **Send me a test email**.

Until this is set up, emails are only printed in the server log; nothing is sent.
Check Resend's current pricing: its free tier has a daily sending cap that one newsletter to ~1,250 subscribers will exceed, so plan on their entry paid tier.

## 4. Bring in your Substack archive

Dashboard → **Import** → upload the Substack export zip → check sections → **Import**.
Posts keep their dates and are never re-emailed. Images and PDFs are copied to your server. Your 1,256 subscribers are added; those who had turned off Substack emails stay unsubscribed. Importing again updates posts instead of duplicating them.

Imported posts that were page images stay page images; open any of them in the editor to retype or replace them, add a subheadline, or set a lead image.

**Tell your Substack subscribers** you've moved before your first newsletter from the new site, so they recognize the new sender.

## 5. Connect your News Brief script

Dashboard → **Settings → News Brief script → Create key**, then follow the instructions there (add `TROGON_KEY` to the script's properties and paste the small function). Each brief you generate then appears in the home page column and at `/briefs`. Older briefs can be pasted in by hand under **Briefs**.

API: `POST /api/briefs`, header `Authorization: Bearer <key>`, JSON `{"title": "...", "body": "...", "published_at": "optional ISO date"}`.

---

## How things work

- **Publishing:** New post → write → **Continue** → Publish now or Schedule → choose whether to email subscribers and send a push notification. Already-published posts show **Update** instead. Scheduled posts go out automatically (checked every minute).
- **Lead story:** Posts → **Pin to lead** (or Settings in the editor). Without a pin, the newest article leads.
- **Versions:** the editor saves as you type and keeps a version every 10 minutes and on every save/publish. **History** restores any of them.
- **Comments:** readers need a free account and must have clicked the confirmation link in their welcome email. Comments appear instantly; delete them or ban users from **Comments**.
- **Sign-in for readers:** by emailed link (no password needed) or an optional password.
- **Stats:** built in, no cookies, no IP addresses stored. Optional Plausible: set `PLAUSIBLE_DOMAIN`.
- **Paid plans (dormant):** add Stripe keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`), then turn on in Settings. Posts get a "Paid subscribers only" option.
- **Legal pages:** About, Editorial Standards, Corrections, Privacy and Terms are first drafts under **Pages**. Review them before launch; they aren't legal advice. They use `contact@thetrogon.com`; change it if needed.

## Where things are

```
migrations/            database schema (runs automatically)
scripts/               migrate, default pages, VAPID key generator
src/lib/               database, auth, wall rules (posts.ts), rendering, email, push, import
src/app/(site)/        reader pages
src/app/admin/         dashboard
src/components/editor/ the editor
src/app/globals.css    reader design; src/app/admin/admin.css dashboard design
public/brand/          logos, icons, share image
```

Sections live in `src/lib/config.ts`. The number of free newest articles is `freeLatestCount` there.
