import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/secure_token_storage.dart';

class ChatRepository {
  final ApiClient _client;
  final SecureTokenStorage _storage;

  ChatRepository(this._client, this._storage);

  Future<Map<String, dynamic>> openConversation(String stallId) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/chat/conversations',
      data: {'stallId': stallId},
    );
    return res.data!;
  }

  Future<List<Map<String, dynamic>>> listConversations() async {
    final res = await _client.dio.get<List<dynamic>>('/chat/conversations');
    return (res.data ?? []).cast<Map<String, dynamic>>();
  }

  Future<({List<Map<String, dynamic>> messages, int totalPages})> listMessages(
    String conversationId, {
    int page = 1,
    int limit = 50,
  }) async {
    final res = await _client.dio.get<Map<String, dynamic>>(
      '/chat/conversations/$conversationId/messages',
      queryParameters: {'page': page, 'limit': limit},
    );
    final data = ((res.data?['data'] as List<dynamic>?) ?? []).cast<Map<String, dynamic>>();
    final meta = res.data?['meta'] as Map<String, dynamic>?;
    final totalPages = meta?['totalPages'] as int? ?? 1;
    return (messages: data, totalPages: totalPages);
  }

  Future<Map<String, dynamic>> sendText(String conversationId, String content) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/chat/conversations/$conversationId/messages',
      data: {'type': 'TEXT', 'content': content},
    );
    return res.data!;
  }

  Future<Map<String, dynamic>> sendImage(String conversationId, String imageKey) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/chat/conversations/$conversationId/messages',
      data: {'type': 'IMAGE', 'imageKey': imageKey},
    );
    return res.data!;
  }

  Future<Map<String, dynamic>> sendProductCard({
    required String conversationId,
    required String productId,
    required int quantity,
    String? content,
  }) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/chat/conversations/$conversationId/messages',
      data: {
        'type': 'PRODUCT_CARD',
        'productId': productId,
        'quantity': quantity,
        if (content != null && content.isNotEmpty) 'content': content,
      },
    );
    return res.data!;
  }

  Future<Map<String, dynamic>> createOrderInChat({
    required String conversationId,
    required List<Map<String, dynamic>> items,
    String? deliveryAddress,
    String? note,
  }) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/orders',
      data: {
        'conversationId': conversationId,
        'items': items,
        if (deliveryAddress != null && deliveryAddress.isNotEmpty) 'deliveryAddress': deliveryAddress,
        if (note != null && note.isNotEmpty) 'note': note,
      },
    );
    return res.data!;
  }

  Future<io.Socket?> connectSocket() async {
    final token = await _storage.getAccessToken();
    if (token == null || token.isEmpty) return null;
    final socket = io.io(
      '${AppConfig.socketBaseUrl}/chat',
      io.OptionBuilder()
          .setTransports(['websocket'])
          .disableAutoConnect()
          .setAuth({'token': token})
          .build(),
    );
    socket.connect();
    return socket;
  }
}

final chatRepositoryProvider = Provider<ChatRepository>((ref) {
  return ChatRepository(ref.watch(apiClientProvider), ref.watch(tokenStorageProvider));
});
