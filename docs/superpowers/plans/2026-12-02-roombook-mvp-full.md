# RoomBook MVP — Kế hoạch triển khai đầy đủ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biến starter RoomBook (React/Vite, dữ liệu mẫu) thành MVP có đăng nhập, xem lịch `07:00–21:00`, đặt/hủy lịch, chống trùng ở database và chạy thật trên Vercel + Supabase Cloud.

**Architecture:** Tái sử dụng SPA React 19 + Vite 8 hiện có (`src/App.tsx`, `src/App.css`, 3 view, GSAP). Frontend gọi thẳng Supabase (Auth + PostgREST) bằng `@supabase/supabase-js`; mọi quy tắc toàn vẹn (CHECK, `EXCLUDE USING gist`) và phân quyền (RLS + column-level GRANT) nằm trong Postgres. Không có backend riêng; Vercel chỉ host file tĩnh.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Vitest 5, `@supabase/supabase-js` 2, Supabase Postgres/Auth/RLS, Vercel, Node 24 (script kiểm chứng).

**Spec:** [docs/superpowers/specs/2026-12-02-roombook-mvp-design.md](../specs/2026-12-02-roombook-mvp-design.md) · Checklist nghiệm thu: [docs/05-verification-checklist.md](../../05-verification-checklist.md)

**Thay thế:** [2026-12-02-roombook-mvp.md](2026-12-02-roombook-mvp.md) (bản 6 task, không có AC ID/cổng nghiệm thu). Sau khi duyệt bản này, bản cũ có thể xóa.

## Global Constraints

- Giữ nguyên thiết kế hiện có: palette, typography, class `.rb-*`, 3 view `overview` / `schedule` / `learning`, hiệu ứng GSAP trong `src/App.tsx` và `src/App.css`. Phần UI mới tái dùng `.rb-btn`, `.rb-panel`, `.rb-chip`, `.rb-notice`, `.rb-table`.
- Không backend riêng. Mọi dữ liệu đi qua Supabase; **cấm** dùng `localStorage`/`sessionStorage`/hằng số trong code để giả persistence (ngoại lệ duy nhất: session token do `supabase-js` tự quản lý).
- Múi giờ `Asia/Ho_Chi_Minh` (`+07:00`) cho mọi tính toán và hiển thị, bất kể múi giờ trình duyệt. Giờ hoạt động `07:00–21:00`, giờ tròn, thời lượng `1..3` giờ, khoảng nửa mở `[start_at, end_at)`.
- Giờ bắt đầu phải `>= now()` (giờ HCM): lúc `09:30` khung `09:00` bị từ chối, `10:00` được phép. MVP kiểm ở client.
- Hủy mềm: `status = 'cancelled'`, `cancelled_by`, `cancelled_at`. Lịch đã hủy không chiếm phòng.
- Mã lỗi → thông báo tiếng Việt: `23P01` → trùng lịch, `23514` → dữ liệu không hợp lệ, `42501` → không có quyền, hủy trả 0 dòng → không có quyền hoặc đã hủy.
- Không commit `.env`, `.env.*` (trừ `.env.example`), mật khẩu tài khoản test, `service_role` key.
- Mỗi task kết thúc bằng `npm run lint && npm test && npm run build` exit 0 (từ Task 1 trở đi).

## Review Focus

1. **Trình duyệt khác múi giờ:** máy đặt ở UTC/Mỹ chọn `02/12 07:00` vẫn phải lưu `2026-12-02T00:00:00Z`. Ghim bằng cấu hình Vitest `TZ=America/Los_Angeles` (Task 1) và test `toHoChiMinhIso` (Task 3).
2. **Nút "Đặt" bấm hai lần / mạng chậm:** chỉ gửi một request. Ghim bằng nút disabled khi `pending` (Task 6, kiểm thủ công + bằng chứng network).
3. **Lịch nhiều giờ `09:00–11:00`:** hiện ở cả cột `09` và `10`, không ở cột `11`. Ghim bằng test `buildScheduleRows` (Task 5).
4. **Hủy lịch người khác qua API:** PostgREST trả 200 + `[]` chứ không lỗi; UI không được báo thành công. Ghim bằng test `interpretCancelResult` (Task 6) và case SQL C8 (Task 2).
5. **Lịch bắc qua nửa đêm / đầu ngày:** lấy lịch theo ngày phải dùng khoảng `[D 00:00+07, D+1 00:00+07)` để lịch `07:00` HCM (= `00:00Z`) không rơi sang ngày trước. Ghim bằng test `dayRangeHoChiMinh` (Task 3).

---

## Bảng AC (đề xuất — spec chưa có AC ID, xem quyết định D1)

