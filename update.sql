begin;
alter table public.edu_users add column if not exists must_change boolean not null default false;
create or replace function public.edu_add_student(p_teacher uuid,p_class uuid,p_login text,p_name text,p_hash text,p_seat text) returns uuid language plpgsql set search_path = '' as $$ declare sid uuid; begin if not exists(select 1 from public.edu_classes where id=p_class and teacher_id=p_teacher) then raise exception 'forbidden'; end if; insert into public.edu_users(login,name,role,password_hash,must_change) values(p_login,p_name,'student',p_hash,true) returning id into sid; insert into public.edu_members values(p_class,sid,p_seat,true); return sid; end $$;
revoke all on function public.edu_add_student(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.edu_add_student(uuid,uuid,text,text,text,text) to service_role;
commit;
