-- RoomBook MVP schema
-- Spec: docs/superpowers/specs/2026-12-02-roombook-mvp-design.md
-- Quy tắc: giờ Asia/Ho_Chi_Minh, 07:00–21:00, giờ tròn, 1..3 giờ, khoảng [start_at, end_at),
-- hủy mềm, lịch đã hủy không chiếm phòng, chống trùng và phân quyền ở tầng Postgres.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------- rooms
create table public.rooms (
  id text primary key,
  name text not null,
  capacity integer not null check (capacity > 0),
  location text not null
);

insert into public.rooms (id, name, capacity, location) values
  ('a', 'Phòng A', 6, 'Tầng 2'),
  ('b', 'Phòng B', 10, 'Tầng 2'),
  ('c', 'Phòng C', 4, 'Tầng 3');

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

-- Tự tạo profile role 'student' khi có user mới. SECURITY DEFINER để ghi được vào
-- public.profiles dù RLS bật; search_path rỗng để tránh chiếm quyền qua search_path.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''));
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- bookings
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms (id),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  user_email text not null default (auth.jwt() ->> 'email'),
  title text not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null default 'active',
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),

  constraint bookings_title_not_blank check (char_length(btrim(title)) > 0),
  constraint bookings_title_max_len check (char_length(title) <= 120),
  constraint bookings_status_valid check (status in ('active', 'cancelled')),
  constraint bookings_time_order check (end_at > start_at),
  constraint bookings_max_3h check (end_at - start_at <= interval '3 hours'),
  constraint bookings_whole_hours check (
    date_trunc('hour', start_at at time zone 'Asia/Ho_Chi_Minh') = start_at at time zone 'Asia/Ho_Chi_Minh'
    and date_trunc('hour', end_at at time zone 'Asia/Ho_Chi_Minh') = end_at at time zone 'Asia/Ho_Chi_Minh'
  ),
  constraint bookings_operating_hours check (
    start_at >= (((start_at at time zone 'Asia/Ho_Chi_Minh')::date + time '07:00') at time zone 'Asia/Ho_Chi_Minh')
    and end_at <= (((start_at at time zone 'Asia/Ho_Chi_Minh')::date + time '21:00') at time zone 'Asia/Ho_Chi_Minh')
  ),
  constraint bookings_cancel_fields check (
    (status = 'active' and cancelled_by is null and cancelled_at is null)
    or (status = 'cancelled' and cancelled_by is not null and cancelled_at is not null)
  ),
  -- Chống trùng tuyệt đối: hai lịch active cùng phòng không được giao nhau trên [start, end).
  constraint bookings_no_overlap exclude using gist (
    room_id with =,
    tstzrange(start_at, end_at, '[)') with &&
  ) where (status = 'active')
);

create index bookings_user_id_idx on public.bookings (user_id);
create index bookings_cancelled_by_idx on public.bookings (cancelled_by);

-- ---------------------------------------------------------------- RLS
alter table public.rooms enable row level security;
alter table public.profiles enable row level security;
alter table public.bookings enable row level security;

create policy rooms_select_authenticated on public.rooms
  for select to authenticated using (true);

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
-- Không có policy INSERT/UPDATE/DELETE cho profiles: user không tự đổi role được.

create policy bookings_select_authenticated on public.bookings
  for select to authenticated using (true);

create policy bookings_insert_own on public.bookings
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'active');

create policy bookings_cancel_owner_or_admin on public.bookings
  for update to authenticated
  using (
    status = 'active'
    and (
      user_id = (select auth.uid())
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'admin'
      )
    )
  )
  with check (status = 'cancelled' and cancelled_by = (select auth.uid()));

-- ---------------------------------------------------------------- quyền theo bảng / cột
revoke all on public.rooms, public.profiles, public.bookings from anon;
revoke insert, update, delete, truncate on public.rooms, public.profiles, public.bookings from authenticated;
grant select on public.rooms, public.profiles, public.bookings to authenticated;
-- Client chỉ gửi 4 cột; user_id, user_email, status do DB điền.
grant insert (room_id, title, start_at, end_at) on public.bookings to authenticated;
-- Lệnh hủy chỉ được chạm 3 cột này.
grant update (status, cancelled_by, cancelled_at) on public.bookings to authenticated;
