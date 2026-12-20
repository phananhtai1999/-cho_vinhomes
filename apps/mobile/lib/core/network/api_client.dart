import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../config/app_config.dart';
import '../storage/secure_token_storage.dart';

class ApiClient {
  final Dio dio;
  final SecureTokenStorage _storage;
  Completer<String?>? _refreshCompleter;

  ApiClient(this._storage)
      : dio = Dio(
          BaseOptions(
            baseUrl: AppConfig.apiBaseUrl,
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(seconds: 15),
            headers: {'Content-Type': 'application/json'},
          ),
        ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final req = err.requestOptions;
          if (err.response?.statusCode == 401 && req.extra['_retry'] != true) {
            req.extra['_retry'] = true;
            final newToken = await _refreshAccessToken();
            if (newToken != null) {
              req.headers['Authorization'] = 'Bearer $newToken';
              try {
                final response = await dio.fetch(req);
                return handler.resolve(response);
              } on DioException catch (retryErr) {
                return handler.next(retryErr);
              }
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  Future<String> uploadPickedImage({
    required XFile file,
    required String purpose,
  }) async {
    final fileBytes = await file.readAsBytes();
    if (fileBytes.isEmpty || fileBytes.length > 5 * 1024 * 1024) {
      throw Exception('Ảnh phải có dung lượng từ 1 byte đến 5 MB.');
    }

    String contentType = 'image/jpeg';
    final lower = file.path.toLowerCase();
    if (lower.endsWith('.png')) {
      contentType = 'image/png';
    } else if (lower.endsWith('.webp')) {
      contentType = 'image/webp';
    }

    final presign = await dio.post<Map<String, dynamic>>(
      '/media/presign-upload',
      data: {
        'purpose': purpose,
        'contentType': contentType,
        'sizeBytes': fileBytes.length,
      },
    );
    final objectKey = presign.data!['objectKey'] as String;
    final uploadUrl = presign.data!['uploadUrl'] as String;

    final uploadDio = Dio(
      BaseOptions(
        connectTimeout: const Duration(seconds: 20),
        receiveTimeout: const Duration(seconds: 30),
        sendTimeout: const Duration(seconds: 30),
      ),
    );

    await uploadDio.put<void>(
      uploadUrl,
      data: Stream.fromIterable([fileBytes]),
      options: Options(
        headers: {
          'Content-Type': contentType,
          'Content-Length': fileBytes.length,
        },
      ),
    );

    return objectKey;
  }

  Future<String?> _refreshAccessToken() async {
    if (_refreshCompleter != null) {
      return _refreshCompleter!.future;
    }
    _refreshCompleter = Completer<String?>();
    try {
      final refreshToken = await _storage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        await _storage.clear();
        _refreshCompleter!.complete(null);
        return null;
      }

      final refreshDio = Dio(
        BaseOptions(
          baseUrl: AppConfig.apiBaseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 15),
        ),
      );
      final res = await refreshDio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );
      final data = res.data!;
      final access = data['accessToken'] as String;
      final refresh = data['refreshToken'] as String;
      await _storage.saveTokens(accessToken: access, refreshToken: refresh);
      _refreshCompleter!.complete(access);
      return access;
    } catch (_) {
      await _storage.clear();
      _refreshCompleter!.complete(null);
      return null;
    } finally {
      _refreshCompleter = null;
    }
  }
}

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(ref.watch(tokenStorageProvider));
});
