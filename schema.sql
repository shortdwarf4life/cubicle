-- Cubicle database setup
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.

-- ---------- Tables ----------

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique
    default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  to_user uuid not null references public.profiles on delete cascade,
  from_user uuid references public.profiles on delete set null,
  group_id uuid references public.groups on delete cascade,   -- null = personal note
  kind text not null default 'note' check (kind in ('note','doc')),
  color text not null default 'yellow' check (color in ('yellow','pink','green','blue','orange')),
  title text check (char_length(title) <= 80),
  body text not null check (char_length(body) between 1 and 1000),
  due date,
  status text not null default 'open' check (status in ('open','doing','done','declined')),
  reply_to_text text check (char_length(reply_to_text) <= 400),
  reply_to_from uuid references public.profiles on delete set null,
  source text check (char_length(source) <= 80),       
  source_link text check (source_link like 'https://mail.google.com/%'),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists notes_to_user_idx on public.notes (to_user, status);
create index if not exists notes_group_idx on public.notes (group_id, created_at desc);

create table if not exists public.processed_emails (
  user_id uuid not null references public.profiles on delete cascade,
  thread_id text not null,
  processed_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);

-- ---------- New users get a profile automatically ----------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Helper checks ----------

create or replace function public.is_member(g uuid, u uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = g and user_id = u);
$$;

create or replace function public.shares_group(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_members m1
    join public.group_members m2 on m1.group_id = m2.group_id
    where m1.user_id = a and m2.user_id = b
  );
$$;

-- ---------- Create / join a group (the only way to add members) ----------

create or replace function public.create_group(p_name text)
returns public.groups language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.groups (name, created_by) values (trim(p_name), auth.uid()) returning * into g;
  insert into public.group_members (group_id, user_id, role) values (g.id, auth.uid(), 'owner');
  return g;
end $$;

create or replace function public.join_group(p_code text)
returns public.groups language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into g from public.groups where invite_code = upper(trim(p_code));
  if g.id is null then raise exception 'No group has that invite code'; end if;
  insert into public.group_members (group_id, user_id) values (g.id, auth.uid())
  on conflict do nothing;
  return g;
end $$;

revoke execute on function public.create_group(text), public.join_group(text), public.is_member(uuid, uuid), public.shares_group(uuid, uuid), public.handle_new_user() from public, anon, authenticated;
grant execute on function public.is_member(uuid, uuid), public.shares_group(uuid, uuid) to authenticated;
grant execute on function public.create_group(text) to authenticated;
grant execute on function public.join_group(text) to authenticated;

-- ---------- Row level security: who can see and change what ----------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.notes enable row level security;
alter table public.processed_emails enable row level security;

-- Profiles: you, and people in a group with you
drop policy if exists "see self and groupmates" on public.profiles;
create policy "see self and groupmates" on public.profiles for select
  using (id = auth.uid() or public.shares_group(auth.uid(), id));
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Groups: only members see them
drop policy if exists "members see group" on public.groups;
create policy "members see group" on public.groups for select using (public.is_member(id));

-- Members: see your groups' members, leave a group yourself
drop policy if exists "members see members" on public.group_members;
create policy "members see members" on public.group_members for select using (public.is_member(group_id));
drop policy if exists "leave group" on public.group_members;
create policy "leave group" on public.group_members for delete using (user_id = auth.uid());

-- Notes:
--   personal notes (group_id null) are seen only by you
--   group notes are seen by everyone in that group (like an office board)
drop policy if exists "see notes" on public.notes;
create policy "see notes" on public.notes for select using (
  to_user = auth.uid() or from_user = auth.uid()
  or (group_id is not null and public.is_member(group_id))
);
drop policy if exists "send notes" on public.notes;
create policy "send notes" on public.notes for insert with check (
  from_user = auth.uid() and (
    (group_id is null and to_user = auth.uid())
    or (group_id is not null and public.is_member(group_id) and public.is_member(group_id, to_user))
  )
);
drop policy if exists "receiver updates" on public.notes;
create policy "receiver updates" on public.notes for update
  using (to_user = auth.uid()) with check (to_user = auth.uid());
drop policy if exists "receiver or sender deletes" on public.notes;
create policy "receiver or sender deletes" on public.notes for delete
  using (to_user = auth.uid() or from_user = auth.uid());

-- ---------- API access: signed-in users only (the policies above still decide which rows) ----------
revoke all on public.profiles, public.groups, public.group_members, public.notes, public.processed_emails from anon, authenticated;
grant select on public.profiles, public.groups to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, delete on public.group_members to authenticated;
grant select, insert, delete on public.notes to authenticated;
grant select, insert, update, delete on public.processed_emails to authenticated;

-- The receiver can only change status, done time and due date (not the words)
revoke update on public.notes from authenticated;
grant update (status, done_at, due) on public.notes to authenticated;

-- Emails already turned into stickers
drop policy if exists "own processed emails" on public.processed_emails;
create policy "own processed emails" on public.processed_emails for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Live updates ----------
do $$ begin
  alter publication supabase_realtime add table public.notes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.group_members;
exception when duplicate_object then null; end $$;

-- ---------- Private memos: your own words on a note sent to you. Nobody else can read them ----------
create table if not exists public.note_memos (
  note_id uuid not null references public.notes on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  primary key (note_id, user_id)
);
alter table public.note_memos enable row level security;
drop policy if exists "only you see your memos" on public.note_memos;
create policy "only you see your memos" on public.note_memos for select using (user_id = auth.uid());
drop policy if exists "write memos on notes sent to you" on public.note_memos;
create policy "write memos on notes sent to you" on public.note_memos for insert with check (
  user_id = auth.uid() and exists (select 1 from public.notes n where n.id = note_id and n.to_user = auth.uid())
);
drop policy if exists "edit your memos" on public.note_memos;
create policy "edit your memos" on public.note_memos for update using (user_id = auth.uid()) with check (
  user_id = auth.uid() and exists (select 1 from public.notes n where n.id = note_id and n.to_user = auth.uid())
);
drop policy if exists "delete your memos" on public.note_memos;
create policy "delete your memos" on public.note_memos for delete using (user_id = auth.uid());
revoke all on public.note_memos from anon, authenticated;
grant select, insert, update, delete on public.note_memos to authenticated;

-- ---------- Editing: only the sender can change the words, urgency and due date, until the note is finished ----------
alter table public.notes add column if not exists edited_at timestamptz;
create or replace function public.edit_note(p_id uuid, p_body text, p_title text, p_color text, p_due date)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.notes n set
    body = trim(p_body),
    title = case when n.kind = 'doc' then coalesce(nullif(trim(p_title), ''), n.title) end,
    color = p_color, due = p_due, edited_at = now()
  where n.id = p_id and n.from_user = auth.uid() and n.status in ('open','doing')
    and (n.group_id is null or public.is_member(n.group_id, auth.uid()));
  if not found then raise exception 'Cannot edit this note'; end if;
end $$;
revoke execute on function public.edit_note(uuid, text, text, text, date) from public, anon, authenticated;
grant execute on function public.edit_note(uuid, text, text, text, date) to authenticated;
revoke update on public.notes from authenticated;
grant update (status, done_at) on public.notes to authenticated;
