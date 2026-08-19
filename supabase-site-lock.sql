create table if not exists public.site_settings (
  id text primary key,
  status text not null check (status in ('on', 'off'))
);

insert into public.site_settings (id, status)
values ('main', 'off')
on conflict (id) do nothing;

alter table public.site_settings enable row level security;

create policy "Anyone can read site lock"
on public.site_settings
for select
to anon, authenticated
using (true);

alter table public.site_settings replica identity full;
alter publication supabase_realtime add table public.site_settings;