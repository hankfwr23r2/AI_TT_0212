# RoomBook MVP — Design Specification

**Ngày:** 02/12/2026  
**Trạng thái:** Đã chốt qua brainstorming (chưa triển khai code)  
**Kiến trúc:** Frontend React/Vite trên **Vercel** + Backend-as-a-Service **Supabase** (Auth, Postgres, RLS, PostgREST trực tiếp — không dùng Backend riêng)

---

## 1. Mục tiêu & Nguyên tắc
- **Ý định:** Giúp sinh viên tìm phòng học nhóm, xem lịch trống theo ngày/phòng, đặt phòng theo giờ, tự quản lý/hủy lịch của mình và chống đặt trùng tuyệt đối ở tầng database.
- **Ràng buộc giao diện:** Giữ nguyên thiết kế UI hiện có trong `src/App.tsx` (palette, layout, 3 view `overview` / `schedule` / `learning`, hiệu ứng GSAP). Chỉ bổ sung các thành phần tương tác tối thiểu cần thiết cho Auth, chọn ngày, form đặt phòng và danh sách "Lịch của tôi".
- **Ngoài phạm vi MVP:** Lịch lặp định kỳ, thanh toán, gửi email/SMS nhắc lịch, duyệt nhiều cấp, màn hình CRUD phòng cho admin.

---

## 2. Phạm vi 7 Module MVP

### Module 1: Auth & Phân quyền (`student` / `admin`)
- Sử dụng **Supabase Auth** (Email + Mật khẩu).
- Bảng `profiles` (`id uuid PK references auth.users`, `email text`, `role text default 'student' check (role in ('student', 'admin'))`, `created_at timestamptz`).
- Trigger tự tạo bản ghi `profiles` với `role = 'student'` khi user mới đăng ký. Hàm trigger khai báo `SECURITY DEFINER SET search_path = public` (nếu không, việc ghi vào `profiles` bị RLS chặn và đăng ký thất bại). Tài khoản `admin` được gán trực tiếp trên DB phục vụ vận hành và nghiệm thu.
- `profiles` **không có policy UPDATE** cho client → user không thể tự nâng quyền lên `admin`.
- MVP **tắt "Confirm email"** trong Supabase Auth (Authentication → Providers → Email) để đăng ký xong đăng nhập được ngay khi demo/nghiệm thu.

### Module 2: Xem lịch (`07:00–21:00`, `Asia/Ho_Chi_Minh`)
- Thay dữ liệu tĩnh ở `src/data.ts` bằng dữ liệu thật từ Supabase (`rooms` và `bookings` có `status = 'active'`).
- Giữ layout bảng lịch theo giờ trên view `schedule` của `src/App.tsx`, mở rộng trục giờ từ `08:00–12:00` thành **`07:00–21:00`** (mỗi cột 1 tiếng tròn).
- Thêm bộ chọn **Ngày** (mặc định hôm nay theo múi giờ `Asia/Ho_Chi_Minh`) kết hợp bộ lọc theo phòng (`Tất cả phòng`, `Phòng A`, `Phòng B`, `Phòng C`).

### Module 3: Đặt phòng
- Người dùng đã đăng nhập bấm **"Đặt phòng"** trên view `schedule` để mở form/modal đặt phòng gồm:
  - Chọn phòng (`room_id`)
  - Chọn ngày (từ hôm nay trở đi)
  - Chọn giờ bắt đầu & giờ kết thúc (tròn giờ trong khoảng `07:00–21:00`, `start_at < end_at`, tối thiểu 1 giờ, tối đa **3 giờ/lượt** — mặc định đề xuất)
  - Nhập mục đích (`title`, bắt buộc, không rỗng)
- **Quy tắc giờ hiện tại:** giờ bắt đầu phải **không sớm hơn thời điểm hiện tại** (`start_at >= now()` theo `Asia/Ho_Chi_Minh`). Ví dụ lúc `09:30` hôm nay: khung `09:00` bị từ chối, khung `10:00` được phép. Quy tắc này kiểm tra ở client (MVP chưa chặn ở server).
- Lưu qua `supabase.from('bookings').insert(...)`; tải lại trang dữ liệu vẫn còn.

### Module 4: Chống trùng lịch (Data Integrity & Concurrency)
- Quy tắc khoảng nửa mở **`[start_at, end_at)`**:
  - Hai lịch liền kề (ví dụ `09:00–10:00` và `10:00–11:00`) **được phép**.
  - Hai lịch giao nhau dù chỉ 1 khung giờ **bị từ chối**.
