-- RoomBook DB checks — chạy trong SQL Editor (hoặc MCP execute_sql) với role postgres.
-- Toàn bộ nằm trong một transaction và ROLLBACK ở cuối: không để lại dữ liệu.
-- Kết quả: một chuỗi nhiều dòng "PASS/FAIL <case> <AC> got=<...> expected=<...>".
-- Ngày test: 2027-01-15 (giờ Asia/Ho_Chi_Minh).

begin;

select set_config('rb.out', '', true);

-- Ghi kết quả một case.
create function pg_temp.expect(case_id text, ac text, got text, expected text)
returns void language plpgsql as $$
begin
  perform set_config(
    'rb.out',
    current_setting('rb.out')
      || case when got is not distinct from expected then 'PASS ' else 'FAIL ' end
      || case_id || ' ' || ac || ' got=' || coalesce(got, '<null>') || ' expected=' || coalesce(expected, '<null>')
      || E'\n',
    true);
end $$;

-- Chạy một câu lệnh dưới danh tính user (giả lập request PostgREST).
-- Trả 'OK:<số dòng>' nếu thành công, hoặc SQLSTATE nếu lỗi.
create function pg_temp.try_as(who text, stmt text)
returns text language plpgsql as $$
declare
  n bigint;
  claims text;
  db_role text := 'authenticated';
begin
  claims := case who
    when 'A' then '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"student.a@roombook.test","role":"authenticated"}'
    when 'B' then '{"sub":"00000000-0000-0000-0000-0000000000b1","email":"student.b@roombook.test","role":"authenticated"}'
    when 'ADMIN' then '{"sub":"00000000-0000-0000-0000-0000000000ad","email":"admin@roombook.test","role":"authenticated"}'
    else '{"role":"anon"}'
  end;
  if who = 'ANON' then db_role := 'anon'; end if;

  perform set_config('request.jwt.claims', claims, true);
  execute format('set local role %I', db_role);
  begin
    execute stmt;
    get diagnostics n = row_count;
    reset role;
    return 'OK:' || n;
  exception when others then
    reset role;
    return sqlstate;
  end;
end $$;

-- 3 user giả; trigger on_auth_user_created tự tạo profiles.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student.a@roombook.test', '', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'student.b@roombook.test', '', '{}', '{}', now(), now()),
  ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@roombook.test', '', '{}', '{}', now(), now());

-- C14 AUTH-01: trigger tạo 3 profile, mặc định student.
select pg_temp.expect('C14', 'AUTH-01',
  (select count(*)::text from public.profiles
    where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000ad')
      and role = 'student'),
  '3');

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000ad';

-- C1 BOOK-01: A đặt phòng a 09–10; DB tự điền user_id, user_email.
select pg_temp.expect('C1', 'BOOK-01', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('a', 'C1', '2027-01-15 09:00+07', '2027-01-15 10:00+07')$q$), 'OK:1');
select pg_temp.expect('C1b', 'BOOK-01',
  (select user_id::text || '|' || user_email || '|' || status from public.bookings where title = 'C1'),
  '00000000-0000-0000-0000-0000000000a1|student.a@roombook.test|active');

-- C2 CONF-01: trùng hoàn toàn.
select pg_temp.expect('C2', 'CONF-01', pg_temp.try_as('B',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('a', 'C2', '2027-01-15 09:00+07', '2027-01-15 10:00+07')$q$), '23P01');

-- C3 CONF-01: bao chứa và trùng một phần.
select pg_temp.expect('C3a', 'CONF-01', pg_temp.try_as('B',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('a', 'C3a', '2027-01-15 08:00+07', '2027-01-15 10:00+07')$q$), '23P01');
select pg_temp.expect('C3b', 'CONF-01', pg_temp.try_as('B',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('a', 'C3b', '2027-01-15 09:00+07', '2027-01-15 11:00+07')$q$), '23P01');

-- C4 CONF-02: liền kề [10,11) sau [09,10) được phép.
select pg_temp.expect('C4', 'CONF-02', pg_temp.try_as('B',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('a', 'C4', '2027-01-15 10:00+07', '2027-01-15 11:00+07')$q$), 'OK:1');

-- C5 CONF-03: cùng giờ, khác phòng.
select pg_temp.expect('C5', 'CONF-03', pg_temp.try_as('B',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('b', 'C5', '2027-01-15 09:00+07', '2027-01-15 10:00+07')$q$), 'OK:1');

