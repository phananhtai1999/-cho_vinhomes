import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../../../app/app_theme.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/presentation/login_screen.dart';
import '../data/chat_repository.dart';

class ChatListTab extends ConsumerStatefulWidget {
  const ChatListTab({super.key});

  @override
  ConsumerState<ChatListTab> createState() => _ChatListTabState();
}

class _ChatListTabState extends ConsumerState<ChatListTab> {
  Future<List<Map<String, dynamic>>>? _convFuture;
  String? _loadedForUserId;

  void _reload() {
    setState(() {
      _convFuture = ref.read(chatRepositoryProvider).listConversations();
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authStateProvider).value;
    if (user == null) {
      _loadedForUserId = null;
      _convFuture = null;
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircleAvatar(
                radius: 36,
                backgroundColor: AppColors.secondarySoft,
                child: Icon(Icons.chat_bubble_outline, size: 38, color: AppColors.primaryRed),
              ),
              const SizedBox(height: 14),
              const Text('Đăng nhập để nhắn tin đặt hàng',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              const Text('Trao đổi trực tiếp với chủ sạp, gửi thẻ sản phẩm và theo dõi đơn hàng.',
                  textAlign: TextAlign.center, style: TextStyle(color: AppColors.textSecondary)),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen())),
                child: const Text('Đăng nhập ngay'),
              ),
            ],
          ),
        ),
      );
    }

    if (_loadedForUserId != user.id || _convFuture == null) {
      _loadedForUserId = user.id;
      _convFuture = ref.read(chatRepositoryProvider).listConversations();
    }

    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _convFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.wifi_off, size: 42, color: AppColors.primaryRed),
                  const SizedBox(height: 10),
                  Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  OutlinedButton(onPressed: _reload, child: const Text('Thử lại')),
                ],
              ),
            ),
          );
        }
        final items = snapshot.data ?? [];
        if (items.isEmpty) {
          return RefreshIndicator(
            onRefresh: () async => _reload(),
            child: ListView(
              children: const [
                SizedBox(height: 120),
                Icon(Icons.forum_outlined, size: 54, color: AppColors.textSecondary),
                SizedBox(height: 12),
                Text(
                  'Chưa có cuộc trò chuyện nào.\nHãy mở một sạp hàng và bấm "Nhắn tin đặt hàng".',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.textSecondary),
                ),
              ],
            ),
          );
        }

        return RefreshIndicator(
          onRefresh: () async => _reload(),
          child: ListView.builder(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            itemBuilder: (_, idx) {
              final c = items[idx];
              final isSeller = c['isSellerView'] as bool? ?? false;
              final stall = c['stall'] as Map<String, dynamic>? ?? {};
              final buyer = c['buyer'] as Map<String, dynamic>? ?? {};
              final title = isSeller ? (buyer['fullName'] as String? ?? 'Khách hàng') : (stall['name'] as String? ?? 'Sạp hàng');
              final stallAvatarUrl = !isSeller ? stall['avatarUrl'] as String? : null;

              return Card(
                margin: const EdgeInsets.only(bottom: 8),
                child: ListTile(
                  leading: ClipRRect(
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      width: 42,
                      height: 42,
                      color: AppColors.secondarySoft,
                      child: stallAvatarUrl != null && stallAvatarUrl.isNotEmpty
                          ? Image.network(
                              stallAvatarUrl,
                              fit: BoxFit.cover,
                              errorBuilder: (_, __, ___) => Icon(
                                isSeller ? Icons.person : Icons.storefront,
                                color: AppColors.primaryRed,
                              ),
                            )
                          : Icon(isSeller ? Icons.person : Icons.storefront, color: AppColors.primaryRed),
                    ),
                  ),
                  title: Row(
                    children: [
                      Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.bold))),
                      if (isSeller)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.secondarySoft,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Text('Khách mua',
                              style: TextStyle(fontSize: 11, color: AppColors.primaryRed, fontWeight: FontWeight.bold)),
                        ),
                    ],
                  ),
                  subtitle: Text(
                    '${c['lastPreview'] ?? 'Bắt đầu trò chuyện...'}\n${Formatters.vnDateTime(c['lastMessageAt'] as String?)}',
                  ),
                  isThreeLine: true,
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () async {
                    await Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => ChatDetailScreen(conversation: c)),
                    );
                    if (mounted) _reload();
                  },
                ),
              );
            },
          ),
        );
      },
    );
  }
}