| AC ID | Given / When | Then quan sát được | Nguồn |
|---|---|---|---|
| AUTH-01 | Khách đăng ký email + mật khẩu | Đăng nhập được ngay; có dòng `profiles` role `student` | Spec M1 |
| AUTH-02 | User nhập sai mật khẩu / đăng xuất | Thông báo lỗi tiếng Việt / header trở về nút "Đăng nhập" | Spec M1 |
| AUTH-03 | Chưa đăng nhập bấm "Đặt phòng" / gọi API insert không session | Mở form đăng nhập / API từ chối `42501`, không có dòng mới | Spec M1, M3 |
| AUTH-04 | Student tự `UPDATE profiles set role='admin'` qua API | 0 dòng bị sửa, role vẫn `student` | Spec M1 |
| VIEW-01 | Mở view `schedule`, reload trang | Phòng + lịch `active` lấy từ Supabase, reload vẫn giữ nguyên | Spec M2, checklist "Reload" |
| VIEW-02 | Đổi ngày | Chỉ thấy lịch của ngày đó (theo giờ HCM); mặc định là hôm nay HCM | Spec M2 |
| VIEW-03 | Chọn chip phòng | Chỉ thấy hàng của phòng đó, không lẫn phòng khác | Spec M2, checklist "Lọc" |
| VIEW-04 | Có lịch `09:00–11:00` | Trục giờ `07:00…20:00` (14 cột); ô `09` và `10` hiển thị lịch | Spec M2 |
| VIEW-05 | Đang tải / ngày trống / lỗi mạng / thiếu env | Hiện trạng thái tương ứng, không crash; dùng được ở rộng 375px | Template spec §3 |
| BOOK-01 | Student gửi form hợp lệ | Lưu đúng phòng/giờ/chủ (`user_id = auth.uid()`); hiện trên lịch + "Lịch của tôi"; reload vẫn còn | Spec M3 |
| BOOK-02 | Form thiếu mục đích, `end <= start`, > 3h, ngoài `07–21`, ngày/giờ quá khứ | Thông báo lỗi tại form, **không gửi request** | Spec M3 |
| BOOK-03 | Gọi API trực tiếp với dữ liệu sai (giờ lẻ `09:30`, `end <= start`, > 3h, ngoài giờ, title rỗng) | Server trả `23514` (HTTP 400), DB không đổi | Spec M4, checklist |
| CONF-01 | Đặt trùng một phần / trùng hoàn toàn / bao chứa cùng phòng | `23P01` (HTTP 409), thông báo "trùng lịch", DB không đổi | Spec M4 |
| CONF-02 | `09:00–10:00` rồi `10:00–11:00` cùng phòng | Cả hai được lưu | Spec M4 |
| CONF-03 | Cùng giờ, khác phòng | Cả hai được lưu | Checklist |
| CONF-04 | Hai user gửi cùng lúc cùng phòng/giờ | Đúng 1 thành công, 1 nhận 409; DB có đúng 1 lịch `active` | Spec M4, checklist |
| CONF-05 | Hủy lịch rồi đặt lại đúng khung đó | Đặt lại thành công | Spec M6 |
| MINE-01 | User mở "Lịch của tôi" | Thấy lịch `active` + `cancelled` của chính mình, sắp theo `start_at`; không thấy lịch người khác | Spec M5 |
| CANC-01 | Chủ lịch bấm "Hủy lịch" | `status='cancelled'`, `cancelled_by`, `cancelled_at` được ghi; ô lịch trống lại; reload vẫn đúng | Spec M6 |
| CANC-02 | Student B gọi API hủy lịch của A | 0 dòng bị sửa, DB không đổi; UI (nếu đi qua UI) báo không có quyền | Spec M6, checklist |
| CANC-03 | Admin bấm "Hủy" trên bảng lịch tổng | Lịch của student chuyển `cancelled`, `cancelled_by` = admin | Spec M6 |
| CANC-04 | Chủ lịch gửi UPDATE đổi `title`/`start_at`/`user_id` | `42501` permission denied, DB không đổi | Spec M6 |
| OPS-01 | Mở URL production Vercel | Các AC trên chạy được trên Supabase Cloud; reload deep link không 404 | Spec M7 |
| OPS-02 | `git log -p`, `git ls-files` | Không có `.env`, key `service_role`, mật khẩu | Spec M7 |
| TEST-01 | `npm test` | Toàn bộ Vitest pass, kể cả khi `TZ` ≠ HCM | Spec M7 |

## Quyền dịch vụ ngoài (agent KHÔNG tự làm)

| # | Việc | Dịch vụ / quyền tối thiểu | Task | Người làm |
|---|---|---|---|---|
| X1 | Tạo project Supabase (region Singapore), lấy `Project URL` + `anon key` | Supabase org Owner/Admin | 0 | Nhóm/giảng viên |
| X2 | Tắt "Confirm email"; sau deploy đặt Site URL = domain Vercel | Supabase project Admin (Auth settings) | 0, 9 | Nhóm |
| X3 | Chạy migration + file kiểm tra SQL trong SQL Editor | Supabase project Developer trở lên | 2 | Nhóm |
| X4 | Tạo 3 tài khoản test (student A, student B, admin) + nâng admin bằng SQL | Supabase Auth Admin + SQL Editor | 0, 2 | Nhóm |
| X5 | Push branch lên `github.com/longd139/project_demo_slot_3_4` | Quyền write repo (git user hiện tại `hankfwr23r2` ≠ owner `longd139` — cần kiểm tra) | 9 | Chủ repo |
| X6 | Tạo project Vercel từ repo GitHub, cài Vercel GitHub App, set env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Vercel account/team member + GitHub repo admin (cài app) | 9 | Chủ repo |
| X7 | Chạy script kiểm chứng API với mật khẩu tài khoản test | Giữ `.env.verify` cục bộ, không chia sẻ | 8 | Nhóm |

Không bao giờ đưa `service_role` key, mật khẩu DB hay mật khẩu tài khoản test vào repo, chat với agent, hoặc biến môi trường Vercel.

## Quyết định còn thiếu (plan dùng giá trị mặc định để không bị chặn — cần chốt)

| ID | Câu hỏi | Mặc định trong plan | Ảnh hưởng nếu đổi |
|---|---|---|---|
| D1 | Spec chưa có AC ID. Duyệt bảng AC ở trên? | Dùng bảng trên | Đổi ID ở mọi task + evidence |
| D2 | Brief/slide minh họa **403** cho hủy sai quyền, nhưng Supabase trả **200 + 0 dòng**. Chấp nhận bằng chứng "0 dòng + DB không đổi"? | Chấp nhận, ghi rõ trong evidence | Nếu bắt buộc 403: thêm RPC `cancel_booking()` `RAISE` `42501` (+1 task) |
| D3 | Ai được xem bảng lịch? | Chỉ user đã đăng nhập (`authenticated`); khách thấy lời mời đăng nhập | Cho `anon` xem → lộ `user_email` qua API, cần view riêng |
| D4 | Hiện email người đặt trên bảng lịch? | Chỉ hiện với admin và chủ lịch; API vẫn trả `user_email` cho mọi user đã đăng nhập (chấp nhận cho MVP) | Ẩn hẳn → bỏ cột hoặc tạo view |
| D5 | Chặn giờ quá khứ ở server? | Không (chỉ client, theo spec) | Thêm trigger `BEFORE INSERT` |
| D6 | Giới hạn đặt trước bao xa / số lịch mỗi user? | Không giới hạn | Thêm CHECK/trigger + AC |
| D7 | Dùng chung 1 project Supabase cho dev, kiểm chứng và production? | Có; script kiểm chứng chỉ dùng ngày `VERIFY_DATE` (mặc định `2027-01-15`), để lại các lịch `cancelled` | Tách project → thêm X1 lần 2 |
| D8 | Branch production trên Vercel | `main` sau khi merge `feat/stitch-ui-gsap`; branch khác là Preview | — |
| D9 | Supabase free tier tự **pause sau 7 ngày** không hoạt động. Ai giữ project chạy trước buổi nghiệm thu? | Nhóm mở app ≤ 5 ngày trước nghiệm thu | Rủi ro demo hỏng |
| D10 | Email tài khoản test và admin | Email nhóm kiểm soát (không dùng email cá nhân của người ngoài) | — |
| D11 | Giữ phần overview tĩnh (`FEATURED_CARDS`, thống kê) là nội dung marketing? | Giữ, chỉ sửa chữ `08–12h` → `07–21h` và các nhãn "Dự kiến" của tính năng đã làm | — |
| D12 | Xác nhận trước khi hủy | Nút hai bước: "Hủy lịch" → "Xác nhận hủy" (không dùng `window.confirm`) | — |

