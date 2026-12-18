-- 科研便签的日程、研究报表、投稿进度、GPU 和 Codex 额度同步。
-- 保留旧表的类型约束。研究报表中的打卡用 checkin + UUID，
-- 科研津贴和投稿进度分别用 checkin + stipend.<UUID> 和 checkin + submission.<UUID>。
-- 六级学习进度使用 checkin + english.cet6，词典本身不上传。
-- checkin + journal.<UUID> 只传递手机主动发起的期刊查询请求和回执。稿件进度仍走 submission。
-- checkin + journal.xiaoyan-v1 是同账号小研对话的临时加密通道，不计入打卡。
-- 两端在读写接口转换到各自的记录类别。家教收支仅存手机。
-- 在 Supabase 项目的 SQL Editor 中完整运行；可重复执行。
begin;

create table if not exists public.research_sync_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('project','task','checkin','absence','gpu','codex')),
  record_id text not null check (length(record_id) between 1 and 100),
  payload jsonb,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, record_id),
  check (payload is null or jsonb_typeof(payload) = 'object')
);

alter table public.research_sync_records enable row level security;
revoke all on public.research_sync_records from anon, authenticated;
grant select on public.research_sync_records to authenticated;
drop policy if exists research_sync_read_own on public.research_sync_records;
create policy research_sync_read_own on public.research_sync_records
  for select to authenticated using ((select auth.uid()) = user_id);

-- 通过版本号提交单条记录；版本不符时返回云端记录，由客户端处理冲突。
-- payload = NULL 表示删除，保留删除记录以便离线设备接收。
create or replace function public.research_sync_write(
  p_kind text, p_id text, p_base_revision bigint, p_payload jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  saved public.research_sync_records;
begin
  if caller is null then raise exception '请先登录科研便签'; end if;
  if p_kind is null or p_kind not in ('project','task','checkin','absence','gpu','codex')
     or p_id is null or length(p_id) not between 1 and 100
     or p_base_revision is null or p_base_revision < 0 then
    raise exception '同步记录参数无效';
  end if;
  if p_payload is not null and
     (jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 1048576) then
    raise exception '同步内容格式或大小无效';
  end if;
  if p_payload is not null and p_kind in ('project','task','checkin','absence')
     and (p_payload ->> 'id') is distinct from p_id then
    raise exception '同步记录标识不一致';
  end if;

  if p_base_revision = 0 then
    insert into public.research_sync_records(user_id,kind,record_id,payload)
    values (caller,p_kind,p_id,p_payload)
    on conflict do nothing returning * into saved;
  else
    update public.research_sync_records
    set payload = p_payload, revision = revision + 1, updated_at = now()
    where user_id = caller and kind = p_kind and record_id = p_id
      and revision = p_base_revision
    returning * into saved;
  end if;
  if found then
    return jsonb_build_object('applied',true,'record',to_jsonb(saved) - 'user_id');
  end if;
  select * into saved from public.research_sync_records
    where user_id = caller and kind = p_kind and record_id = p_id;
  return jsonb_build_object('applied',false,'record',
    case when found then to_jsonb(saved) - 'user_id' else null end);
end;
$$;

revoke all on function public.research_sync_write(text,text,bigint,jsonb) from public, anon;
grant execute on function public.research_sync_write(text,text,bigint,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
