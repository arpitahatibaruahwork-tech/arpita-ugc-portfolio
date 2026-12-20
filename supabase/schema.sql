-- Run once in a new Supabase project's SQL Editor. Then add the owner's Auth UID as instructed in README.
begin;
create table public.portfolio_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.portfolio_admins enable row level security;
revoke all on public.portfolio_admins from anon, authenticated;
create function public.is_portfolio_admin() returns boolean language sql stable security definer set search_path = '' as $$
 select exists (select 1 from public.portfolio_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_portfolio_admin() from public;
grant execute on function public.is_portfolio_admin() to authenticated;
create table public.portfolio_settings (
 id integer primary key check(id=1), profile jsonb not null, insights jsonb not null
);
create table public.portfolio_entries (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('reel','post','brand','testimonial')),
 title text not null default '', url text not null default '', description text not null default '',
 position integer not null default 0 check(position>=0), status text not null default 'draft' check(status in ('draft','published','archived')),
 check (kind not in ('reel','post') or url ~ '^https://www\.instagram\.com/(p|reel)/[A-Za-z0-9_-]+/$')
);
create index portfolio_entries_status_order on public.portfolio_entries(status, position);
alter table public.portfolio_settings enable row level security;
alter table public.portfolio_entries enable row level security;
revoke all on public.portfolio_settings, public.portfolio_entries from anon, authenticated;
grant select on public.portfolio_settings, public.portfolio_entries to anon, authenticated;
grant update on public.portfolio_settings to authenticated;
grant insert, update, delete on public.portfolio_entries to authenticated;
create policy "Settings readable" on public.portfolio_settings for select to anon, authenticated using (true);
create policy "Admin updates settings" on public.portfolio_settings for update to authenticated using (public.is_portfolio_admin()) with check (public.is_portfolio_admin());
create policy "Public published entries" on public.portfolio_entries for select to anon, authenticated using (status='published');
create policy "Admin all entries" on public.portfolio_entries for all to authenticated using (public.is_portfolio_admin()) with check (public.is_portfolio_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('portfolio-photos','portfolio-photos',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy "Admin photo uploads" on storage.objects for insert to authenticated with check(bucket_id='portfolio-photos' and public.is_portfolio_admin());
create policy "Admin photo deletes" on storage.objects for delete to authenticated using(bucket_id='portfolio-photos' and public.is_portfolio_admin());
insert into public.portfolio_settings(id,profile,insights) values (1,'{"name":"Arpita Hatibaruah","tagline":"Creating relatable reels and scroll-stopping posts for the things I genuinely love.","bio":"I''m a UGC creator who loves all things skincare, makeup and fashion. I create relatable reels and posts that blend everyday life with a little creative flair.","bio2":"From getting ready with me to sharing a skincare ritual or styling an outfit, my goal is to create content that feels genuine and easy to connect with.","email":"arpita.hatibaruah.work@gmail.com","handle":"arpitahatibaruah__","cover":"/assets/arpita-cover-original.webp","outfit":"/assets/arpita-outfit-original.webp"}'::jsonb,'{"period":"90 DAYS · SEP 20 – DEC 18, 2026","asOf":"December 18, 2026","views":613271,"viewers":173778,"nonFollowers":518427,"followers":94782,"viewsGrowth":1027.6,"viewersGrowth":2085.1,"nonFollowersGrowth":1791.4,"followersGrowth":251.6,"comparison":"Sep 19","posts":510000,"stories":68000,"reels":38000,"male":53.3,"female":46.7,"age18":12.8,"age25":68.6,"age35":16.4,"city1":"Gauhati","city2":"Hyderabad","city3":"Bangalore","city1pct":25.3,"city2pct":23.4,"city3pct":18.6}'::jsonb);
insert into public.portfolio_entries(kind,title,url,description,position,status) values
('reel','','https://www.instagram.com/reel/DdeF_H9IBhf/','','0','published'),
('reel','','https://www.instagram.com/reel/DfCFHpnTGq9/','','1','published'),
('reel','','https://www.instagram.com/reel/DfPwBlEzkfh/','','2','published'),
('reel','','https://www.instagram.com/reel/DhDWSo6TecW/','','3','published'),
('reel','','https://www.instagram.com/reel/DhIusTYz5Md/','','4','published'),
('post','','https://www.instagram.com/p/DetySmXiaPH/','','5','published'),
('post','','https://www.instagram.com/p/Ddope3lCcoV/','','6','published'),
('post','','https://www.instagram.com/p/Dgz6q18kz7H/','','7','published'),
('post','','https://www.instagram.com/p/DfHcqLIk-Ec/','','8','published'),
('post','','https://www.instagram.com/p/DezI6WYk06C/','','9','published'),
('post','','https://www.instagram.com/p/DdwUFjZCah2/','','10','published'),
('post','','https://www.instagram.com/p/Ddjj3ZmiS9v/','','11','published');
commit;
