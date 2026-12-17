begin;

create or replace function public.update_restaurant_table(
  p_table_id uuid,
  p_table_number text,
  p_status public.table_status default null
)
returns table (
  id uuid,
  table_number text,
  public_code uuid,
  status public.table_status
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table public.restaurant_tables%rowtype;
  v_has_active_session boolean;
begin
  if not (
    public.has_permission('manage_tables')
    or coalesce(public.current_app_role()::text, '') in ('admin', 'staff')
  ) then
    raise exception 'Table management permission required'
      using errcode = '42501';
  end if;

  if p_table_number is null
     or char_length(btrim(p_table_number)) not between 1 and 20 then
    raise exception 'Table number must be between 1 and 20 characters'
      using errcode = '22023';
  end if;

  select *
    into v_table
    from public.restaurant_tables
   where restaurant_tables.id = p_table_id
   for update;

  if not found then
    raise exception 'Table not found'
      using errcode = 'P0002';
  end if;

  if p_status is not null and p_status <> v_table.status then
    select exists (
      select 1
        from public.dining_sessions as s
       where s.table_id = p_table_id
         and s.status = 'active'
    ) into v_has_active_session;

    if v_has_active_session and p_status <> 'occupied' then
      raise exception 'Release the active dining session before changing table status'
        using errcode = 'P0001';
    end if;
  end if;

  return query
    update public.restaurant_tables as t
       set table_number = btrim(p_table_number),
           status = coalesce(p_status, t.status)
     where t.id = p_table_id
    returning t.id, t.table_number, t.public_code, t.status;
end;
$$;

create or replace function public.delete_restaurant_table(p_table_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has_active_session boolean;
  v_has_any_session boolean;
begin
  if not (
    public.has_permission('manage_tables')
    or coalesce(public.current_app_role()::text, '') in ('admin', 'staff')
  ) then
    raise exception 'Table management permission required'
      using errcode = '42501';
  end if;

  select exists (
    select 1
      from public.dining_sessions as s
     where s.table_id = p_table_id
       and s.status = 'active'
  ) into v_has_active_session;

  if v_has_active_session then
    raise exception 'Release the active dining session before deleting this table'
      using errcode = 'P0001';
  end if;

  select exists (
    select 1
      from public.dining_sessions as s
     where s.table_id = p_table_id
  ) into v_has_any_session;

  if v_has_any_session then
    raise exception 'This table has past dining history and cannot be deleted; rename it instead'
      using errcode = '23503';
  end if;

  delete from public.restaurant_tables as t
   where t.id = p_table_id;

  if not found then
    raise exception 'Table not found'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_restaurant_table(uuid, text, public.table_status)
  from public, anon, authenticated;
revoke all on function public.delete_restaurant_table(uuid)
  from public, anon, authenticated;

grant execute on function public.update_restaurant_table(uuid, text, public.table_status)
  to authenticated;
grant execute on function public.delete_restaurant_table(uuid)
  to authenticated;

commit;