## Cấu trúc file

| File | Trách nhiệm | Task |
|---|---|---|
| `src/lib/supabase.ts` | Đọc env, tạo client, kiểu `Room`/`Profile`/`Booking` | 1 |
| `supabase/migrations/20261202000001_roombook_schema.sql` | Schema, CHECK, EXCLUDE, RLS, GRANT, trigger | 2 |
| `supabase/tests/roombook_checks.sql` | Kiểm tra DB trong transaction `ROLLBACK` | 2 |
| `src/lib/bookingRules.ts` (+ `.test.ts`) | Giờ HCM, validate, overlap, map lỗi | 3 |
| `src/lib/authErrors.ts` (+ `.test.ts`), `src/hooks/useAuth.ts`, `src/components/AuthModal.tsx` | Đăng nhập/đăng ký | 4 |
| `src/lib/bookingApi.ts`, `src/lib/scheduleGrid.ts` (+ `.test.ts`), `src/hooks/useSchedule.ts` | Đọc dữ liệu, dựng lưới lịch | 5 |
| `src/lib/bookingApi.ts` (bổ sung, + `.test.ts`), `src/components/BookingModal.tsx` | Tạo lịch | 6 |
| `src/components/MyBookingsSection.tsx`, `src/hooks/useMyBookings.ts` | Lịch của tôi, hủy | 7 |
| `scripts/verify-api.mjs` | Kiểm chứng API thật trên cloud | 8 |
| `docs/evidence/` | Bằng chứng (log, ảnh, JSON) | 2–9 |

---

### Task 0: Chuẩn bị dịch vụ ngoài (người có quyền làm)

| | |
|---|---|
| **Mục tiêu** | Có project Supabase và quyền Vercel/GitHub để các task sau chạy được với dữ liệu thật |
| **AC** | Tiền đề cho mọi AC; không tự đóng AC nào |
| **Input** | Tài khoản Supabase, Vercel, GitHub của nhóm |
| **Output** | `Project URL`, `anon key` (giữ cục bộ); "Confirm email" đã tắt |
| **Phụ thuộc** | Không. Làm song song với Task 1 |
| **Quyền ngoài** | X1, X2 |

- [ ] **Step 1:** Tạo project Supabase `roombook`, region `Southeast Asia (Singapore)`. Lưu mật khẩu DB vào trình quản lý mật khẩu của nhóm.
- [ ] **Step 2:** Authentication → Providers → Email: tắt **Confirm email**.
- [ ] **Step 3:** Project Settings → API: chép `Project URL` và `anon public` key để dùng ở Task 1 Step 5.

**Bằng chứng:** ảnh màn hình trang Auth settings (Confirm email = off) lưu `docs/evidence/T0-auth-settings.png`, **che** URL/key.
**Điều kiện chuyển:** có URL + anon key; ảnh bằng chứng đã lưu.

---

### Task 1: Nền tảng — dependency, Vitest theo múi giờ lạ, env, Supabase client

| | |
|---|---|
| **Mục tiêu** | Project có Supabase client, chạy được test, không thể vô tình commit secret |
| **AC** | OPS-02, TEST-01 (phần hạ tầng) |
| **Input** | Repo hiện tại; URL + anon key từ Task 0 |
| **Output** | `npm test`; `supabase`, `isSupabaseConfigured`, các kiểu dữ liệu |
| **Phụ thuộc** | Không (Step 5 cần Task 0) |
| **Quyền ngoài** | Không |

**Files:**
- Modify: `package.json`, `package-lock.json`, `.gitignore`, `vite.config.ts`
- Create: `.env.example`, `vercel.json`, `src/lib/supabase.ts`, `src/lib/supabase.test.ts`

**Interfaces — Produces:**
```ts
export type UserRole = "student" | "admin";
export type BookingStatus = "active" | "cancelled";
export type Room = { id: string; name: string; capacity: number; location: string };
export type Profile = { id: string; email: string; role: UserRole };
export type Booking = {
  id: string; room_id: string; user_id: string; user_email: string; title: string;
  start_at: string; end_at: string; status: BookingStatus;
  cancelled_by: string | null; cancelled_at: string | null; created_at: string;
};
export function readSupabaseConfig(env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string }):
  { url: string; anonKey: string } | null;
export const supabase: SupabaseClient | null;   // null khi thiếu env
export const isSupabaseConfigured: boolean;
```

- [ ] **Step 1:** `npm install @supabase/supabase-js && npm install -D vitest`; thêm script `"test": "vitest run"`. Expected: exit 0.
- [ ] **Step 2:** Thêm vào `.gitignore`: `.env`, `.env.*`, `!.env.example`. Tạo `.env.example` với `VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co` và `VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY`. Tạo `vercel.json` với rewrite `/(.*)` → `/index.html`.
- [ ] **Step 3:** Trong `vite.config.ts` thêm `/// <reference types="vitest/config" />` và `test: { env: { TZ: "America/Los_Angeles" } }` để mọi test chạy ở múi giờ khác HCM.
- [ ] **Step 4:** Viết `src/lib/supabase.test.ts`: `readSupabaseConfig({})` → `null`; thiếu một trong hai biến → `null`; chuỗi rỗng/khoảng trắng → `null`; đủ hai biến → `{ url, anonKey }`. Chạy `npm test` → FAIL. Implement `src/lib/supabase.ts` (client tạo bằng `createClient(url, anonKey)` khi config khác `null`). Chạy `npm test` → PASS.
- [ ] **Step 5:** Tạo `.env` cục bộ từ Task 0. Chạy `git status --short` → `.env` **không** xuất hiện.
- [ ] **Step 6:** `npm run lint && npm test && npm run build` → exit 0. Commit `chore: add supabase client, vitest, env template, vercel config`.

**Bằng chứng:** output `npm test` + `git status --short` dán vào `docs/evidence/T1-setup.txt`.
**Điều kiện chuyển:** test pass; `.env` bị ignore; build không lỗi khi **không** có `.env` (xóa tạm để thử).

---

### Task 2: Database — schema, chống trùng, RLS, quyền theo cột + bộ kiểm tra SQL

