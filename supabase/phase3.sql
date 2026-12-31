alter table public.profiles add column if not exists about text, add column if not exists avatar text;
create table if not exists public.groups(id bigint generated always as identity primary key, name text not null check(length(name) between 1 and 50), photo text);
create table if not exists public.group_members(group_id bigint references public.groups on delete cascade, user_id uuid references public.profiles on delete cascade, admin boolean not null default false, joined timestamptz not null default now(), primary key(group_id,user_id));
create table if not exists public.group_messages(id bigint generated always as identity primary key, group_id bigint not null references public.groups on delete cascade, sender uuid not null default auth.uid() references public.profiles, body text not null default '' check(length(body)<=4000), file jsonb, reactions jsonb not null default '{}', created_at timestamptz not null default now());
create table if not exists public.statuses(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references public.profiles on delete cascade, body text not null default '' check(length(body)<=700), file jsonb, created_at timestamptz not null default now());

create or replace function public.is_member(g bigint) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from group_members where group_id=g and user_id=auth.uid()) $$;
create or replace function public.is_admin(g bigint) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from group_members where group_id=g and user_id=auth.uid() and admin) $$;
create or replace function public.shares_group(u uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from group_members a join group_members b using(group_id) where a.user_id=auth.uid() and b.user_id=u) $$;
create or replace function public.is_contact(u uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from messages where (sender=auth.uid() and receiver=u) or (sender=u and receiver=auth.uid())) $$;

create or replace function public.create_group(n text) returns bigint language plpgsql security definer set search_path=public as
$$ declare g bigint; begin insert into groups(name) values(n) returning id into g; insert into group_members values(g,auth.uid(),true); return g; end $$;
create or replace function public.add_member(g bigint, nick text) returns void language plpgsql security definer set search_path=public as
$$ declare u uuid; begin
  if not is_admin(g) then raise exception 'Sirf admin'; end if;
  select id into u from profiles where name=lower(nick); if u is null then raise exception 'User nahi mila'; end if;
  insert into group_members(group_id,user_id) values(g,u) on conflict do nothing; end $$;
create or replace function public.make_admin(g bigint, u uuid) returns void language plpgsql security definer set search_path=public as
$$ begin if not is_admin(g) then raise exception 'Sirf admin'; end if; update group_members set admin=true where group_id=g and user_id=u; end $$;
create or replace function public.remove_member(g bigint, u uuid) returns void language plpgsql security definer set search_path=public as
$$ begin
  if not (is_admin(g) or (u=auth.uid() and is_member(g))) then raise exception 'Sirf admin'; end if;
  delete from group_members where group_id=g and user_id=u;
  if not exists(select 1 from group_members where group_id=g) then delete from groups where id=g;
  elsif not exists(select 1 from group_members where group_id=g and admin) then
    update group_members set admin=true where group_id=g and user_id=(select user_id from group_members where group_id=g order by joined limit 1);
  end if; end $$;
create or replace function public.gm_react(i bigint, r text) returns void language sql security definer set search_path=public as
$$ update group_messages set reactions = case when reactions->>auth.uid()::text=r then reactions-auth.uid()::text else reactions||jsonb_build_object(auth.uid()::text,r) end
   where id=i and is_member(group_id) and length(r)<=8 $$;
create or replace function public.set_profile(a text, pic text) returns void language sql security definer set search_path=public as
$$ update profiles set about=left(a,140), avatar=pic where id=auth.uid() $$;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
alter table public.statuses enable row level security;
drop policy if exists p_group on public.profiles;
create policy p_group on public.profiles for select to authenticated using (public.shares_group(id));
drop policy if exists g_read on public.groups; create policy g_read on public.groups for select to authenticated using (public.is_member(id));
drop policy if exists g_edit on public.groups; create policy g_edit on public.groups for update to authenticated using (public.is_admin(id));
drop policy if exists gm_read on public.group_members; create policy gm_read on public.group_members for select to authenticated using (public.is_member(group_id));
drop policy if exists msg_read on public.group_messages; create policy msg_read on public.group_messages for select to authenticated using (public.is_member(group_id));
drop policy if exists msg_add on public.group_messages; create policy msg_add on public.group_messages for insert to authenticated with check (sender=auth.uid() and public.is_member(group_id));
drop policy if exists msg_del on public.group_messages; create policy msg_del on public.group_messages for delete to authenticated using (public.is_member(group_id) and (sender=auth.uid() or public.is_admin(group_id)));
drop policy if exists st_read on public.statuses; create policy st_read on public.statuses for select to authenticated using (created_at>now()-interval '24 hours' and (user_id=auth.uid() or public.is_contact(user_id)));
drop policy if exists st_add on public.statuses; create policy st_add on public.statuses for insert to authenticated with check (user_id=auth.uid());
drop policy if exists st_del on public.statuses; create policy st_del on public.statuses for delete to authenticated using (user_id=auth.uid());
grant select on public.groups, public.group_members to authenticated;
grant update(name,photo) on public.groups to authenticated;
grant select, insert, delete on public.group_messages, public.statuses to authenticated;

insert into storage.buckets(id,name,public,file_size_limit) values('social','social',false,20971520),('avatars','avatars',true,5242880) on conflict (id) do nothing;
drop policy if exists social_read on storage.objects;
create policy social_read on storage.objects for select to authenticated using (bucket_id='social' and case (storage.foldername(name))[1]
  when 'g' then public.is_member(((storage.foldername(name))[2])::bigint)
  when 's' then (storage.foldername(name))[2]=auth.uid()::text or public.is_contact(((storage.foldername(name))[2])::uuid) end);
drop policy if exists social_add on storage.objects;
create policy social_add on storage.objects for insert to authenticated with check (bucket_id='social' and case (storage.foldername(name))[1]
  when 'g' then public.is_member(((storage.foldername(name))[2])::bigint)
  when 's' then (storage.foldername(name))[2]=auth.uid()::text end);
drop policy if exists avatar_add on storage.objects;
create policy avatar_add on storage.objects for insert to authenticated with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

do $$ begin alter publication supabase_realtime add table public.group_messages; exception when duplicate_object then null; end $$;
grant execute on function public.is_member(bigint), public.is_admin(bigint), public.shares_group(uuid), public.is_contact(uuid), public.create_group(text), public.add_member(bigint,text), public.make_admin(bigint,uuid), public.remove_member(bigint,uuid), public.gm_react(bigint,text), public.set_profile(text,text) to authenticated;
