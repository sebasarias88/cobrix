-- Indexes for the foreign keys the app filters by (Supabase performance advisor).
create index if not exists payments_client_idx on public.payments (client_id);
create index if not exists visits_client_idx on public.visits (client_id);
create index if not exists visits_route_idx on public.visits (route_id);
create index if not exists expenses_route_idx on public.expenses (route_id);
create index if not exists cash_closings_route_idx on public.cash_closings (route_id);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