class ChatDetailScreen extends ConsumerStatefulWidget {
  final Map<String, dynamic> conversation;
  const ChatDetailScreen({super.key, required this.conversation});

  @override
  ConsumerState<ChatDetailScreen> createState() => _ChatDetailScreenState();
}

class _ChatDetailScreenState extends ConsumerState<ChatDetailScreen> {
  final _msgCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  List<Map<String, dynamic>> _messages = [];
  bool _loading = true;
  bool _loadingMore = false;
  bool _sending = false;
  int _page = 1;
  int _totalPages = 1;
  io.Socket? _socket;

  String get _convId => widget.conversation['id'] as String;

  @override
  void initState() {
    super.initState();
    _initChat();
  }

  Future<void> _initChat() async {
    await _loadMessages();
    final socket = await ref.read(chatRepositoryProvider).connectSocket();
    if (socket != null) {
      socket.emit('conversation:join', {'conversationId': _convId});
      socket.on('message:new', (payload) {
        if (!mounted || payload is! Map) return;
        if (payload['conversationId'] == _convId && payload['message'] is Map) {
          final incoming = Map<String, dynamic>.from(payload['message'] as Map);
          final exists = _messages.any((m) => m['id'] == incoming['id']);
          if (!exists) {
            setState(() => _messages = [..._messages, incoming]);
            _scrollToBottom();
          }
        }
      });
      _socket = socket;
    }
  }

  Future<void> _loadMessages() async {
    try {
      final res = await ref.read(chatRepositoryProvider).listMessages(_convId, page: 1);
      if (mounted) {
        setState(() {
          _messages = res.messages;
          _page = 1;
          _totalPages = res.totalPages;
          _loading = false;
        });
        _scrollToBottom();
      }
    } catch (e) {
      if (mounted) {
        setState(() => _loading = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    }
  }

  Future<void> _loadOlderMessages() async {
    if (_loadingMore || _page >= _totalPages) return;
    setState(() => _loadingMore = true);
    try {
      final nextPage = _page + 1;
      final res = await ref.read(chatRepositoryProvider).listMessages(_convId, page: nextPage);
      if (mounted) {
        final existingIds = _messages.map((m) => m['id']).toSet();
        final older = res.messages.where((m) => !existingIds.contains(m['id'])).toList();
        setState(() {
          _messages = [...older, ..._messages];
          _page = nextPage;
          _totalPages = res.totalPages;
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(extractApiError(e))));
      }
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.jumpTo(_scrollCtrl.position.maxScrollExtent);
      }
    });
  }

