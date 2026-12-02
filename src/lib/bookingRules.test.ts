import { describe, expect, it } from "vitest";
import {
  MAX_DURATION_HOURS,
  OPERATING_END_HOUR,
  OPERATING_START_HOUR,
  SCHEDULE_HOURS,
  dayRangeHoChiMinh,
  getTodayHoChiMinh,
  hasBookingOverlap,
  mapSupabaseBookingError,
  toHoChiMinhIso,
  toHoChiMinhParts,
  validateBookingInput,
  type BookingInput,
} from "./bookingRules";

describe("constants", () => {
  it("match the spec", () => {
    expect(OPERATING_START_HOUR).toBe(7);
    expect(OPERATING_END_HOUR).toBe(21);
    expect(MAX_DURATION_HOURS).toBe(3);
    expect(SCHEDULE_HOURS).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it("tests run outside Asia/Ho_Chi_Minh", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("America/Los_Angeles");
  });
});

describe("toHoChiMinhIso", () => {
  it("formats a date + hour with the +07:00 offset", () => {
    expect(toHoChiMinhIso("2026-12-02", 7)).toBe("2026-12-02T07:00:00+07:00");
    expect(toHoChiMinhIso("2026-12-02", 21)).toBe("2026-12-02T21:00:00+07:00");
  });

  it("maps 07:00 HCM to 00:00Z regardless of machine timezone", () => {
    expect(new Date(toHoChiMinhIso("2026-12-02", 7)).toISOString()).toBe("2026-12-02T00:00:00.000Z");
  });
});

describe("toHoChiMinhParts", () => {
  it("converts UTC instants back to HCM date and hour", () => {
    expect(toHoChiMinhParts("2026-12-02T00:00:00Z")).toEqual({ date: "2026-12-02", hour: 7 });
    expect(toHoChiMinhParts("2026-12-01T17:00:00Z")).toEqual({ date: "2026-12-02", hour: 0 });
    expect(toHoChiMinhParts("2026-12-02T14:00:00+00:00")).toEqual({ date: "2026-12-02", hour: 21 });
  });
});

describe("dayRangeHoChiMinh", () => {
  it("covers [D 00:00+07, D+1 00:00+07) across a year boundary", () => {
    expect(dayRangeHoChiMinh("2026-12-31")).toEqual({
      from: "2026-12-31T00:00:00+07:00",
      to: "2027-01-01T00:00:00+07:00",
    });
  });
});

describe("getTodayHoChiMinh", () => {
  it("uses the HCM calendar day, not the machine's", () => {
    expect(getTodayHoChiMinh(new Date("2026-12-01T18:30:00Z"))).toBe("2026-12-02");
    expect(getTodayHoChiMinh(new Date("2026-12-01T16:59:59Z"))).toBe("2026-12-01");
  });
});

describe("validateBookingInput", () => {
  const now = new Date("2026-12-02T09:30:00+07:00");
  const base: BookingInput = { roomId: "a", date: "2026-12-03", startHour: 7, endHour: 10, title: "Học nhóm" };
  const check = (patch: Partial<BookingInput>, at = now) => validateBookingInput({ ...base, ...patch }, at);

  it("accepts a valid 3-hour booking on a future date", () => {
    expect(check({})).toBeNull();
  });

  it("rejects a missing room or blank / too long title", () => {
    expect(check({ roomId: "" })).toMatch(/phòng/);
    expect(check({ title: "   " })).toMatch(/mục đích/);
    expect(check({ title: "x".repeat(121) })).toMatch(/120/);
  });

  it("rejects hours outside 07:00–21:00", () => {
    expect(check({ startHour: 6, endHour: 8 })).toMatch(/07:00–21:00/);
    expect(check({ startHour: 20, endHour: 22 })).toMatch(/07:00–21:00/);
  });

  it("rejects end <= start and more than 3 hours", () => {
    expect(check({ startHour: 9, endHour: 9 })).toMatch(/kết thúc/);
    expect(check({ startHour: 10, endHour: 9 })).toMatch(/kết thúc/);
    expect(check({ startHour: 9, endHour: 13 })).toMatch(/3 giờ/);
  });

  it("rejects a past date and an hour already started today", () => {
    expect(check({ date: "2026-12-01" })).toMatch(/đã qua/);
    expect(check({ date: "2026-12-02", startHour: 9, endHour: 10 })).toMatch(/đã qua/);
  });

  it("accepts the next hour today, and the current hour at exactly HH:00:00", () => {
    expect(check({ date: "2026-12-02", startHour: 10, endHour: 11 })).toBeNull();
    expect(
      check({ date: "2026-12-02", startHour: 9, endHour: 10 }, new Date("2026-12-02T09:00:00+07:00")),
    ).toBeNull();
  });

  it("rejects malformed dates", () => {
    expect(check({ date: "02/12/2026" })).toMatch(/Ngày/);
  });
});

describe("hasBookingOverlap", () => {
  const at = (h: number) => toHoChiMinhIso("2026-12-03", h);
  const active = (room: string, s: number, e: number, status: "active" | "cancelled" = "active") => ({
    room_id: room,
    start_at: at(s),
    end_at: at(e),
    status,
  });

  it("allows adjacent bookings [09,10) and [10,11)", () => {
    expect(hasBookingOverlap({ roomId: "a", startAt: at(9), endAt: at(10) }, [active("a", 10, 11)])).toBe(false);
  });

  it("detects partial overlap with a multi-hour booking", () => {
    expect(hasBookingOverlap({ roomId: "a", startAt: at(10), endAt: at(11) }, [active("a", 9, 11)])).toBe(true);
  });

  it("ignores cancelled bookings and other rooms", () => {
    expect(
      hasBookingOverlap({ roomId: "a", startAt: at(9), endAt: at(10) }, [active("a", 9, 10, "cancelled")]),
    ).toBe(false);
    expect(hasBookingOverlap({ roomId: "a", startAt: at(9), endAt: at(10) }, [active("b", 9, 10)])).toBe(false);
  });

  it("compares instants, not strings (UTC vs +07:00)", () => {
    expect(
      hasBookingOverlap({ roomId: "a", startAt: at(9), endAt: at(10) }, [
        { room_id: "a", start_at: "2026-12-03T02:00:00+00:00", end_at: "2026-12-03T03:00:00+00:00", status: "active" },
      ]),
    ).toBe(true);
  });
});

describe("mapSupabaseBookingError", () => {
  it("maps Postgres codes to Vietnamese messages", () => {
    expect(mapSupabaseBookingError({ code: "23P01" })).toMatch(/trùng/);
    expect(mapSupabaseBookingError({ code: "23514" })).toMatch(/không hợp lệ/);
    expect(mapSupabaseBookingError({ code: "42501" })).toMatch(/quyền/);
  });

  it("falls back to a generic message", () => {
    expect(mapSupabaseBookingError({ code: "XX000" })).not.toBe("");
    expect(mapSupabaseBookingError(null)).not.toBe("");
  });
});
