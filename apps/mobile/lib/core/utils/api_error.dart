import 'package:dio/dio.dart';

String? extractApiErrorCode(Object error) {
  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map<String, dynamic>) {
      final code = data['errorCode'];
      if (code is String && code.isNotEmpty) return code;
    }
  }
  return null;
}

String extractApiError(Object error, {String fallback = 'Đã có lỗi xảy ra. Vui lòng thử lại.'}) {
  if (error is DioException) {
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.connectionError) {
      return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng hoặc Backend API.';
    }
    final data = error.response?.data;
    if (data is Map<String, dynamic>) {
      final msg = data['message'];
      if (msg is String && msg.isNotEmpty) return msg;
      if (msg is List && msg.isNotEmpty) {
        return msg.map((e) => e.toString()).join('\n');
      }
    }
  }
  final text = error.toString();
  if (text.startsWith('Exception: ')) return text.substring(11);
  return fallback;
}
