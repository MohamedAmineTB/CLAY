-- Removes the two demo accounts created earlier ([Petro Demo SPA] and [Labo Demo]).
-- Run once in Supabase Dashboard -> SQL Editor.
delete from auth.users where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
delete from public.companies where id in ('a1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222');
select (select count(*) from auth.users) as users_left, (select count(*) from public.companies) as companies_left;
