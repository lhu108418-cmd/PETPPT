begin;
create table if not exists public.edu_users(id uuid primary key default gen_random_uuid(), login text unique not null, name text not null, role text not null check(role in ('teacher','student','parent')), password_hash text not null, must_change boolean not null default false, created_at timestamptz default now());
create table if not exists public.edu_sessions(token text primary key, user_id uuid not null references public.edu_users(id) on delete cascade, expires timestamptz not null);
create table if not exists public.edu_classes(id uuid primary key default gen_random_uuid(), teacher_id uuid not null references public.edu_users(id), name text not null, code text unique not null);
create table if not exists public.edu_members(class_id uuid references public.edu_classes(id), student_id uuid references public.edu_users(id), seat text not null, approved boolean not null default false, primary key(class_id,student_id), unique(class_id,seat));
create table if not exists public.edu_parent_links(parent_id uuid references public.edu_users(id), student_id uuid references public.edu_users(id), primary key(parent_id,student_id));
create table if not exists public.edu_invites(code text primary key, student_id uuid not null references public.edu_users(id), expires timestamptz not null, used_by uuid references public.edu_users(id));
create table if not exists public.edu_assignments(id uuid primary key default gen_random_uuid(), class_id uuid not null references public.edu_classes(id), title text not null, due timestamptz not null, questions jsonb not null, created_at timestamptz default now());
create table if not exists public.edu_submissions(assignment_id uuid references public.edu_assignments(id), student_id uuid references public.edu_users(id), answers jsonb not null, score integer not null check(score between 0 and 100), submitted_at timestamptz default now(), primary key(assignment_id,student_id));
create table if not exists public.edu_limits(key text primary key, bucket bigint not null, hits integer not null);
create or replace function public.edu_rate(p_key text,p_bucket bigint,p_max int) returns boolean language sql set search_path = '' as $$ insert into public.edu_limits as l(key,bucket,hits) values(p_key,p_bucket,1) on conflict(key) do update set hits=case when l.bucket=excluded.bucket then l.hits+1 else 1 end,bucket=excluded.bucket returning hits<=p_max $$;
create or replace function public.edu_bind(p_code text,p_parent uuid) returns uuid language plpgsql set search_path = '' as $$ declare sid uuid; begin update public.edu_invites set used_by=p_parent where code=p_code and used_by is null and expires>now() returning student_id into sid; if sid is null then raise exception 'invalid invite'; end if; insert into public.edu_parent_links values(p_parent,sid) on conflict do nothing; return sid; end $$;
create or replace function public.edu_add_student(p_teacher uuid,p_class uuid,p_login text,p_name text,p_hash text,p_seat text) returns uuid language plpgsql set search_path = '' as $$ declare sid uuid; begin if not exists(select 1 from public.edu_classes where id=p_class and teacher_id=p_teacher) then raise exception 'forbidden'; end if; insert into public.edu_users(login,name,role,password_hash,must_change) values(p_login,p_name,'student',p_hash,true) returning id into sid; insert into public.edu_members values(p_class,sid,p_seat,true); return sid; end $$;
do $$ declare t text; begin foreach t in array array['edu_users','edu_sessions','edu_classes','edu_members','edu_parent_links','edu_invites','edu_assignments','edu_submissions','edu_limits'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public, anon, authenticated',t); execute format('grant select, insert, update, delete on public.%I to service_role',t); end loop; end $$;
revoke all on function public.edu_rate(text,bigint,int),public.edu_bind(text,uuid),public.edu_add_student(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.edu_rate(text,bigint,int),public.edu_bind(text,uuid),public.edu_add_student(uuid,uuid,text,text,text,text) to service_role;
commit;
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
