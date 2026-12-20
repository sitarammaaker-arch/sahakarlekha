-- 222 down: the owner's business page goes; the older owner pages keep working. The demo marks and the call notes are DELETED.
begin;
drop function if exists public.admin_owner_board();
drop function if exists public.admin_owner_counts();
drop function if exists public.admin_owner_demo(text, boolean);
drop function if exists public.admin_owner_called(text, text, text, text);
drop table if exists public.owner_followups;
drop table if exists public.owner_society_marks;
delete from public.app_migrations where version = '222';
commit;