  @override
  void dispose() {
    _socket?.disconnect();
    _socket?.dispose();
    _msgCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _sendText() async {
    final text = _msgCtrl.text.trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    _msgCtrl.clear();
    try {
      final created = await ref.read(chatRepositoryProvider).sendText(_convId, text);
      if (mounted && !_messages.any((m) => m['id'] == created['id'])) {
        setState(() => _messages = [..._messages, created]);
        _scrollToBottom();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(extractApiError(e))));
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _pickAndSendImage() async {
    if (_sending) return;
    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (picked == null) return;

    setState(() => _sending = true);
    try {
      final key = await ref.read(apiClientProvider).uploadPickedImage(
            file: picked,
            purpose: 'CHAT_IMAGE',
          );
      final created = await ref.read(chatRepositoryProvider).sendImage(_convId, key);
      if (mounted && !_messages.any((m) => m['id'] == created['id'])) {
        setState(() => _messages = [..._messages, created]);
        _scrollToBottom();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _openCreateOrderSheet() async {
    final stall = widget.conversation['stall'] as Map<String, dynamic>? ?? {};
    final buyer = widget.conversation['buyer'] as Map<String, dynamic>? ?? {};

    List<Map<String, dynamic>> products;
    try {
      final res = await ref
          .read(apiClientProvider)
          .dio
          .get<Map<String, dynamic>>('/marketplace/stalls/${stall['id']}/products?limit=100&availability=AVAILABLE');
      products = ((res.data?['data'] as List<dynamic>?) ?? []).cast<Map<String, dynamic>>();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
      return;
    }

    if (!mounted) return;
    if (products.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sạp chưa có sản phẩm đang còn hàng để tạo đơn.')),
      );
      return;
    }

    final qtyMap = <String, int>{};
    final defaultAddr = '${buyer['building'] ?? ''} ${buyer['apartmentCode'] ?? ''}'.trim();
    final addrCtrl = TextEditingController(text: defaultAddr);
    final noteCtrl = TextEditingController();
    bool submitting = false;

    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setSheet) {
          int total = 0;
          for (final p in products) {
            final q = qtyMap[p['id']] ?? 0;
            total += (p['priceVnd'] as int) * q;
          }
          return Padding(
            padding: EdgeInsets.fromLTRB(16, 4, 16, MediaQuery.of(ctx).viewInsets.bottom + 16),
            child: SizedBox(
              height: MediaQuery.of(ctx).size.height * 0.72,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Chốt đơn hàng trong chat', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  Expanded(
                    child: ListView.builder(
                      itemCount: products.length,
                      itemBuilder: (_, i) {
                        final p = products[i];
                        final id = p['id'] as String;
                        final q = qtyMap[id] ?? 0;
                        final stock = p['stockQuantity'] as int?;
                        return ListTile(
                          title: Text(p['name'] as String),
                          subtitle: Text(
                            '${Formatters.vnd(p['priceVnd'] as int)}${stock != null ? ' · Còn $stock' : ''}',
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                onPressed: q > 0 && !submitting ? () => setSheet(() => qtyMap[id] = q - 1) : null,
                                icon: const Icon(Icons.remove_circle_outline),
                              ),
                              Text('$q', style: const TextStyle(fontWeight: FontWeight.bold)),
                              IconButton(
                                onPressed: (stock != null && q >= stock) || submitting
                                    ? null
                                    : () => setSheet(() => qtyMap[id] = q + 1),
                                icon: const Icon(Icons.add_circle_outline, color: AppColors.primaryRed),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                  TextField(
                    controller: addrCtrl,
                    maxLength: 200,
                    decoration: const InputDecoration(labelText: 'Căn hộ / Địa chỉ giao', counterText: ''),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: noteCtrl,
                    maxLength: 255,
                    decoration: const InputDecoration(labelText: 'Ghi chú đơn hàng', counterText: ''),
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: total <= 0 || submitting
                          ? null
                          : () async {
                              setSheet(() => submitting = true);
                              try {
                                final items = qtyMap.entries
                                    .where((e) => e.value > 0)
                                    .map((e) => {'productId': e.key, 'quantity': e.value})
                                    .toList();
                                await ref.read(chatRepositoryProvider).createOrderInChat(
                                      conversationId: _convId,
                                      items: items,
                                      deliveryAddress: addrCtrl.text.trim(),
                                      note: noteCtrl.text.trim(),
                                    );
                                if (ctx.mounted) Navigator.pop(ctx, true);
                              } catch (e) {
                                if (ctx.mounted) {
                                  setSheet(() => submitting = false);
                                  ScaffoldMessenger.of(ctx).showSnackBar(
                                    SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
                                  );
                                }
                              }
                            },
                      child: Text(submitting ? 'Đang tạo đơn...' : 'Tạo đơn hàng · ${Formatters.vnd(total)}'),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
    addrCtrl.dispose();
    noteCtrl.dispose();

    if (created == true) {
      await _loadMessages();
    }
  }

  @override
  Widget build(BuildContext context) {
    final currentUserId = ref.watch(authStateProvider).value?.id;
    final stall = widget.conversation['stall'] as Map<String, dynamic>? ?? {};
    final buyer = widget.conversation['buyer'] as Map<String, dynamic>? ?? {};
    final isSeller = stall['ownerId'] == currentUserId;
    final title = isSeller ? (buyer['fullName'] as String? ?? 'Khách hàng') : (stall['name'] as String? ?? 'Sạp hàng');

    return Scaffold(
      appBar: AppBar(
        title: Text(title),
        actions: [
          TextButton.icon(
            onPressed: _openCreateOrderSheet,
            icon: const Icon(Icons.receipt_long, color: AppColors.secondaryGold),
            label: const Text('Tạo đơn', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
      backgroundColor: const Color(0xFFF5F5F5),
      body: Column(
        children: [
          if (_page < _totalPages)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: TextButton(
                onPressed: _loadingMore ? null : _loadOlderMessages,
                child: Text(_loadingMore ? 'Đang tải...' : 'Xem tin nhắn cũ hơn'),
              ),
            ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : ListView.builder(
                    controller: _scrollCtrl,
                    padding: const EdgeInsets.all(12),
                    itemCount: _messages.length,
                    itemBuilder: (_, i) {
                      final m = _messages[i];
                      final isMe = m['senderId'] == currentUserId;
                      final type = m['type'] as String? ?? 'TEXT';
                      final prod = m['productJson'] as Map<String, dynamic>?;
                      final imageUrl = m['imageUrl'] as String?;

                      return Align(
                        alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.76),
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: type == 'ORDER_CREATED'
                                ? AppColors.activeBg
                                : type == 'PRODUCT_CARD'
                                    ? AppColors.secondarySoft
                                    : isMe
                                        ? AppColors.primaryRed
                                        : Colors.white,
                            borderRadius: BorderRadius.circular(14),
                            border: type == 'PRODUCT_CARD'
                                ? Border.all(color: AppColors.secondaryGold, width: 1.5)
                                : null,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (type == 'IMAGE' && imageUrl != null && imageUrl.isNotEmpty) ...[
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(10),
                                  child: Image.network(
                                    imageUrl,
                                    width: 210,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, __, ___) => const Text('[Không tải được ảnh]'),
                                  ),
                                ),
                                const SizedBox(height: 6),
                              ],
                              if (type == 'PRODUCT_CARD' && prod != null) ...[
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (prod['imageUrl'] is String && (prod['imageUrl'] as String).isNotEmpty) ...[
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(8),
                                        child: Image.network(
                                          prod['imageUrl'] as String,
                                          width: 44,
                                          height: 44,
                                          fit: BoxFit.cover,
                                          errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                    ],
                                    Flexible(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text('🛍️ ${prod['name']}',
                                              style: const TextStyle(
                                                  fontWeight: FontWeight.bold, color: AppColors.primaryRed)),
                                          Text(
                                            '${Formatters.vnd(prod['priceVnd'] as int)} × ${prod['quantity']}',
                                            style: const TextStyle(fontWeight: FontWeight.w600),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                              if (type == 'ORDER_CREATED' && prod != null) ...[
                                Text('🧾 Đơn hàng ${prod['orderCode']}',
                                    style: const TextStyle(fontWeight: FontWeight.bold, color: AppColors.activeText)),
                                Text(
                                  'Tổng: ${Formatters.vnd(prod['totalAmountVnd'] as int)} · ${prod['status']}',
                                  style: const TextStyle(fontWeight: FontWeight.w600),
                                ),
                              ],
                              if ((m['content'] as String?)?.isNotEmpty == true)
                                Text(
                                  m['content'] as String,
                                  style: TextStyle(
                                    color: (isMe && type == 'TEXT') ? Colors.white : AppColors.textPrimary,
                                  ),
                                ),
                              const SizedBox(height: 4),
                              Text(
                                Formatters.vnDateTime(m['createdAt'] as String?),
                                style: TextStyle(
                                  fontSize: 10,
                                  color: (isMe && type == 'TEXT') ? Colors.white70 : AppColors.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
          SafeArea(
            top: false,
            child: Container(
              color: Colors.white,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Row(
                children: [
                  IconButton(
                    tooltip: 'Gửi ảnh',
                    onPressed: _sending ? null : _pickAndSendImage,
                    icon: const Icon(Icons.image_outlined, color: AppColors.primaryRed),
                  ),
                  Expanded(
                    child: TextField(
                      controller: _msgCtrl,
                      maxLength: 2000,
                      decoration: const InputDecoration(
                        hintText: 'Nhập tin nhắn đặt hàng...',
                        isDense: true,
                        counterText: '',
                      ),
                      onSubmitted: (_) => _sendText(),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    style: IconButton.styleFrom(backgroundColor: AppColors.primaryRed),
                    onPressed: _sending ? null : _sendText,
                    icon: const Icon(Icons.send, color: Colors.white),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