-- C6 BOOK-03: dữ liệu sai bị CHECK từ chối.
select pg_temp.expect('C6a', 'BOOK-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', 'giờ lẻ', '2027-01-15 09:30+07', '2027-01-15 10:30+07')$q$), '23514');
select pg_temp.expect('C6b', 'BOOK-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', 'end=start', '2027-01-15 10:00+07', '2027-01-15 10:00+07')$q$), '23514');
select pg_temp.expect('C6c', 'BOOK-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', '4 giờ', '2027-01-15 11:00+07', '2027-01-15 15:00+07')$q$), '23514');
select pg_temp.expect('C6d', 'BOOK-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', 'trước 7h', '2027-01-15 06:00+07', '2027-01-15 07:00+07')$q$), '23514');
select pg_temp.expect('C6e', 'BOOK-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', 'sau 21h', '2027-01-15 20:00+07', '2027-01-15 22:00+07')$q$), '23514');
select pg_temp.expect('C6f', 'BOOK-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', '   ', '2027-01-15 12:00+07', '2027-01-15 13:00+07')$q$), '23514');

-- C7 AUTH-03: không được tự khai user_id của người khác.
select pg_temp.expect('C7', 'AUTH-03', pg_temp.try_as('A',
  $q$insert into public.bookings (room_id, user_id, title, start_at, end_at) values ('c', '00000000-0000-0000-0000-0000000000b1', 'C7', '2027-01-15 12:00+07', '2027-01-15 13:00+07')$q$), '42501');

-- C8 CANC-02: B hủy lịch của A → 0 dòng, DB không đổi.
select pg_temp.expect('C8', 'CANC-02', pg_temp.try_as('B',
  $q$update public.bookings set status = 'cancelled', cancelled_by = '00000000-0000-0000-0000-0000000000b1', cancelled_at = now() where title = 'C1'$q$), 'OK:0');
select pg_temp.expect('C8b', 'CANC-02', (select status from public.bookings where title = 'C1'), 'active');

-- C9 CANC-04: chủ lịch không được sửa cột khác ngoài cột hủy.
select pg_temp.expect('C9a', 'CANC-04', pg_temp.try_as('A',
  $q$update public.bookings set title = 'đổi tên' where title = 'C1'$q$), '42501');
select pg_temp.expect('C9b', 'CANC-04', pg_temp.try_as('A',
  $q$update public.bookings set start_at = '2027-01-15 13:00+07', end_at = '2027-01-15 14:00+07' where title = 'C1'$q$), '42501');

-- C16 CANC-04: không được ghi cancelled_by là người khác.
select pg_temp.expect('C16', 'CANC-04', pg_temp.try_as('A',
  $q$update public.bookings set status = 'cancelled', cancelled_by = '00000000-0000-0000-0000-0000000000b1', cancelled_at = now() where title = 'C1'$q$), '42501');

-- C10 CANC-01 + CONF-05: A hủy lịch của mình, B đặt lại đúng khung đó.
select pg_temp.expect('C10a', 'CANC-01', pg_temp.try_as('A',
  $q$update public.bookings set status = 'cancelled', cancelled_by = '00000000-0000-0000-0000-0000000000a1', cancelled_at = now() where title = 'C1' and status = 'active'$q$), 'OK:1');
select pg_temp.expect('C10b', 'CANC-01',
  (select status || '|' || cancelled_by::text || '|' || (cancelled_at is not null)::text from public.bookings where title = 'C1'),
  'cancelled|00000000-0000-0000-0000-0000000000a1|true');
select pg_temp.expect('C10c', 'CONF-05', pg_temp.try_as('B',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('a', 'C10c', '2027-01-15 09:00+07', '2027-01-15 10:00+07')$q$), 'OK:1');

-- C11 CANC-03: admin hủy lịch của B.
select pg_temp.expect('C11', 'CANC-03', pg_temp.try_as('ADMIN',
  $q$update public.bookings set status = 'cancelled', cancelled_by = '00000000-0000-0000-0000-0000000000ad', cancelled_at = now() where title = 'C4' and status = 'active'$q$), 'OK:1');
select pg_temp.expect('C11b', 'CANC-03', (select cancelled_by::text from public.bookings where title = 'C4'), '00000000-0000-0000-0000-0000000000ad');

-- C12 AUTH-04: student không tự nâng role.
select pg_temp.expect('C12', 'AUTH-04', pg_temp.try_as('A',
  $q$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1'$q$), '42501');
select pg_temp.expect('C12b', 'AUTH-04', (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'student');

-- C13 AUTH-03: khách (anon) không được ghi.
select pg_temp.expect('C13', 'AUTH-03', pg_temp.try_as('ANON',
  $q$insert into public.bookings (room_id, title, start_at, end_at) values ('c', 'C13', '2027-01-15 15:00+07', '2027-01-15 16:00+07')$q$), '42501');

-- C15 D3: khách (anon) không đọc được lịch (lộ email).
select pg_temp.expect('C15', 'D3', pg_temp.try_as('ANON',
  $q$select * from public.bookings$q$), '42501');

select current_setting('rb.out') as results;

rollback;
