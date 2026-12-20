# Arpita's Creative Journal — dynamic portfolio

Next.js + TypeScript, Supabase Postgres/Auth/Storage. The original public scrapbook site is not modified. This is a separate application.

## Run locally
Use Node 22.13+ (Node 24 recommended).
```bash
npm ci
npm run dev
```
Open http://localhost:3000 for the portfolio and http://localhost:3000/admin for the studio. Without a database connection, the public site shows the included original data and the studio explains how to connect the database; it does not simulate a login or persistent saves.

## Set up Supabase
1. Create a new project at https://supabase.com/dashboard.
2. In its SQL Editor run **supabase/schema.sql** once in the new, empty database. Then run **supabase/migrations/202612200001_my_work.sql** to enable private My Work metadata, thumbnails, and ordering.
3. In Authentication > Users create your admin user with a strong, unique password and verified email. Disable public signups in Auth settings (there is no public signup form).
4. Copy that user's UUID from Authentication > Users. In SQL Editor run:
   ```sql
   insert into public.portfolio_admins(user_id)
   values ('REPLACE-WITH-AUTH-USER-UUID');
   ```
   Only administrators explicitly allowlisted by UUID can edit content. Do not grant membership to unknown users.
5. Copy .env.example to .env.local. Fill in the Project URL and **publishable** key from the project's Connect/API settings. Never use the service role key in NEXT_PUBLIC variables. Do not commit .env.local.
6. Restart the local app. Sign in at /admin and test draft/publish/hide/delete. Only published entries are returned for anonymous users, including when accessed through the data API. Profile and insight settings are public once saved. Photo uploads are public (use only portfolio-safe photos); they become visible on the site when the profile is saved.
7. Test an unauthenticated visitor and a non-admin authenticated user against RLS before launch. Confirm they can't modify entries, settings or storage. Confirm the non-admin cannot see drafts. See SECURITY-TESTS.md.

## Upgrade an existing Supabase project

Open the current project's SQL Editor and run **supabase/migrations/202612200001_my_work.sql** once. The migration moves existing Instagram titles into admin-only metadata and keeps the existing entries, UUIDs, URLs, positions, and admin accounts. It creates the private `portfolio-work-thumbnails` bucket and the database functions used by My Work. Then reload the studio.

## Deploy to Vercel
1. Push the contents of this project (not the ZIP) to your own GitHub repository. The .gitignore excludes local secrets and build artifacts.
2. In https://vercel.com/new import that repository as a Next.js project. Choose an appropriate plan for commercial/brand collaboration use; verify current Vercel terms before choosing a plan.
3. Add the two environment variables from .env.example using the same Supabase project. Deploy. Do not put the admin password or service role key in Vercel.
4. Open the generated Vercel URL. Check the public portfolio and /admin. Verify actual Instagram previews in a signed-out browser.
5. Share only the public URL in your bio, media kit and outreach messages. Keep the admin password private.

## Admin workflow
- My work. Paste a public Instagram URL and optionally add a private title and a JPG, PNG, or WebP screenshot up to 5 MB. Edit an entry to replace or remove its thumbnail. Drag a row by its handle or use the up and down buttons to save the order. Published items follow that order in the public carousel.
- Thumbnail uploads. Public Instagram oEmbed responses no longer include thumbnail URLs. This project uses manual uploads for the admin list. [Meta oEmbed changes](https://developers.facebook.com/docs/graph-api/changelog/non-versioned-changes/nvc-2025/)
- Insights: edit reporting period, views, growth, demographics and cities. Discovery percentage and bars are calculated. Historical figures are manually updated, not synced to Instagram.
- Profile: edit bio, email, handle and photos. Upload JPG, PNG or WebP up to 5 MB. New photos are center-cropped.
- Brands and testimonials: add real names/descriptions/quotes and publish. Empty sections are hidden automatically.
- Instagram embed availability depends on the post being public and permitting embeds. The original Instagram link remains available. No Instagram credentials are needed.

## Checks
```bash
npm test
npm run typecheck
npm run build
```
No real Supabase project or Vercel account is connected by this source bundle.
