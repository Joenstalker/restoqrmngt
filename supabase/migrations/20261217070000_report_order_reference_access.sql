begin;

create policy "Report users can view orders for paid sessions"
on public.orders
for select to authenticated
using (
  public.has_permission('view_reports')
  and exists (
    select 1
    from public.payments as payment
    where payment.dining_session_id = orders.dining_session_id
  )
);

commit;