| | |
|---|---|
| **Mục tiêu** | Mọi quy tắc toàn vẹn và phân quyền được Postgres cưỡng chế, có bằng chứng chạy được lại |
| **AC** | AUTH-01, AUTH-03, AUTH-04, BOOK-03, CONF-01, CONF-02, CONF-03, CONF-05, CANC-01, CANC-02, CANC-03, CANC-04 (mức DB) |
| **Input** | Spec M1, M4, M6; project Supabase (Task 0) |
| **Output** | Bảng `rooms`, `profiles`, `bookings` trên cloud; file kiểm tra in toàn `PASS` |
| **Phụ thuộc** | Task 0 (để áp dụng); viết file không cần |
| **Quyền ngoài** | X3, X4 |

**Files:**
- Create: `supabase/migrations/20261202000001_roombook_schema.sql`
- Create: `supabase/tests/roombook_checks.sql`

**Interfaces — Produces** (tên cột khớp kiểu `Booking` ở Task 1): bảng `rooms(id text pk, name, capacity, location)` seed `('a','Phòng A',6,'Tầng 2')`, `('b','Phòng B',10,'Tầng 2')`, `('c','Phòng C',4,'Tầng 3')`; `profiles(id uuid pk → auth.users on delete cascade, email, role default 'student' check in ('student','admin'), created_at)`; `bookings` như kiểu `Booking`, `user_id default auth.uid()`, `user_email default (auth.jwt() ->> 'email')`, `status default 'active'`.

- [ ] **Step 1: Viết migration** gồm:
  1. `create extension if not exists btree_gist;`
  2. Ba bảng trên + `check (char_length(trim(title)) > 0)`.
  3. `handle_new_user()` `language plpgsql security definer set search_path = public`, trigger `on_auth_user_created after insert on auth.users`.
  4. CHECK trên `bookings` (đặt tên để thông báo lỗi dễ đọc): `bookings_time_order` (`end_at > start_at`), `bookings_max_3h` (`end_at - start_at <= interval '3 hours'`), `bookings_whole_hours` (phút và giây của `start_at`/`end_at` theo `Asia/Ho_Chi_Minh` bằng 0), `bookings_operating_hours` (`start_at >= ngày_HCM(start_at) + 07:00` và `end_at <= ngày_HCM(start_at) + 21:00`, cả hai quy về `Asia/Ho_Chi_Minh`).
  5. `constraint bookings_no_overlap exclude using gist (room_id with =, tstzrange(start_at, end_at, '[)') with &&) where (status = 'active')`.
  6. RLS bật trên 3 bảng. Policy: `rooms` SELECT cho `authenticated`; `profiles` SELECT `id = auth.uid()` (không policy ghi nào); `bookings` SELECT cho `authenticated`; INSERT cho `authenticated` `with check (user_id = auth.uid() and status = 'active')`; UPDATE `using (status = 'active' and (user_id = auth.uid() or exists(select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')))` `with check (status = 'cancelled' and cancelled_by = auth.uid())`.
  7. Quyền theo cột: `revoke insert, update, delete on bookings from anon, authenticated;` `grant insert (room_id, title, start_at, end_at) on bookings to authenticated;` `grant update (status, cancelled_by, cancelled_at) on bookings to authenticated;` `revoke all on rooms, profiles from anon;`.
- [ ] **Step 2: Viết `supabase/tests/roombook_checks.sql`** — toàn bộ bọc trong `begin; … rollback;`. Tạo 3 user giả trong `auth.users` (trigger tự tạo profile), nâng 1 user thành admin, đóng vai user bằng `set local role authenticated` + `select set_config('request.jwt.claims', '{"sub":"<uuid>","email":"…","role":"authenticated"}', true)`. Mỗi case `raise notice 'PASS Cx'` hoặc `raise exception 'FAIL Cx'`. Ngày dùng `2027-01-15`:

  | Case | Vai | Thao tác | Kỳ vọng | AC |
  |---|---|---|---|---|
  | C1 | A | insert phòng `a` `09–10` | thành công, `user_id` = A, `user_email` = email A | BOOK-01 |
  | C2 | B | insert `a` `09–10` (trùng hoàn toàn) | `23P01` | CONF-01 |
  | C3 | B | insert `a` `08–10` (bao chứa C1) và `a` `09–11` (trùng một phần với C1) | mỗi cái `23P01` | CONF-01 |
  | C4 | B | insert `a` `10–11` | thành công | CONF-02 |
  | C5 | B | insert `b` `09–10` | thành công | CONF-03 |
  | C6 | A | insert `09:30–10:30`, `10–10`, `11–15`, `06–07`, `20–22`, title `'  '` | mỗi cái `23514` | BOOK-03 |
  | C7 | A | insert với `user_id` = B | `42501` | AUTH-03 |
  | C8 | B | update hủy lịch C1 của A | 0 dòng; dòng C1 vẫn `active` | CANC-02 |
  | C9 | A | update `title` / `start_at` của C1 | `42501` | CANC-04 |
  | C10 | A | hủy C1 → rồi B insert `a` `09–10` | 1 dòng bị sửa, `cancelled_by` = A; insert sau đó thành công | CANC-01, CONF-05 |
  | C11 | Admin | hủy lịch C4 của B | 1 dòng, `cancelled_by` = admin | CANC-03 |
  | C12 | A | `update profiles set role='admin'` | 0 dòng hoặc `42501`; role vẫn `student` | AUTH-04 |
  | C13 | anon | insert bất kỳ | `42501` | AUTH-03 |
  | C14 | — | đếm `profiles` của 3 user giả | 3 dòng, role mặc định `student` | AUTH-01 |

- [ ] **Step 3 (X3):** Chạy migration trong SQL Editor của Supabase. Expected: "Success. No rows returned".
- [ ] **Step 4 (X3):** Chạy `roombook_checks.sql`. Expected: 14 dòng `PASS`, không `FAIL`, kết thúc bằng `ROLLBACK` (bảng `bookings` vẫn trống: `select count(*) from bookings` → `0`).
- [ ] **Step 5:** Commit `feat(db): roombook schema, overlap exclusion, RLS and column grants` (2 file SQL).

**Bằng chứng:** output Step 4 lưu `docs/evidence/T2-sql-checks.txt`; ảnh Table Editor thấy 3 bảng + `rooms` có 3 dòng.
**Điều kiện chuyển:** 14/14 PASS trên Supabase Cloud; `bookings` trống sau khi chạy; migration file trong repo trùng với bản đã chạy.

---

