import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../app/app_theme.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/data/auth_repository.dart';
import '../../orders_crm/presentation/vendor_orders_crm_screen.dart';

final unreadNotificationCountProvider = FutureProvider<int>((ref) async {
  final user = ref.watch(authStateProvider).value;
  if (user == null) return 0;
  try {
    final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>(
      '/notifications',
      queryParameters: {'limit': 1},
    );
    final meta = res.data?['meta'] as Map<String, dynamic>?;
    return (meta?['unreadCount'] as num?)?.toInt() ?? 0;
  } catch (_) {
    return 0;
  }
});

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  late Future<List<Map<String, dynamic>>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<Map<String, dynamic>>> _load() async {
    final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/notifications');
    final list = res.data?['data'] as List<dynamic>? ?? [];
    ref.invalidate(unreadNotificationCountProvider);
    return list.cast<Map<String, dynamic>>();
  }

  void _reload() {
    setState(() {
      _future = _load();
    });
  }

  Future<void> _markRead(String id) async {
    try {
      await ref.read(apiClientProvider).dio.patch('/notifications/$id/read');
      ref.invalidate(unreadNotificationCountProvider);
      if (mounted) _reload();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    }
  }

  Future<void> _handleTapNotification(Map<String, dynamic> n) async {
    final isRead = n['isRead'] as bool? ?? false;
    if (!isRead) {
      await _markRead(n['id'] as String);
    }
    if (!mounted) return;
    final type = n['type'] as String? ?? '';
    if (type == 'ORDER_CREATED' || type == 'ORDER_CANCELLED_BY_BUYER') {
      await Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const VendorOrdersAndCrmScreen()),
      );
    } else if (type == 'ORDER_STATUS_UPDATED') {
      await Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const BuyerOrdersScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Thông báo')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            final err = snapshot.error!;
            final isUnauthorized = err is DioException && err.response?.statusCode == 401;
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      isUnauthorized ? Icons.lock_outline : Icons.cloud_off,
                      size: 42,
                      color: AppColors.primaryRed,
                    ),
                    const SizedBox(height: 10),
                    Text(
                      isUnauthorized
                          ? 'Vui lòng đăng nhập để xem thông báo.'
                          : extractApiError(err),
                      textAlign: TextAlign.center,
                    ),
                    if (!isUnauthorized) ...[
                      const SizedBox(height: 12),
                      OutlinedButton(onPressed: _reload, child: const Text('Thử lại')),
                    ],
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
                  Center(child: Text('Chưa có thông báo nào.')),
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
                final n = items[idx];
                final isRead = n['isRead'] as bool? ?? false;
                return Card(
                  color: isRead ? Colors.white : AppColors.secondarySoft.withValues(alpha: 0.45),
                  child: ListTile(
                    leading: Icon(
                      isRead ? Icons.notifications_none : Icons.notifications_active,
                      color: isRead ? AppColors.textSecondary : AppColors.primaryRed,
                    ),
                    title: Text(
                      n['title'] as String? ?? '',
                      style: TextStyle(fontWeight: isRead ? FontWeight.w600 : FontWeight.bold),
                    ),
                    subtitle: Text('${n['body'] ?? ''}\n${Formatters.vnDateTime(n['createdAt'] as String?)}'),
                    isThreeLine: true,
                    onTap: () => _handleTapNotification(n),
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
