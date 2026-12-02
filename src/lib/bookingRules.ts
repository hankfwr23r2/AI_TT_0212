import type { Booking } from "./supabase";

// Việt Nam không có giờ mùa hè: offset luôn +07:00, nên quy đổi bằng offset cố định
// và các getter UTC — không bao giờ phụ thuộc múi giờ của máy người dùng.
const HCM_OFFSET = "+07:00";
const HCM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const OPERATING_START_HOUR = 7;
export const OPERATING_END_HOUR = 21;
export const MAX_DURATION_HOURS = 3;
export const MAX_TITLE_LENGTH = 120;
/** Các cột giờ trên bảng lịch: 07:00 … 20:00 (ô cuối là 20:00–21:00). */
export const SCHEDULE_HOURS: number[] = Array.from(
  { length: OPERATING_END_HOUR - OPERATING_START_HOUR },
  (_, i) => OPERATING_START_HOUR + i,
);

const pad2 = (n: number) => String(n).padStart(2, "0");

export function toHoChiMinhIso(date: string, hour: number): string {
  return `${date}T${pad2(hour)}:00:00${HCM_OFFSET}`;
}

export function toHoChiMinhParts(iso: string): { date: string; hour: number } {
  const shifted = new Date(new Date(iso).getTime() + HCM_OFFSET_MS);
  const date = `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
  return { date, hour: shifted.getUTCHours() };
}

export function dayRangeHoChiMinh(date: string): { from: string; to: string } {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const nextDate = `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
  return { from: toHoChiMinhIso(date, 0), to: toHoChiMinhIso(nextDate, 0) };
}

export function getTodayHoChiMinh(now: Date = new Date()): string {
  return toHoChiMinhParts(now.toISOString()).date;
}

export type BookingInput = {
  roomId: string;
  date: string;
  startHour: number;
  endHour: number;
  title: string;
};

/** Trả thông báo lỗi tiếng Việt, hoặc null nếu hợp lệ. */
export function validateBookingInput(input: BookingInput, now: Date = new Date()): string | null {
  const { roomId, date, startHour, endHour } = input;
  const title = input.title.trim();

  if (!roomId) return "Vui lòng chọn phòng.";
  if (!title) return "Vui lòng nhập mục đích sử dụng phòng.";
  if (title.length > MAX_TITLE_LENGTH) return `Mục đích tối đa ${MAX_TITLE_LENGTH} ký tự.`;
  if (!DATE_RE.test(date) || Number.isNaN(new Date(toHoChiMinhIso(date, 0)).getTime())) {
    return "Ngày không hợp lệ.";
  }
  if (
    !Number.isInteger(startHour) ||
    !Number.isInteger(endHour) ||
    startHour < OPERATING_START_HOUR ||
    endHour > OPERATING_END_HOUR
  ) {
    return "Giờ đặt phải nằm trong khoảng 07:00–21:00.";
  }
  if (endHour <= startHour) return "Giờ kết thúc phải sau giờ bắt đầu.";
  if (endHour - startHour > MAX_DURATION_HOURS) return `Mỗi lượt đặt tối đa ${MAX_DURATION_HOURS} giờ.`;
  if (new Date(toHoChiMinhIso(date, startHour)).getTime() < now.getTime()) {
    return "Không thể đặt khung giờ đã qua.";
  }
  return null;
}

/** Khoảng nửa mở [start, end): hai lịch liền kề không bị coi là trùng. */
export function hasBookingOverlap(
  candidate: { roomId: string; startAt: string; endAt: string },
  existing: Pick<Booking, "room_id" | "start_at" | "end_at" | "status">[],
): boolean {
  const start = new Date(candidate.startAt).getTime();
  const end = new Date(candidate.endAt).getTime();
  return existing.some(
    (b) =>
      b.status === "active" &&
      b.room_id === candidate.roomId &&
      new Date(b.start_at).getTime() < end &&
      start < new Date(b.end_at).getTime(),
  );
}

export function mapSupabaseBookingError(error: { code?: string; message?: string } | null): string {
  switch (error?.code) {
    case "23P01":
      return "Khung giờ này đã có người đặt (trùng lịch). Vui lòng chọn giờ khác.";
    case "23514":
      return "Dữ liệu đặt phòng không hợp lệ: giờ tròn, trong 07:00–21:00, tối đa 3 giờ và có mục đích.";
    case "42501":
      return "Bạn không có quyền thực hiện thao tác này.";
    default:
      return "Không thể xử lý yêu cầu. Vui lòng thử lại.";
  }
}