### Task 3: Quy tắc thời gian và đặt lịch (TDD, không phụ thuộc cloud)

| | |
|---|---|
| **Mục tiêu** | Một nguồn duy nhất cho giờ HCM, validate form, kiểm tra chồng lấn, map lỗi |
| **AC** | BOOK-02, CONF-01/02 (mức client), TEST-01, Review Focus 1, 5 |
| **Input** | Spec M3, M4; Global Constraints |
| **Output** | `src/lib/bookingRules.ts` |
| **Phụ thuộc** | Task 1 |
| **Quyền ngoài** | Không |

**Interfaces — Produces:**
```ts
export const OPERATING_START_HOUR = 7, OPERATING_END_HOUR = 21, MAX_DURATION_HOURS = 3;
export const SCHEDULE_HOURS: number[];                       // [7, 8, …, 20]
export function toHoChiMinhIso(date: string, hour: number): string;           // "2026-12-02T07:00:00+07:00"
export function toHoChiMinhParts(iso: string): { date: string; hour: number }; // ngược lại
export function dayRangeHoChiMinh(date: string): { from: string; to: string }; // [D 00:00+07, D+1 00:00+07)
export function getTodayHoChiMinh(now?: Date): string;                        // "YYYY-MM-DD"
export type BookingInput = { roomId: string; date: string; startHour: number; endHour: number; title: string };
export function validateBookingInput(input: BookingInput, now?: Date): string | null;
export function hasBookingOverlap(
  candidate: { roomId: string; startAt: string; endAt: string },
  existing: Pick<Booking, "room_id" | "start_at" | "end_at" | "status">[],
): boolean;
export function mapSupabaseBookingError(error: { code?: string; message?: string } | null): string;
```

- [ ] **Step 1: Viết test `src/lib/bookingRules.test.ts`** (chạy dưới `TZ=America/Los_Angeles`):
  - `toHoChiMinhIso("2026-12-02", 7)` → `"2026-12-02T07:00:00+07:00"`; `new Date(...).toISOString()` → `"2026-12-02T00:00:00.000Z"`; hour `21` → `"2026-12-02T21:00:00+07:00"`.
  - `toHoChiMinhParts("2026-12-02T00:00:00Z")` → `{ date: "2026-12-02", hour: 7 }`; `toHoChiMinhParts("2026-12-01T17:00:00Z")` → `{ date: "2026-12-02", hour: 0 }`.
  - `dayRangeHoChiMinh("2026-12-31")` → `{ from: "2026-12-31T00:00:00+07:00", to: "2027-01-01T00:00:00+07:00" }`.
  - `getTodayHoChiMinh(new Date("2026-12-01T18:30:00Z"))` → `"2026-12-02"`.
  - `validateBookingInput` với `now = new Date("2026-12-02T09:30:00+07:00")`: trả lỗi khi title `"  "`, `startHour 6`, `endHour 22`, `endHour === startHour`, `9→13` (4h), date `"2026-12-01"`, date hôm nay `startHour 9`; trả `null` cho hôm nay `10→11`, ngày `"2026-12-03"` `7→10`; với `now = 09:00:00` đúng, hôm nay `9→10` → `null`.
  - `hasBookingOverlap`: `[09,10)` vs active `[10,11)` → `false`; vs active `[09:00,11:00)` cho candidate `[10,11)` → `true`; vs `cancelled` `[09,10)` → `false`; khác phòng → `false`.
  - `mapSupabaseBookingError`: `{code:"23P01"}` → chứa `"trùng"`; `"23514"` → chứa `"không hợp lệ"`; `"42501"` → chứa `"quyền"`; `{code:"XX000"}` và `null` → thông báo chung không rỗng.
- [ ] **Step 2:** `npm test` → FAIL (module chưa tồn tại).
- [ ] **Step 3:** Implement bằng `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", … })` và chuỗi offset `+07:00` cố định (Việt Nam không có giờ mùa hè); không dùng `Date#getHours()`.
- [ ] **Step 4:** `npm test` → PASS. `npm run lint && npm run build` → exit 0.
- [ ] **Step 5:** Commit `feat: booking time rules, overlap check, error mapping`.

**Bằng chứng:** output `npm test` (tên từng test) → `docs/evidence/T3-unit.txt`.
**Điều kiện chuyển:** mọi test pass dưới `TZ=America/Los_Angeles`; không có hàm nào gọi `getHours()`/`getDate()` local (grep).

---

### Task 4: Đăng nhập / đăng ký / đăng xuất

| | |
|---|---|
| **Mục tiêu** | User có danh tính thật từ Supabase Auth, thấy role của mình ở header |
| **AC** | AUTH-01, AUTH-02, AUTH-03 (phần UI) |
| **Input** | `supabase` (Task 1), bảng `profiles` + trigger (Task 2) |
| **Output** | `useAuth`, `AuthModal`, header có trạng thái đăng nhập |
| **Phụ thuộc** | Task 1; Task 2 đã áp dụng lên cloud để kiểm thủ công |
| **Quyền ngoài** | Không (dùng project đã có) |

**Files:**
- Create: `src/lib/authErrors.ts`, `src/lib/authErrors.test.ts`, `src/hooks/useAuth.ts`, `src/components/AuthModal.tsx`
- Modify: `src/App.tsx` (header `.rb-header-right`, khoảng dòng 343–372), `src/App.css`

**Interfaces — Produces:**
```ts
export function mapAuthError(error: { message?: string; code?: string } | null): string;
export function useAuth(): {
  user: User | null; profile: Profile | null; loading: boolean;
  signIn(email: string, password: string): Promise<string | null>;   // null = thành công, string = lỗi tiếng Việt
  signUp(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
};
// AuthModal props
{ open: boolean; onClose(): void; signIn: …; signUp: … }
```

- [ ] **Step 1:** Test `mapAuthError`: `code "invalid_credentials"` → "Email hoặc mật khẩu không đúng"; `"user_already_exists"` → "Email đã được đăng ký"; `"weak_password"` → chứa "Mật khẩu"; `null`/khác → thông báo chung. `npm test` → FAIL → implement → PASS.
- [ ] **Step 2:** `useAuth`: lấy session bằng `supabase.auth.getSession()`, theo dõi `onAuthStateChange`, đọc `profiles` theo `user.id`. Khi `supabase === null`: `loading=false`, mọi hàm trả "Chưa cấu hình Supabase".
- [ ] **Step 3:** `AuthModal`: tab "Đăng nhập"/"Đăng ký", input email (`type="email"`, required) + mật khẩu (`minLength=6`), nút disabled khi đang gửi, lỗi hiện trong `role="alert"`, đóng bằng `Esc` và nút ×, focus vào ô email khi mở.
- [ ] **Step 4:** Header: thay nút avatar `RB` bằng nút "Đăng nhập" khi chưa có user; khi có user hiện email rút gọn + badge role + "Đăng xuất". Giữ nút "Đặt phòng ngay".
- [ ] **Step 5:** `npm run lint && npm test && npm run build` → exit 0. Commit `feat: supabase auth with sign-in modal`.

