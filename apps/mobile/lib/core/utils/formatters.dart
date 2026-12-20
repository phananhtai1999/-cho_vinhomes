import 'package:intl/intl.dart';

class Formatters {
  static final NumberFormat _vndFormat = NumberFormat('#,###', 'vi_VN');

  static String vnd(int amount) => '${_vndFormat.format(amount).replaceAll(',', '.')} ₫';

  /// Converts UTC ISO-8601 timestamp into Asia/Ho_Chi_Minh (UTC+7) display string.
  static String vnDateTime(String? utcIso) {
    if (utcIso == null || utcIso.isEmpty) return '—';
    final parsed = DateTime.tryParse(utcIso);
    if (parsed == null) return '—';
    final vn = parsed.toUtc().add(const Duration(hours: 7));
    return DateFormat('HH:mm · dd/MM/yyyy').format(vn);
  }

  static String vnDate(String? utcIso) {
    if (utcIso == null || utcIso.isEmpty) return '—';
    final parsed = DateTime.tryParse(utcIso);
    if (parsed == null) return '—';
    final vn = parsed.toUtc().add(const Duration(hours: 7));
    return DateFormat('dd/MM/yyyy').format(vn);
  }
}
