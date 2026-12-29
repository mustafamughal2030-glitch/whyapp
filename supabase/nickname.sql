create or replace function new_user() returns trigger language plpgsql security definer set search_path=public as
$$ begin insert into profiles(id,name) values(new.id,'new-'||new.id); return new; end $$;

create or replace function find_user(e text) returns setof profiles language sql security definer set search_path=public as
$$ select * from profiles where name=lower(e) and auth.uid() is not null $$;

alter table profiles drop column email;
update profiles set name='new-'||id;
alter table profiles add constraint nick_unique unique(name);

create function set_nick(n text) returns void language plpgsql security definer set search_path=public as
$$ begin
  if lower(n) !~ '^[a-z0-9_]{3,20}$' then raise exception 'bad nickname'; end if;
  update profiles set name=lower(n) where id=auth.uid();
end $$;