**Cách kiểm tra thủ công (`npm run dev`, Supabase thật):** đăng ký `studentA`, reload vẫn đăng nhập; đăng xuất; đăng nhập sai mật khẩu; Table Editor `profiles` có dòng mới role `student`.
**Bằng chứng:** 3 ảnh (đã đăng nhập + badge, lỗi sai mật khẩu, dòng `profiles`) → `docs/evidence/T4-*.png`.
**Điều kiện chuyển:** AUTH-01, AUTH-02 quan sát được; GSAP và 3 view không đổi (so ảnh trước/sau view `overview`).

---

### Task 5: Bảng lịch dữ liệu thật `07:00–21:00`, chọn ngày, lọc phòng

| | |
|---|---|
| **Mục tiêu** | View `schedule` đọc phòng + lịch thật từ Supabase, bỏ hoàn toàn dữ liệu mẫu |
| **AC** | VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, Review Focus 3, 5 |
| **Input** | `bookingRules` (Task 3), `useAuth` (Task 4), bảng `rooms`/`bookings` |
| **Output** | `bookingApi` (đọc), `buildScheduleRows`, `useSchedule`, view `schedule` mới |
| **Phụ thuộc** | Task 3, Task 4 |
| **Quyền ngoài** | Không |

**Files:**
- Create: `src/lib/bookingApi.ts`, `src/lib/scheduleGrid.ts`, `src/lib/scheduleGrid.test.ts`, `src/hooks/useSchedule.ts`
- Modify: `src/App.tsx` (view `schedule` dòng 683–817; import dòng 4; chữ `08–12h` dòng 466 và `Khung giờ 08:00 – 12:00` dòng 48), `src/data.ts` (xóa export `bookings` và `rooms`), `src/App.css`

**Interfaces — Produces:**
```ts
// bookingApi.ts
export type ActionResult = { ok: true } | { ok: false; error: string };
export function fetchRooms(): Promise<Room[]>;                          // order by id
export function fetchDayBookings(date: string): Promise<Booking[]>;     // status='active', start_at < to, end_at > from (dayRangeHoChiMinh)
// scheduleGrid.ts
export type ScheduleCell = { hour: number; booking: Booking | null; isStart: boolean };
export type ScheduleRow = { room: Room; cells: ScheduleCell[] };
export function buildScheduleRows(rooms: Room[], bookings: Booking[], hours: number[], roomFilter: string): ScheduleRow[];
// useSchedule.ts
export function useSchedule(date: string, enabled: boolean): {
  rooms: Room[]; bookings: Booking[]; loading: boolean; error: string | null; refresh(): Promise<void>;
};
```

- [ ] **Step 1:** Test `buildScheduleRows`: lịch phòng `a` `09:00–11:00` → ô `9` và `10` có booking, `isStart` chỉ ở `9`, ô `11` `null`; lịch `cancelled` không xuất hiện; `roomFilter "b"` → chỉ 1 hàng phòng `b`; `"all"` → 3 hàng theo thứ tự đầu vào; `SCHEDULE_HOURS` → 14 ô mỗi hàng. FAIL → implement (dùng `toHoChiMinhParts`) → PASS.
- [ ] **Step 2:** `bookingApi` đọc + `useSchedule` (gọi lại khi `date` đổi; bỏ kết quả của request cũ nếu date đã đổi).
- [ ] **Step 3:** Sửa view `schedule`: tiêu đề "Lịch phòng"; `<input type="date">` mặc định `getTodayHoChiMinh()`; chip phòng lấy từ `rooms` của DB; cột `SCHEDULE_HOURS`; ô `isStart` hiện tiêu đề + `HH:00–HH:00`, ô tiếp theo hiện dải nối; trạng thái: chưa đăng nhập (D3) → panel mời đăng nhập; `loading` → skeleton; lỗi → `.rb-notice` + nút "Thử lại"; ngày trống → dòng "Chưa có lịch trong ngày này"; `!isSupabaseConfigured` → thông báo thiếu cấu hình. Bảng cuộn ngang trên màn hình hẹp.
- [ ] **Step 4:** Xóa `bookings`, `rooms` khỏi `src/data.ts`; sửa chữ dòng 48 và 466 thành `07:00 – 21:00` / `07–21h`; đổi nhãn "Dự kiến" của các tính năng đã làm trong `features` (D11).
- [ ] **Step 5:** `grep -rn "localStorage\|sessionStorage" src` → không kết quả. `npm run lint && npm test && npm run build` → exit 0. Commit `feat: live 07-21h schedule with date and room filters`.

**Cách kiểm tra thủ công:** thêm 2 lịch bằng SQL Editor (`a` `09–11`, `b` `14–15`, ngày mai); mở app → thấy đúng ô; reload → vẫn thấy; đổi sang hôm nay → không thấy; chip `Phòng B` → chỉ hàng B; DevTools Network offline → thông báo lỗi; DevTools 375px.
**Bằng chứng:** ảnh bảng lịch (desktop + 375px), ảnh Network tab request `bookings?…` → `docs/evidence/T5-*.png`.
**Điều kiện chuyển:** VIEW-01…05 quan sát được; `src/data.ts` không còn lịch mẫu; xóa 2 lịch test sau khi chụp.

---

### Task 6: Đặt phòng

| | |
|---|---|
| **Mục tiêu** | User đã đăng nhập tạo lịch qua form; lỗi client và server đều hiện rõ |
| **AC** | BOOK-01, BOOK-02, CONF-01 (UI), AUTH-03 (UI), Review Focus 2, 4 |
| **Input** | `validateBookingInput`, `hasBookingOverlap`, `mapSupabaseBookingError` (Task 3); `useSchedule.refresh` (Task 5); `useAuth` (Task 4) |
| **Output** | `createBooking`, `cancelBooking`, `interpretInsertResult`, `interpretCancelResult`, `BookingModal` |
| **Phụ thuộc** | Task 5 |
| **Quyền ngoài** | Không |

