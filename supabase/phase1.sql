alter table public.messages
  add column if not exists file jsonb,
  add column if not exists reply_to bigint,
  add column if not exists fwd boolean not null default false,
  add column if not exists edited boolean not null default false,
  add column if not exists deleted boolean not null default false,
  add column if not exists reactions jsonb not null default '{}';
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check
  check (length(body) <= 4000 and (length(body) > 0 or file is not null or deleted));

create or replace function public.react(i bigint, r text) returns void language sql security definer set search_path=public as
$$ update messages set reactions = case when reactions->>auth.uid()::text = r then reactions - auth.uid()::text
     else reactions || jsonb_build_object(auth.uid()::text, r) end
   where id=i and auth.uid() in (sender,receiver) and not deleted and length(r) <= 8 $$;
create or replace function public.edit_msg(i bigint, t text) returns void language sql security definer set search_path=public as
$$ update messages set body=t, edited=true where id=i and sender=auth.uid() and not deleted and length(t) between 1 and 4000 $$;
create or replace function public.delete_msg(i bigint) returns void language sql security definer set search_path=public as
$$ update messages set deleted=true, body='', file=null, reactions='{}' where id=i and sender=auth.uid() $$;
grant execute on function public.react(bigint,text), public.edit_msg(bigint,text), public.delete_msg(bigint) to authenticated;

-- Private file storage: sirf bhejne aur paane wala
insert into storage.buckets(id,name,public,file_size_limit) values('media','media',false,20971520) on conflict (id) do nothing;
drop policy if exists media_read on storage.objects;
drop policy if exists media_add on storage.objects;
drop policy if exists media_del on storage.objects;
create policy media_read on storage.objects for select to authenticated
  using (bucket_id='media' and auth.uid()::text in ((storage.foldername(name))[1], (storage.foldername(name))[2]));
create policy media_add on storage.objects for insert to authenticated
  with check (bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy media_del on storage.objects for delete to authenticated
  using (bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
