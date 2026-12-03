-- Run this in the Supabase Dashboard -> SQL Editor to promote your account to admin.
-- Replace 'your-email@example.com' with your registered account email.

UPDATE public.user_roles
SET role = 'admin'
WHERE user_id = (
  SELECT id FROM auth.users WHERE email = 'gauravthakur312006@gmail.com' LIMIT 1
);
