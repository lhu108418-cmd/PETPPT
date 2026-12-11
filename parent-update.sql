begin;
-- New records only; existing accounts, classes, assignments and submissions are retained.
create table if not exists public.edu_parent_receipts (
 parent_id uuid not null,
 student_id uuid not null,
 assignment_id uuid not null references public.edu_assignments(id),
 assignment_seen_at timestamptz,
 result_seen_at timestamptz,
 confirmed_at timestamptz,
 primary key(parent_id,student_id,assignment_id),
 foreign key(parent_id,student_id) references public.edu_parent_links(parent_id,student_id) on delete cascade,
 check(confirmed_at is null or result_seen_at is not null)
);
create table if not exists public.edu_parent_messages (
 id uuid primary key default gen_random_uuid(),
 class_id uuid not null references public.edu_classes(id),
 student_id uuid not null,
 parent_id uuid not null,
 sender_id uuid not null references public.edu_users(id),
 body text not null check(char_length(body) between 1 and 1000),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 foreign key(parent_id,student_id) references public.edu_parent_links(parent_id,student_id) on delete cascade,
 foreign key(class_id,student_id) references public.edu_members(class_id,student_id)
);
create index if not exists edu_parent_receipts_assignment_idx on public.edu_parent_receipts(assignment_id,student_id);
create index if not exists edu_parent_messages_thread_idx on public.edu_parent_messages(class_id,student_id,parent_id,created_at);
alter table public.edu_parent_receipts enable row level security;
alter table public.edu_parent_messages enable row level security;
revoke all on public.edu_parent_receipts,public.edu_parent_messages from public,anon,authenticated;
grant select,insert,update,delete on public.edu_parent_receipts,public.edu_parent_messages to service_role;
notify pgrst, 'reload schema';
commit;
