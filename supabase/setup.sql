create table profiles(id uuid primary key references auth.users on delete cascade, email text not null, name text not null);
create table messages(id bigint generated always as identity primary key, sender uuid not null default auth.uid() references profiles, receiver uuid not null references profiles, body text not null check(length(body) between 1 and 4000), created_at timestamptz not null default now());
create table signals(id bigint generated always as identity primary key, sender uuid not null default auth.uid() references profiles, receiver uuid not null references profiles, data jsonb not null, created_at timestamptz not null default now());
create table push_subs(endpoint text primary key, user_id uuid not null default auth.uid() references profiles on delete cascade, sub jsonb not null);

alter table profiles enable row level security;
alter table messages enable row level security;
alter table signals enable row level security;
alter table push_subs enable row level security;

create policy p_read on profiles for select to authenticated using (
  id=auth.uid() or exists(select 1 from messages m where (m.sender=profiles.id and m.receiver=auth.uid()) or (m.receiver=profiles.id and m.sender=auth.uid()))
  or exists(select 1 from signals s where s.sender=profiles.id and s.receiver=auth.uid()));
create policy m_read on messages for select to authenticated using (auth.uid() in (sender,receiver));
create policy m_send on messages for insert to authenticated with check (sender=auth.uid());
create policy s_read on signals for select to authenticated using (auth.uid() in (sender,receiver));
create policy s_send on signals for insert to authenticated with check (sender=auth.uid());
create policy push_own on push_subs for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

create function find_user(e text) returns setof profiles language sql security definer set search_path=public as
$$ select * from profiles where lower(email)=lower(e) and auth.uid() is not null $$;

create function new_user() returns trigger language plpgsql security definer set search_path=public as
$$ begin insert into profiles values(new.id,new.email,split_part(new.email,'@',1)); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

alter publication supabase_realtime add table messages, signals;
