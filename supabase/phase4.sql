alter table public.group_members add column if not exists delivered_id bigint not null default 0, add column if not exists read_id bigint not null default 0;
alter table public.group_messages add column if not exists reply_to bigint, add column if not exists edited boolean not null default false, add column if not exists fwd boolean not null default false;
create or replace function public.gm_delivered() returns void language sql security definer set search_path=public as
$$ update group_members gm set delivered_id=coalesce((select max(id) from group_messages where group_id=gm.group_id),0) where user_id=auth.uid() $$;
create or replace function public.gm_read(g bigint) returns void language sql security definer set search_path=public as
$$ update group_members set read_id=coalesce((select max(id) from group_messages where group_id=g),0), delivered_id=coalesce((select max(id) from group_messages where group_id=g),0) where group_id=g and user_id=auth.uid() $$;
create or replace function public.gm_edit(i bigint, t text) returns void language sql security definer set search_path=public as
$$ update group_messages set body=t, edited=true where id=i and sender=auth.uid() and is_member(group_id) and length(t) between 1 and 4000 $$;
grant execute on function public.gm_delivered(), public.gm_read(bigint), public.gm_edit(bigint,text) to authenticated;