- Ràng buộc ở tầng Postgres (chống race condition khi 2 người bấm đặt cùng lúc):
  - Bật extension `btree_gist`.
  - Exclusion constraint trên bảng `bookings`:
    ```sql
    EXCLUDE USING gist (
      room_id WITH =,
      tstzrange(start_at, end_at, '[)') WITH &&
    )
    WHERE (status = 'active')
    ```
  - `CHECK` constraint cho giờ hoạt động (`07:00–21:00` theo `Asia/Ho_Chi_Minh`), tròn giờ, `end_at > start_at`, và thời lượng `<= 3 hours`.
- Khi vi phạm trùng lịch, Postgres trả mã `23P01` (409 Conflict); UI hiển thị thông báo rõ ràng và **không làm thay đổi dữ liệu hiện có**.
- Khi vi phạm `CHECK` (giờ lẻ, ngoài `07:00–21:00`, `end_at <= start_at`, quá 3 giờ, `title` rỗng — thường do gọi API trực tiếp), Postgres trả mã `23514` (400); UI hiển thị thông báo "dữ liệu không hợp lệ".

### Module 5: Lịch của tôi
- Hiển thị danh sách lịch do user đang đăng nhập tạo (`user_id = auth.uid()`), gồm cả lịch `active` và `cancelled`, sắp xếp theo thời gian.

### Module 6: Hủy lịch & Quyền sở hữu
- **Hủy mềm:** Cập nhật `status = 'cancelled'`, `cancelled_by = auth.uid()`, `cancelled_at = now()`. Lịch đã hủy **không chiếm phòng**, khung giờ mở lại cho người khác đặt.
- **Quyền hủy (Supabase RLS):**
  - `student`: chỉ được cập nhật hủy lịch của chính mình (`user_id = auth.uid()` và `status = 'active'`).
  - `admin`: được phép hủy bất kỳ lịch `active` nào (nút hủy hiển thị thêm trên bảng lịch tổng khi đăng nhập bằng tài khoản `admin`).
  - Người dùng khác cố gọi API hủy lịch không thuộc sở hữu bị RLS từ chối; dữ liệu không đổi.
- **Giới hạn cột được sửa:** `authenticated` chỉ được `UPDATE` 3 cột `status`, `cancelled_by`, `cancelled_at` (column-level `GRANT`), để lệnh hủy không thể kèm theo sửa `user_id`, `room_id`, `start_at`, `end_at`, `title`.
- **Phát hiện hủy bị từ chối:** khi RLS chặn `UPDATE`, PostgREST **không trả lỗi** mà trả về 0 dòng bị sửa. Client phải gọi `.update(...).eq('id', id).select()` và coi kết quả rỗng là "không có quyền hoặc lịch đã hủy".

### Module 7: Nghiệm thu & Deploy
- **Deploy:** Frontend Vite deploy lên **Vercel** với biến môi trường `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`, kết nối **Supabase Cloud**. File `.env` được thêm vào `.gitignore`; chỉ commit `.env.example`.
- **Nghiệm thu:**
  1. Unit/integration test bằng **Vitest** cho logic validate ngày/giờ, thời lượng và kiểm tra chồng lấn `[start, end)`.
  2. Kiểm chứng thực tế trên bản deploy Vercel + Supabase theo `docs/05-verification-checklist.md`: đăng nhập, đặt phòng, reload còn dữ liệu, đặt trùng bị chặn (`23P01`/409), hủy lịch của mình thành công & đặt lại được khung giờ đó, `student` khác hủy chéo bị từ chối, `admin` hủy được lịch của `student`.

---

## 3. Hướng tiếp cận đã chọn (Approaches)
1. **Cách 1 — PostgREST trực tiếp + RLS + Exclusion Constraint *(Đã chọn)*:** Frontend gọi trực tiếp `@supabase/supabase-js`, toàn bộ bảo mật và chống trùng nằm ở Postgres (`RLS`, `CHECK`, `EXCLUDE USING gist`). Ít code thừa, dễ kiểm thử và bám sát kiến trúc không dùng BE riêng.
2. **Cách 2 — Postgres RPC (`create_booking`, `cancel_booking`):** Gói toàn bộ logic vào SQL functions. Linh hoạt tùy biến message lỗi nhưng tăng SQL boilerplate không cần thiết cho MVP.

---

## 4. Bước tiếp theo
Khi bạn sẵn sàng chuyển sang lập kế hoạch chi tiết, hãy báo để tôi chạy bước lập kế hoạch triển khai (`writing-plans`) cho các module trên.
