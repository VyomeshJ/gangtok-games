-- All privileged calls come from the verified Next.js route. Only revision
-- metadata and one's own membership are visible through the browser API.
create schema gangtok;
revoke all on schema gangtok from public, anon, authenticated;
grant usage on schema gangtok to service_role;

create table public.gg_revision (
  code text primary key check(code ~ '^[A-HJ-KM-NP-Z2-9]{6}$'),
  rev bigint not null default 1 check(rev>0),
  expires_at timestamptz not null default (now()+interval '24 hours')
);
create index gg_expiry on public.gg_revision(expires_at);
create table public.gg_members (
  code text references public.gg_revision on delete cascade,
  uid uuid not null,
  device uuid not null,
  seen timestamptz not null default now(),
  primary key(code,uid), unique(code,device)
);
create table gangtok.rooms (
  code text primary key references public.gg_revision on delete cascade,
  state jsonb not null check (jsonb_typeof(state)='object' and state->>'code'=code and state->>'mode' in ('2','4'))
);
create table gangtok.secrets (
  code text primary key references public.gg_revision on delete cascade,
  bindings jsonb not null, requests jsonb not null,
  pine jsonb not null check(jsonb_array_length(pine)<=6),
  ember jsonb not null check(jsonb_array_length(ember)<=6),
  picks jsonb not null, bags jsonb not null, prompt text
);
create table gangtok.receipts (
  uid uuid not null, action_id uuid not null, code text not null references public.gg_revision on delete cascade,
  primary key(uid, action_id)
);
create index gg_receipts_code on gangtok.receipts(code);
create table gangtok.limits (
  uid uuid primary key, since timestamptz not null, hits int not null
);
alter table public.gg_revision enable row level security;
alter table public.gg_members enable row level security;
alter table gangtok.rooms enable row level security;
alter table gangtok.secrets enable row level security;
alter table gangtok.receipts enable row level security;
alter table gangtok.limits enable row level security;
revoke all on public.gg_members, public.gg_revision from public,anon,authenticated;
grant select on public.gg_members,public.gg_revision to authenticated;
grant all on public.gg_members,public.gg_revision to service_role;
grant all on all tables in schema gangtok to service_role;
create policy gg_self on public.gg_members for select to authenticated using (uid=(select auth.uid()));
create policy gg_participants on public.gg_revision for select to authenticated using (
  expires_at>now() and exists (select 1 from public.gg_members m where m.code=gg_revision.code and m.uid=(select auth.uid()))
);
alter publication supabase_realtime add table public.gg_revision;

create function public.gg_load(p_code text,p_uid uuid,p_id uuid,p_limit boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_hits int;
  v_saved text;
  v_room jsonb;
begin
  if p_limit and (p_code is null or not exists(
    select from public.gg_members where code=p_code and uid=p_uid
  )) then
    insert into gangtok.limits as l values(p_uid, now(), 1)
      on conflict(uid) do update set
        hits=case when l.since<now()-interval '1 min' then 1 else l.hits+1 end,
        since=case when l.since<now()-interval '1 min' then now() else l.since end
      returning hits into v_hits;
    if v_hits>24 then return '{"limited":true}'::jsonb; end if;
  end if;
  select code into v_saved from gangtok.receipts where uid=p_uid and action_id=p_id;
  if p_code is null then p_code:=v_saved; end if;
  if p_code is null then return '{}'::jsonb; end if;
  if not exists(select from public.gg_revision where code=p_code and expires_at>now()) then
    return '{"missing":true}'::jsonb;
  end if;
  update public.gg_members set seen=now() where code=p_code and uid=p_uid and seen<now()-interval '4 seconds';
  select jsonb_build_object(
    's',r.state,'rev',v.rev,'saved',coalesce(v_saved=p_code,false),
    'now',floor(extract(epoch from clock_timestamp())*1000),
    'seen',(select jsonb_object_agg(m.device,floor(extract(epoch from m.seen)*1000)) from public.gg_members m where m.code=p_code),
    'p',jsonb_build_object('users',x.bindings,'requests',x.requests,
      'finds',jsonb_build_object('Pine',x.pine,'Ember',x.ember),'picks',x.picks,'bags',x.bags,'prompt',x.prompt)
  ) into v_room from public.gg_revision v join gangtok.rooms r using(code)
    join gangtok.secrets x using(code) where v.code=p_code;
  return v_room;
end $$;

-- Compare and swap serializes writes, including concurrent joins and timer transitions.
create function public.gg_save(p_uid uuid,p_id uuid,p_rev bigint,p_state jsonb,p_private jsonb,p_op text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
  c text:=p_state->>'code';
  ver bigint;
  old_state jsonb;
begin
  if p_rev=0 then
    insert into public.gg_revision(code) values(c) on conflict do nothing returning rev into ver;
    if not found then return 0; end if;
  else
    select v.rev,r.state into ver,old_state from public.gg_revision v join gangtok.rooms r using(code)
      where v.code=c and v.expires_at>now() for update of v;
    if ver is distinct from p_rev then return 0; end if;
    if p_op in ('find','remove','lockList') and (old_state->>'deadline')::bigint<=extract(epoch from clock_timestamp())*1000 then return 0; end if;
    if p_op='recover' and exists(select from public.gg_members where code=c and device=(old_state->>'host')::uuid and seen>now()-interval '60 seconds') then return 0; end if;
    if p_id is not null and exists(select from gangtok.receipts where uid=p_uid and action_id=p_id) then return 0; end if;
    update public.gg_revision set rev=rev+1,expires_at=now()+interval '24 hours' where code=c returning rev into ver;
  end if;
  insert into gangtok.rooms values(c,p_state) on conflict(code) do update set state=excluded.state;
  insert into gangtok.secrets values(c,p_private->'users',p_private->'requests',
    p_private#>'{finds,Pine}',p_private#>'{finds,Ember}',p_private->'picks',p_private->'bags',p_private->>'prompt')
    on conflict(code) do update set bindings=excluded.bindings, requests=excluded.requests,
      pine=excluded.pine,ember=excluded.ember,picks=excluded.picks,bags=excluded.bags,prompt=excluded.prompt;
  delete from public.gg_members where code=c and not ((p_private->'users') ? uid::text);
  insert into public.gg_members(code,uid,device)
    select c,key::uuid,value::uuid from jsonb_each_text(p_private->'users') on conflict(code,uid) do nothing;
  if p_id is not null then
    insert into gangtok.receipts values(p_uid,p_id,c);
  end if;
  return ver;
exception when unique_violation then return 0;
end $$;

create function public.gg_cleanup() returns void language sql security invoker set search_path='' as $$
  delete from public.gg_revision where expires_at<=now();
  delete from gangtok.limits where since<now()-interval '1 day';
$$;
revoke all on function public.gg_load(text,uuid,uuid,boolean), public.gg_save(uuid,uuid,bigint,jsonb,jsonb,text),public.gg_cleanup() from public,anon,authenticated;
grant execute on function public.gg_load(text,uuid,uuid,boolean), public.gg_save(uuid,uuid,bigint,jsonb,jsonb,text),public.gg_cleanup() to service_role;
