begin;

create or replace function public.get_public_table_status_board()
returns table (
  id uuid,
  table_number text,
  status public.table_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    t.table_number,
    t.status
  from public.restaurant_tables as t
  order by t.table_number asc;
$$;

revoke all on function public.get_public_table_status_board()
  from public, anon, authenticated;
grant execute on function public.get_public_table_status_board()
  to anon, authenticated;

commit;
