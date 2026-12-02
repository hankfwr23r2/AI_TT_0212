# RoomBook MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the RoomBook MVP (Auth, Schedule `07:00–21:00`, Booking, Double-Booking Prevention, My Bookings, Soft-Cancel with Student/Admin Ownership, Verification & Vercel Deploy) while preserving the existing UI design in `src/App.tsx`.

**Architecture:** Pure client-side React + TypeScript (Vite) deployed on Vercel, communicating directly with Supabase Cloud via `@supabase/supabase-js` (PostgREST + Auth). Data integrity, overlap prevention (`EXCLUDE USING gist` on `[start_at, end_at)`), and ownership authorization (`RLS` for `student` vs `admin`) are enforced at the Postgres layer without a custom backend server.

**Tech Stack:** React 19, TypeScript, Vite 8, `@supabase/supabase-js`, Supabase Postgres + Auth + RLS, Vitest, Vercel.

**Spec:** [2026-12-02-roombook-mvp-design.md](file:///d:/AI_TT_0212/project_demo_slot_3_4/docs/superpowers/specs/2026-12-02-roombook-mvp-design.md)

## Global Constraints

- Preserve the existing UI design, palette, typography, 3 views (`overview`, `schedule`, `learning`), and GSAP animations in `src/App.tsx` and `src/App.css`.
- No custom backend server; all data and auth calls go directly to Supabase via `@supabase/supabase-js`.
- Timezone: `Asia/Ho_Chi_Minh` (`+07:00`); operating hours `07:00–21:00`; integer hours only; duration `1..3` hours; half-open interval `[start_at, end_at)` (adjacent bookings allowed).
- Soft cancel only (`status = 'cancelled'`, `cancelled_by`, `cancelled_at`); cancelled bookings do not block rooms.
- Never commit `.env` or real Supabase keys/tokens; only commit `.env.example`.

## Review Focus

- **Midnight / timezone boundary (`Asia/Ho_Chi_Minh` vs UTC):** Converting `YYYY-MM-DD` + integer hour `7..21` into `timestamptz` without shifting dates or hours when the browser is in a different timezone.
- **Adjacent bookings `[09:00, 10:00)` and `[10:00, 11:00)`:** Client-side overlap check and Postgres `tstzrange(start_at, end_at, '[)')` must allow touching endpoints while rejecting any 1-hour overlap.
- **Past-hour booking on today's date:** Rule is `start_at >= now()` (Asia/Ho_Chi_Minh). At `09:30` today, start `09:00` is rejected and `10:00` is accepted; at exactly `09:00:00`, start `09:00` is accepted. Checked client-side before and at submit.
- **Postgres `23P01` / `23514` / `42501` and RLS 0-row update:** Exclusion violation (`23P01`), CHECK violation (`23514`), and INSERT RLS denial (`42501`) map to clear Vietnamese messages. A cross-user cancel returns **no error** from PostgREST, only 0 updated rows, so `cancelBooking` must detect an empty `.select()` result. None of these may mutate UI state.
- **Multi-hour booking display (`09:00–11:00`):** A 2-hour or 3-hour booking must render across all its covered hour columns (`09:00` and `10:00`) in the `07:00–21:00` schedule table.

---

### Task 1: Vitest Setup, Env Template, and Vercel Config

**Files:**
- Modify: `package.json`
- Modify: `.gitignore`
- Create: `.env.example`
- Create: `vercel.json`

**Interfaces:**
- Consumes: none
- Produces: `npm test` script running Vitest, `@supabase/supabase-js` installed, `.env.example` documenting `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

- [ ] **Step 1: Install `@supabase/supabase-js` and `vitest`**

Run: `npm install @supabase/supabase-js && npm install -D vitest`
Expected: `package.json` and `package-lock.json` updated with exit code 0.

- [ ] **Step 2: Add `"test": "vitest run"` to `package.json` scripts**

Edit `package.json` `"scripts"` to include `"test": "vitest run"`.

- [ ] **Step 3: Ignore `.env` files**

Append to `.gitignore`:
```gitignore
.env
.env.*
!.env.example
```

- [ ] **Step 4: Create `.env.example` and `vercel.json`**

`.env.example`:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```
`vercel.json`:
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

- [ ] **Step 5: Verify `npm run build` and `npm run lint` still pass**

Run: `npm run lint && npm run build`
Expected: Exit code 0.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json .gitignore .env.example vercel.json
git commit -m "chore: add supabase client, vitest, env example, and vercel config"
```

---

### Task 2: Supabase Schema, Exclusion Constraint, and RLS Migration

**Files:**
- Create: `supabase/migrations/20261202000001_roombook_schema.sql`

**Interfaces:**
- Consumes: none
- Produces: Postgres tables `rooms`, `profiles`, `bookings`, trigger `on_auth_user_created`, `EXCLUDE USING gist` constraint `bookings_no_overlap`, `CHECK` constraints, and `RLS` policies for `student` and `admin`.

- [ ] **Step 1: Write `supabase/migrations/20261202000001_roombook_schema.sql`**

Include:
1. `CREATE EXTENSION IF NOT EXISTS btree_gist;`
2. `rooms (id text PK, name text not null, capacity int not null, location text not null)` + seed `('a', 'Phòng A', 6, 'Tầng 2')`, `('b', 'Phòng B', 10, 'Tầng 2')`, `('c', 'Phòng C', 4, 'Tầng 3')`.
3. `profiles (id uuid PK references auth.users(id) on delete cascade, email text not null, role text not null default 'student' check (role in ('student', 'admin')), created_at timestamptz not null default now())` + trigger `handle_new_user()` on `auth.users` insert. The function **must** be declared `LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`, otherwise the insert into `profiles` is blocked by RLS and sign-up fails.
4. `bookings (id uuid PK default gen_random_uuid(), room_id text not null references rooms(id), user_id uuid not null default auth.uid() references profiles(id), user_email text not null, title text not null check (char_length(trim(title)) > 0), start_at timestamptz not null, end_at timestamptz not null, status text not null default 'active' check (status in ('active', 'cancelled')), cancelled_by uuid references profiles(id), cancelled_at timestamptz, created_at timestamptz not null default now())`.
5. `CHECK` constraints on `bookings`:
   - `end_at > start_at`
   - `end_at - start_at <= interval '3 hours'`
   - `EXTRACT(MINUTE FROM start_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = 0 AND EXTRACT(SECOND FROM start_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = 0`
   - `EXTRACT(MINUTE FROM end_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = 0 AND EXTRACT(SECOND FROM end_at AT TIME ZONE 'Asia/Ho_Chi_Minh') = 0`
   - `EXTRACT(HOUR FROM start_at AT TIME ZONE 'Asia/Ho_Chi_Minh') >= 7`
   - `(end_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = (start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND EXTRACT(HOUR FROM end_at AT TIME ZONE 'Asia/Ho_Chi_Minh') <= 21` (note: `21:00` is hour `21` on the same date, or `start_at` hour `<= 20` and `end_at <= date + 21:00`).
6. `EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'active')`.
7. RLS enabled on `rooms`, `profiles`, `bookings`:
   - `rooms`: `SELECT` for `authenticated` and `anon`.
   - `profiles`: `SELECT` own row (`id = auth.uid()`). **No `UPDATE`/`INSERT`/`DELETE` policy**, so users cannot change their own `role`.
   - `bookings`:
     - `SELECT` for `authenticated` and `anon` (active bookings visible on schedule; own cancelled bookings visible to owner).
     - `INSERT` for `authenticated` with `user_id = auth.uid()` and `status = 'active'`.
     - `UPDATE` (for soft-cancel only) for `authenticated` where `status = 'active'` AND (`user_id = auth.uid()` OR `EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'admin')`), with `WITH CHECK (status = 'cancelled' AND cancelled_by = auth.uid())`.
8. Column-level privileges so a cancel cannot also rewrite other columns:
   ```sql
   REVOKE UPDATE ON public.bookings FROM anon, authenticated;
   GRANT UPDATE (status, cancelled_by, cancelled_at) ON public.bookings TO authenticated;
   ```

- [ ] **Step 2: Validate SQL syntax locally**

Check migration file for any missing semicolons, balanced parentheses, and exact column names matching TypeScript types.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261202000001_roombook_schema.sql
git commit -m "feat(db): add roombook schema, exclusion constraint, and RLS policies"
```

---

### Task 3: Booking Validation Rules & Timezone Helpers (TDD)

**Files:**
- Create: `src/lib/bookingRules.ts`
- Test: `src/lib/bookingRules.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `OPERATING_START_HOUR = 7`, `OPERATING_END_HOUR = 21`, `MAX_DURATION_HOURS = 3`, `SCHEDULE_HOURS = [7, 8, ..., 20]`
  - `toHoChiMinhIso(dateStr: string, hour: number): string`
  - `getTodayHoChiMinh(now?: Date): string`
  - `getCurrentHourHoChiMinh(now?: Date): number`
  - `validateBookingInput(input: { roomId: string; date: string; startHour: number; endHour: number; title: string }, now?: Date): string | null`
  - `hasBookingOverlap(candidate: { roomId: string; startAt: string; endAt: string }, existing: Array<{ room_id: string; start_at: string; end_at: string; status: string }>): boolean`
  - `mapSupabaseBookingError(error: { code?: string; message?: string } | null): string`

- [ ] **Step 1: Write the failing tests in `src/lib/bookingRules.test.ts`**

Cover:
- `toHoChiMinhIso("2026-12-02", 7)` -> `"2026-12-02T07:00:00+07:00"` and `hour = 21` -> `"2026-12-02T21:00:00+07:00"`.
- `validateBookingInput` rejects empty title, `startHour < 7`, `endHour > 21`, `endHour <= startHour`, duration `> 3`, past date, and a start hour already passed today (`now = 2026-12-02T09:30:00+07:00` → start `9` rejected).
- `validateBookingInput` accepts valid `07:00–10:00` (3h) on a future date, start `10` when `now = 09:30`, and start `9` when `now = 09:00:00` exactly (rule: `start_at >= now`).
- `hasBookingOverlap` allows adjacent `[09:00, 10:00)` and `[10:00, 11:00)`, ignores `status: "cancelled"`, and rejects overlapping `status: "active"`.
- `mapSupabaseBookingError` maps `"23P01"` → conflict message, `"23514"` → invalid data message, `"42501"` → permission denied message, and unknown codes → a generic message.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because `src/lib/bookingRules.ts` does not exist.

- [ ] **Step 3: Implement `src/lib/bookingRules.ts`**

Implement all exported constants and functions cleanly using `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", ... })` so timezone conversion never depends on local machine timezone.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS (all tests in `bookingRules.test.ts` pass).

- [ ] **Step 5: Commit**

```bash
git add src/lib/bookingRules.ts src/lib/bookingRules.test.ts
git commit -m "feat: add booking time rules, overlap checks, and unit tests"
```

---

### Task 4: Supabase Client, Types, `useAuth`, and `useBookings` Hooks

**Files:**
- Create: `src/lib/supabase.ts`
- Create: `src/hooks/useAuth.ts`
- Create: `src/hooks/useBookings.ts`

**Interfaces:**
- Consumes: `src/lib/bookingRules.ts` (`toHoChiMinhIso`, `mapSupabaseBookingError`)
- Produces:
  - `supabase` client + `isSupabaseConfigured: boolean`
  - Types `Room`, `Profile`, `Booking`, `UserRole` (`"student" | "admin"`)
  - `useAuth()` returning `{ user, profile, loading, signIn, signUp, signOut }`
  - `useBookings(selectedDate: string, userId?: string)` returning `{ rooms, dayBookings, myBookings, loading, error, refresh, createBooking, cancelBooking }`

- [ ] **Step 1: Create `src/lib/supabase.ts`**

Export `Room`, `Profile`, `Booking`, `UserRole`, `isSupabaseConfigured`, and `supabase` initialized with `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (safely handling missing env vars during build/preview without crashing).

- [ ] **Step 2: Create `src/hooks/useAuth.ts`**

Subscribe to `supabase.auth.onAuthStateChange`, fetch `profiles` row for `session.user.id`, and expose `signIn(email, password)`, `signUp(email, password)`, `signOut()`.

- [ ] **Step 3: Create `src/hooks/useBookings.ts`**

Fetch `rooms` ordered by `id`, active `bookings` overlapping `[00:00+07:00, 24:00+07:00)` of `selectedDate`, and `myBookings` when `userId` is present. Implement `createBooking(...)` and `cancelBooking(bookingId, cancelledBy)` returning `{ ok: true } | { ok: false, error: string }`.

`cancelBooking` must detect RLS denial, which PostgREST reports as success with 0 rows:
```ts
const { data, error } = await supabase
  .from("bookings")
  .update({ status: "cancelled", cancelled_by: cancelledBy, cancelled_at: new Date().toISOString() })
  .eq("id", bookingId)
  .eq("status", "active")
  .select("id");
if (error) return { ok: false, error: mapSupabaseBookingError(error) };
if (!data || data.length === 0)
  return { ok: false, error: "Bạn không có quyền hủy lịch này hoặc lịch đã được hủy." };
return { ok: true };
```

- [ ] **Step 4: Verify TypeScript compilation**

Run: `npx tsc -b`
Expected: Exit code 0 with zero type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/supabase.ts src/hooks/useAuth.ts src/hooks/useBookings.ts
git commit -m "feat: add supabase client, auth hook, and bookings hook"
```

---

### Task 5: AuthModal, BookingModal, MyBookingsSection, and Integration in `App.tsx`

**Files:**
- Create: `src/components/AuthModal.tsx`
- Create: `src/components/BookingModal.tsx`
- Create: `src/components/MyBookingsSection.tsx`
- Modify: `src/App.tsx`
- Modify: `src/App.css`

**Interfaces:**
- Consumes: `useAuth`, `useBookings`, `bookingRules` (`SCHEDULE_HOURS`, `getTodayHoChiMinh`, `validateBookingInput`, `hasBookingOverlap`)
- Produces: Complete interactive RoomBook UI preserving existing `.rb-*` design system.

- [ ] **Step 1: Create `src/components/AuthModal.tsx`**

Modal with tabs "Đăng nhập" / "Đăng ký", Email + Password inputs, inline error display, styled with existing `.rb-btn`, `.rb-panel`, and CSS variables.

- [ ] **Step 2: Create `src/components/BookingModal.tsx`**

Modal for creating a booking: room selector (`rooms`), date input (`min={today}`), start hour (`07:00–20:00`), end hour (`08:00–21:00`), purpose (`title`), client-side validation via `validateBookingInput` + `hasBookingOverlap`, and submit calling `createBooking`.

- [ ] **Step 3: Create `src/components/MyBookingsSection.tsx`**

Renders user's `myBookings` list with room name, date, `HH:00–HH:00` time range, title, status badge (`active` / `cancelled`), and **"Hủy lịch"** button for `active` bookings.

- [ ] **Step 4: Wire everything into `src/App.tsx` and add minimal modal/form styles in `src/App.css`**

In `src/App.tsx`:
- Keep `overview` and `learning` views intact.
- Header: show Auth button ("Đăng nhập" or user email + role badge + "Đăng xuất").
- `schedule` view:
  - Replace hardcoded `08..12` columns with `SCHEDULE_HOURS` (`07:00..20:00` representing `07:00–21:00`).
  - Add `<input type="date">` defaulting to `getTodayHoChiMinh()`.
  - Update **"Đặt phòng"** button to open `BookingModal` (or `AuthModal` if not signed in).
  - Render multi-hour bookings across all covered hour cells (`hour >= startHour && hour < endHour`), showing an inline **"Hủy"** button on cells when the logged-in user is the owner or `profile?.role === "admin"`.
  - Render `MyBookingsSection` below the schedule table when logged in.

- [ ] **Step 5: Run lint, unit tests, and production build**

Run: `npm run lint && npm test && npm run build`
Expected: All pass with exit code 0.

- [ ] **Step 6: Commit**

```bash
git add src/components/AuthModal.tsx src/components/BookingModal.tsx src/components/MyBookingsSection.tsx src/App.tsx src/App.css
git commit -m "feat: integrate auth, 07-21h schedule, booking modal, and my bookings"
```

---

### Task 6: Verification & Deploy Preparation

**Files:**
- Modify: `README.md` (add brief local/Vercel env & Supabase migration instructions)

**Interfaces:**
- Consumes: All previous tasks
- Produces: Verified build/tests and clear checklist to push migration to Supabase and deploy to Vercel.

- [ ] **Step 1: Update `README.md` with Supabase & Vercel setup notes**

Document `.env` variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), applying `supabase/migrations/20261202000001_roombook_schema.sql` in Supabase SQL Editor, and deploying to Vercel.

Also document the Supabase Auth settings for the MVP:
- Disable **Confirm email** (Authentication → Providers → Email) so sign-up can sign in immediately.
- Set **Site URL** (Authentication → URL Configuration) to the Vercel production domain.
- Promote an admin account manually: `update public.profiles set role = 'admin' where email = '<admin email>';`

- [ ] **Step 2: Run full local verification suite**

Run: `npm run lint && npm test && npm run build`
Expected: Exit code 0, all Vitest tests pass, `dist/` builds cleanly.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: add supabase migration and vercel deployment instructions"
```
