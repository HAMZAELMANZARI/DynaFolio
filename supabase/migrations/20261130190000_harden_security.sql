-- Harden objects flagged by the Supabase database linter.

-- 1) messages INSERT: replace always-true WITH CHECK with real field validation.
drop policy if exists "Public can submit contact messages" on public.messages;
create policy "Public can submit contact messages"
  on public.messages for insert
  with check (
    char_length(btrim(name)) between 2 and 100
    and char_length(btrim(email)) between 3 and 160
    and email like '%_@_%._%'
    and char_length(btrim(message)) between 5 and 2000
  );

-- 2) portfolio-assets is a public bucket: object URLs work without a broad
-- SELECT policy, and dropping it prevents clients from listing every file.
drop policy if exists "Public read portfolio-assets" on storage.objects;

-- 3) increment_blog_read is a SECURITY DEFINER function called only from the
-- server with the service_role key. Remove the default PUBLIC EXECUTE grant so
-- anon/authenticated cannot invoke it via /rest/v1/rpc.
revoke all on function public.increment_blog_read(text) from public;
revoke all on function public.increment_blog_read(text) from anon;
revoke all on function public.increment_blog_read(text) from authenticated;
grant execute on function public.increment_blog_read(text) to service_role;
