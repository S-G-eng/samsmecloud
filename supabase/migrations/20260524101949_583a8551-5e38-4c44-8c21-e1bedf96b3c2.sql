
-- Fix mutable search_path
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

-- Restrict handle_new_user (only trigger should call)
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Tighten sale_items insert
drop policy if exists "insert sale_items" on public.sale_items;
create policy "insert sale_items" on public.sale_items for insert to authenticated
  with check (exists (select 1 from public.sales s where s.id = sale_id and s.cashier_id = auth.uid()));