**Files:**
- Modify: `src/lib/bookingApi.ts`, `src/App.tsx` (nút "Đặt phòng · xem phạm vi" dòng 721–731 và "Đặt phòng ngay" ở header), `src/App.css`
- Create: `src/lib/bookingApi.test.ts`, `src/components/BookingModal.tsx`

**Interfaces — Produces:**
```ts
export function interpretInsertResult(res: { error: { code?: string; message?: string } | null }): ActionResult;
export function interpretCancelResult(res: { data: { id: string }[] | null; error: { code?: string; message?: string } | null }): ActionResult;
export function createBooking(input: BookingInput): Promise<ActionResult>;  // insert chỉ room_id, title (trim), start_at, end_at
export function cancelBooking(bookingId: string, actorId: string): Promise<ActionResult>;
// update {status:'cancelled', cancelled_by: actorId, cancelled_at: new Date().toISOString()}
// .eq('id', bookingId).eq('status','active').select('id') → interpretCancelResult
// BookingModal props
{ open: boolean; rooms: Room[]; defaultDate: string; defaultRoomId?: string; existing: Booking[];
  onClose(): void; onCreated(): void }
```

- [ ] **Step 1:** Test: `interpretInsertResult({error:null})` → `{ok:true}`; `{error:{code:"23P01"}}` → `ok:false`, error chứa "trùng"; `interpretCancelResult({data:[{id:"x"}],error:null})` → `{ok:true}`; `{data:[],error:null}` → error `"Bạn không có quyền hủy lịch này hoặc lịch đã được hủy."`; `{data:null,error:{code:"42501"}}` → chứa "quyền". FAIL → implement → PASS.
- [ ] **Step 2:** `createBooking`, `cancelBooking` gọi Supabase và trả qua hai hàm interpret.
- [ ] **Step 3:** `BookingModal`: chọn phòng, ngày (`min = getTodayHoChiMinh()`), giờ bắt đầu `07…20`, giờ kết thúc `startHour+1 … min(startHour+3, 21)`, mục đích (bắt buộc, tối đa 120 ký tự). Khi gửi: `validateBookingInput` → lỗi thì hiện, không gọi API; nếu `date === defaultDate` thì `hasBookingOverlap` với `existing` → báo trùng, không gọi API; nút "Đặt" disabled khi `pending`. Thành công → `onCreated()` + đóng + thông báo "Đã đặt …". Lỗi server → giữ modal + hiện lỗi + gọi `onCreated()` để làm mới bảng (không thêm lịch giả vào state).
- [ ] **Step 4:** Nối nút: chưa đăng nhập → mở `AuthModal`; đã đăng nhập → mở `BookingModal`. Bấm ô trống trên bảng → mở modal với phòng/giờ điền sẵn.
- [ ] **Step 5:** `npm run lint && npm test && npm run build` → exit 0. Commit `feat: booking modal with client and server validation`.

**Cách kiểm tra thủ công:** đặt `a` ngày mai `09–10` → hiện trên bảng, reload còn; thử từng lỗi BOOK-02 → Network không có request POST; mở 2 tab cùng user, tab 1 đặt `a 10–11`, tab 2 (chưa refresh) đặt `a 10–12` → thông báo trùng, bảng tự làm mới; Slow 3G + bấm "Đặt" 3 lần → 1 request.
**Bằng chứng:** ảnh lịch vừa tạo + dòng trong Table Editor (đúng `user_id`); ảnh lỗi trùng + response 409 trong Network → `docs/evidence/T6-*.png`.
**Điều kiện chuyển:** BOOK-01, BOOK-02, CONF-01 qua UI đạt; không có POST khi lỗi client.

---

### Task 7: Lịch của tôi, hủy lịch, admin hủy trên bảng

| | |
|---|---|
| **Mục tiêu** | User xem và hủy lịch của mình; admin hủy được mọi lịch active |
| **AC** | MINE-01, CANC-01, CANC-03, CONF-05 (UI), D4, D12 |
| **Input** | `cancelBooking` (Task 6), `useAuth.profile.role` (Task 4), `useSchedule.refresh` (Task 5) |
| **Output** | `fetchMyBookings`, `useMyBookings`, `MyBookingsSection`, nút hủy trên bảng |
| **Phụ thuộc** | Task 6; tài khoản admin (X4) |
| **Quyền ngoài** | X4 (nâng admin: `update public.profiles set role='admin' where email='<admin>';`) |

**Files:**
- Modify: `src/lib/bookingApi.ts`, `src/App.tsx`, `src/App.css`
- Create: `src/hooks/useMyBookings.ts`, `src/components/MyBookingsSection.tsx`

**Interfaces — Produces:**
```ts
export function fetchMyBookings(userId: string): Promise<Booking[]>;  // user_id = userId, mọi status, order start_at asc
export function useMyBookings(userId: string | null): { items: Booking[]; loading: boolean; error: string | null; refresh(): Promise<void> };
// MyBookingsSection props
{ items: Booking[]; rooms: Room[]; loading: boolean; error: string | null; onCancel(id: string): Promise<ActionResult> }
```

- [ ] **Step 1:** `fetchMyBookings`, `useMyBookings`.
- [ ] **Step 2:** `MyBookingsSection` dưới bảng lịch (chỉ khi đăng nhập): mỗi dòng tên phòng, ngày `dd/mm/yyyy`, `HH:00–HH:00` (qua `toHoChiMinhParts`), mục đích, badge `Đang hiệu lực`/`Đã hủy`; nút hai bước "Hủy lịch" → "Xác nhận hủy" chỉ cho `active`; trống → "Bạn chưa có lịch nào".
- [ ] **Step 3:** Trên bảng lịch: ô `isStart` hiện nút "Hủy" khi `booking.user_id === user.id` hoặc `profile.role === "admin"`; admin thấy thêm `user_email` (D4).
- [ ] **Step 4:** Sau mọi lần hủy (thành công hay lỗi) gọi `refresh()` của cả `useSchedule` và `useMyBookings`; hiện kết quả qua `.rb-notice`.
- [ ] **Step 5:** `npm run lint && npm test && npm run build` → exit 0. Commit `feat: my bookings list, owner and admin cancel`.

