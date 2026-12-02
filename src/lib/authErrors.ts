const GENERIC = "Không thể xác thực lúc này. Vui lòng thử lại.";

/** Đổi lỗi Supabase Auth sang thông báo tiếng Việt cho người dùng. */
export function mapAuthError(error: { code?: string; message?: string } | null): string {
  switch (error?.code) {
    case "invalid_credentials":
      return "Email hoặc mật khẩu không đúng.";
    case "user_already_exists":
      return "Email đã được đăng ký. Hãy đăng nhập.";
    case "weak_password":
      return "Mật khẩu quá yếu: cần tối thiểu 6 ký tự.";
    case "email_not_confirmed":
      return "Email chưa được xác nhận. Kiểm tra hộp thư hoặc liên hệ quản trị.";
    case "email_address_invalid":
      return "Email không hợp lệ.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.";
    default:
      return GENERIC;
  }
}