**Cách kiểm tra thủ công:** A đặt `a 13–14` → thấy trong "Lịch của tôi"; B đăng nhập → không thấy lịch của A trong danh sách của B, không có nút "Hủy" trên ô của A; A hủy → badge `Đã hủy`, ô trống, reload vẫn đúng; B đặt lại `a 13–14` → thành công; admin hủy lịch của B → Table Editor `cancelled_by` = id admin.
**Bằng chứng:** ảnh danh sách A trước/sau hủy, ảnh B đặt lại khung, ảnh admin hủy + dòng DB → `docs/evidence/T7-*.png`.
**Điều kiện chuyển:** MINE-01, CANC-01, CANC-03, CONF-05 qua UI đạt.

---

### Task 8: Kiểm chứng API trực tiếp trên Supabase Cloud (đồng thời, sai quyền, dữ liệu sai)

| | |
|---|---|
| **Mục tiêu** | Bằng chứng server từ chối khi bỏ qua UI, bằng HTTP status thật — đúng yêu cầu checklist "request trực tiếp", "hai request cùng lúc" |
| **AC** | CONF-04, CANC-02, CANC-04, BOOK-03, AUTH-03 (mức HTTP), D2 |
| **Input** | 3 tài khoản test (X4), `VERIFY_DATE` |
| **Output** | `scripts/verify-api.mjs`, file JSON bằng chứng |
| **Phụ thuộc** | Task 2 đã áp dụng; Task 7 (để có tài khoản admin) |
| **Quyền ngoài** | X7 |

**Files:**
- Create: `scripts/verify-api.mjs`; thêm script `"verify:api": "node --env-file=.env.verify scripts/verify-api.mjs"`; mục `.env.verify` vào `.env.example` dưới dạng chú thích (không giá trị thật)

**Interfaces:** đọc env `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `STUDENT_A_EMAIL/PASSWORD`, `STUDENT_B_EMAIL/PASSWORD`, `ADMIN_EMAIL/PASSWORD`, `VERIFY_DATE` (mặc định `2027-01-15`). Ghi `docs/evidence/T8-api-<ISO timestamp>.json` dạng `[{ case, ac, request, status, code, rowsAffected, pass }]`, exit 1 nếu có case fail.

- [ ] **Step 1:** Viết script, mỗi user một client riêng (`persistSession: false`). Case:
  - **V1 CONF-04:** A và B `Promise.all` insert `a` `08–09` → đúng một `status 201`, một `409`/`23P01`; query lại → đúng 1 dòng active.
  - **V2 BOOK-03:** A insert `09:30–10:30` → `400`/`23514`; `end <= start` → `400`.
  - **V3 CANC-02:** B update hủy lịch V1 của A (hoặc ngược lại tùy ai thắng) → `200`, `rowsAffected 0`; đọc lại → vẫn `active`.
  - **V4 CANC-04:** chủ lịch PATCH `title` → `401/403`, code `42501`.
  - **V5 AUTH-03:** client không đăng nhập insert → `401`, code `42501`.
  - **Dọn dẹp:** chủ lịch hủy mọi lịch script tạo (D7).
- [ ] **Step 2 (X7):** Tạo `.env.verify` cục bộ; `git status --short` → không thấy file. Chạy `npm run verify:api` 3 lần liên tiếp. Expected: mỗi lần 5/5 pass (V1 pass cả 3 lần chứng minh không race).
- [ ] **Step 3:** `npm run lint` → exit 0. Commit script + 1 file JSON bằng chứng (kiểm tra JSON không chứa token/mật khẩu).

**Bằng chứng:** 3 file JSON + ảnh Table Editor lọc `VERIFY_DATE` cho thấy chỉ có 1 lịch từng `active` ở khung V1.
**Điều kiện chuyển:** 3 lần chạy đều 5/5; JSON đã soát không chứa secret; nhóm ghi nhận D2.

---

### Task 9: Deploy Vercel, README, chỉ mục bằng chứng

| | |
|---|---|
| **Mục tiêu** | Bản production trên Vercel dùng Supabase Cloud, mọi AC có bằng chứng truy được |
| **AC** | OPS-01, OPS-02, toàn bộ AC (chạy lại trên production) |
| **Input** | Task 1–8 đạt; quyết định D8 |
| **Output** | URL production; README cập nhật; Evidence index trong checklist |
| **Phụ thuộc** | Task 1–8 |
| **Quyền ngoài** | X2 (Site URL), X5, X6 |

**Files:**
- Modify: `README.md` (bỏ câu "chưa có backend…", thêm Supabase setup, env, migration, chạy test, verify API, deploy, lỗi thường gặp: project bị pause D9)
- Modify: `docs/05-verification-checklist.md` (điền bảng **Evidence index**: ID = AC ID, Version = commit SHA, link file trong `docs/evidence/`)

- [ ] **Step 1 (X5):** Push branch; tạo PR vào `main` (D8). Không tạo issue.
- [ ] **Step 2 (X6):** Vercel → Import repo → framework Vite, build `npm run build`, output `dist`; thêm 2 env cho Production + Preview; deploy.
- [ ] **Step 3 (X2):** Supabase → Authentication → URL Configuration → Site URL = domain production Vercel.
- [ ] **Step 4:** Trên URL production chạy lại checklist thủ công của Task 4–7 bằng 3 tài khoản test; mở thẳng `/<bất kỳ>` → không 404 (rewrite).
- [ ] **Step 5:** `git ls-files | grep -i "\.env"` → chỉ `.env.example`; `git log -p | grep -i "service_role\|eyJ"` → không có key thật ngoài placeholder.
- [ ] **Step 6:** Cập nhật README và Evidence index. `npm run lint && npm test && npm run build` → exit 0. Commit `docs: deployment guide and evidence index`.

**Bằng chứng:** URL production + SHA đã deploy; ảnh Vercel deployment "Ready"; ảnh các luồng chính trên domain production → `docs/evidence/T9-*.png`; Evidence index đủ 25 AC.
**Điều kiện chuyển (nghiệm thu MVP):** mọi AC trong bảng có trạng thái "Đạt" kèm link bằng chứng trên bản production; không AC nào đánh "Đạt" mà chưa chạy; các quyết định D1–D12 đã được chốt hoặc ghi rõ là giữ mặc định.

---

## Phụ thuộc giữa các task

```
Task 0 (người) ─┬──────────────► Task 2 (áp dụng) ──► Task 4 … 7 (kiểm thủ công)
Task 1 ─► Task 3 ─► Task 4 ─► Task 5 ─► Task 6 ─► Task 7 ─► Task 8 ─► Task 9
                                                        (X4) ─┘   (X7)    (X2,X5,X6)
```
Viết code Task 1–7 không cần cloud; **cổng nghiệm thu** của Task 2, 4–9 cần Supabase thật.
