import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../app/app_theme.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';

class VendorOrdersAndCrmScreen extends ConsumerStatefulWidget {
  const VendorOrdersAndCrmScreen({super.key});

  @override
  ConsumerState<VendorOrdersAndCrmScreen> createState() => _VendorOrdersAndCrmScreenState();
}

class _VendorOrdersAndCrmScreenState extends ConsumerState<VendorOrdersAndCrmScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabCtrl;
  late Future<List<Map<String, dynamic>>> _ordersFuture;
  late Future<List<Map<String, dynamic>>> _crmFuture;

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 2, vsync: this);
    _ordersFuture = _fetchOrders();
    _crmFuture = _fetchCrm();
  }

  Future<List<Map<String, dynamic>>> _fetchOrders() {
    return ref
        .read(apiClientProvider)
        .dio
        .get<Map<String, dynamic>>('/vendor/orders?limit=50')
        .then((r) => ((r.data?['data'] as List<dynamic>?) ?? []).cast<Map<String, dynamic>>());
  }

  Future<List<Map<String, dynamic>>> _fetchCrm() {
    return ref
        .read(apiClientProvider)
        .dio
        .get<List<dynamic>>('/vendor/customers')
        .then((r) => (r.data ?? []).cast<Map<String, dynamic>>());
  }

  void _reloadAll() {
    setState(() {
      _ordersFuture = _fetchOrders();
      _crmFuture = _fetchCrm();
    });
  }

  @override
  void dispose() {
    _tabCtrl.dispose();
    super.dispose();
  }

  Future<void> _updateOrderStatus(String orderId, String status) async {
    if (status == 'CANCELLED') {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Xác nhận hủy đơn'),
          content: const Text('Bạn có chắc muốn hủy đơn hàng này?'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Không')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Hủy đơn')),
          ],
        ),
      );
      if (confirm != true) return;
    }

    try {
      await ref.read(apiClientProvider).dio.patch(
        '/vendor/orders/$orderId/status',
        data: {'status': status},
      );
      if (mounted) _reloadAll();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    }
  }

  String _orderStatusVi(String s) {
    switch (s) {
      case 'NEW':
        return 'Mới tạo';
      case 'DELIVERING':
        return 'Đang giao';
      case 'COMPLETED':
        return 'Hoàn thành';
      case 'CANCELLED':
        return 'Đã hủy';
      default:
        return s;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Đơn hàng & Khách hàng'),
        bottom: TabBar(
          controller: _tabCtrl,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          indicatorColor: AppColors.secondaryGold,
          tabs: const [
            Tab(text: 'Đơn hàng'),
            Tab(text: 'Báo cáo khách (CRM)'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabCtrl,
        children: [
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _ordersFuture,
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
                        Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                        const SizedBox(height: 10),
                        OutlinedButton(onPressed: _reloadAll, child: const Text('Thử lại')),
                      ],
                    ),
                  ),
                );
              }
              final orders = snapshot.data ?? [];
              if (orders.isEmpty) {
                return RefreshIndicator(
                  onRefresh: () async => _reloadAll(),
                  child: ListView(
                    children: const [
                      SizedBox(height: 120),
                      Center(child: Text('Chưa có đơn hàng nào được tạo từ chat.')),
                    ],
                  ),
                );
              }
              return RefreshIndicator(
                onRefresh: () async => _reloadAll(),
                child: ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: orders.length,
                  itemBuilder: (_, i) {
                    final o = orders[i];
                    final buyer = o['buyer'] as Map<String, dynamic>? ?? {};
                    final status = o['status'] as String;
                    final items = (o['items'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
                    final note = o['note'] as String?;
                    return Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Text(
                                    '${o['orderCode']} · ${buyer['fullName'] ?? ''}',
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                                  ),
                                ),
                                Chip(label: Text(_orderStatusVi(status))),
                              ],
                            ),
                            if (items.isNotEmpty) ...[
                              const SizedBox(height: 6),
                              ...items.map((item) => Text(
                                    '• ${item['productName']} ×${item['quantity']} — ${Formatters.vnd((item['lineTotalVnd'] as num?)?.toInt() ?? 0)}',
                                    style: const TextStyle(fontSize: 13),
                                  )),
                              const SizedBox(height: 4),
                            ],
                            Text(
                              'Tổng tiền: ${Formatters.vnd(o['totalAmountVnd'] as int)}',
                              style: const TextStyle(color: AppColors.primaryRed, fontWeight: FontWeight.bold),
                            ),
                            if (o['deliveryAddress'] != null) Text('Giao tới: ${o['deliveryAddress']}'),
                            if (note != null && note.isNotEmpty)
                              Text('Ghi chú: $note', style: const TextStyle(color: AppColors.textSecondary)),
                            Text(
                              Formatters.vnDateTime(o['createdAt'] as String?),
                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                            ),
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 8,
                              children: [
                                if (status == 'NEW')
                                  OutlinedButton(
                                    onPressed: () => _updateOrderStatus(o['id'] as String, 'DELIVERING'),
                                    child: const Text('Đang giao'),
                                  ),
                                if (status == 'NEW' || status == 'DELIVERING')
                                  FilledButton(
                                    onPressed: () => _updateOrderStatus(o['id'] as String, 'COMPLETED'),
                                    child: const Text('Hoàn thành'),
                                  ),
                                if (status == 'NEW' || status == 'DELIVERING')
                                  TextButton(
                                    onPressed: () => _updateOrderStatus(o['id'] as String, 'CANCELLED'),
                                    child: const Text('Hủy đơn'),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              );
            },
          ),
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _crmFuture,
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
                        Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                        const SizedBox(height: 10),
                        OutlinedButton(onPressed: _reloadAll, child: const Text('Thử lại')),
                      ],
                    ),
                  ),
                );
              }
              final customers = snapshot.data ?? [];
              if (customers.isEmpty) {
                return RefreshIndicator(
                  onRefresh: () async => _reloadAll(),
                  child: ListView(
                    children: const [
                      SizedBox(height: 120),
                      Center(child: Text('Chưa có khách hàng nào nhắn tin hoặc đặt hàng.')),
                    ],
                  ),
                );
              }
              return RefreshIndicator(
                onRefresh: () async => _reloadAll(),
                child: ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: customers.length,
                  itemBuilder: (_, i) {
                    final c = customers[i];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 8),
                      child: ListTile(
                        leading: const CircleAvatar(
                          backgroundColor: AppColors.secondarySoft,
                          child: Icon(Icons.person, color: AppColors.primaryRed),
                        ),
                        title: Text(c['fullName'] as String? ?? 'Khách hàng',
                            style: const TextStyle(fontWeight: FontWeight.bold)),
                        subtitle: Text(
                          'SĐT: ${c['phone'] ?? '—'} · ${c['building'] ?? ''} ${c['apartmentCode'] ?? ''}\n'
                          'Đơn đã đặt: ${c['totalOrders']} · Chi tiêu: ${Formatters.vnd(c['totalSpentVnd'] as int)}\n'
                          'Nhắn gần nhất: ${Formatters.vnDateTime(c['lastMessageAt'] as String?)}',
                        ),
                        isThreeLine: true,
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class BuyerOrdersScreen extends ConsumerStatefulWidget {
  const BuyerOrdersScreen({super.key});

  @override
  ConsumerState<BuyerOrdersScreen> createState() => _BuyerOrdersScreenState();
}

class _BuyerOrdersScreenState extends ConsumerState<BuyerOrdersScreen> {
  late Future<List<Map<String, dynamic>>> _future;

  @override
  void initState() {
    super.initState();
    _future = _fetch();
  }

  Future<List<Map<String, dynamic>>> _fetch() {
    return ref
        .read(apiClientProvider)
        .dio
        .get<Map<String, dynamic>>('/orders/me?limit=50')
        .then((r) => ((r.data?['data'] as List<dynamic>?) ?? []).cast<Map<String, dynamic>>());
  }

  void _reload() {
    setState(() {
      _future = _fetch();
    });
  }

  Future<void> _cancelOrder(String orderId) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Hủy đơn hàng'),
        content: const Text('Bạn có chắc muốn hủy đơn hàng này?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Không')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Hủy đơn')),
        ],
      ),
    );
    if (confirm != true) return;

    try {
      await ref.read(apiClientProvider).dio.patch('/orders/$orderId/cancel');
      if (mounted) _reload();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Đơn hàng của tôi')),
      body: FutureBuilder<List<Map<String, dynamic>>>(
        future: _future,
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
                    Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                    const SizedBox(height: 10),
                    OutlinedButton(onPressed: _reload, child: const Text('Thử lại')),
                  ],
                ),
              ),
            );
          }
          final orders = snapshot.data ?? [];
          if (orders.isEmpty) {
            return RefreshIndicator(
              onRefresh: () async => _reload(),
              child: ListView(
                children: const [
                  SizedBox(height: 120),
                  Center(child: Text('Bạn chưa có đơn hàng nào.')),
                ],
              ),
            );
          }
          return RefreshIndicator(
            onRefresh: () async => _reload(),
            child: ListView.builder(
              padding: const EdgeInsets.all(12),
              itemCount: orders.length,
              itemBuilder: (_, i) {
                final o = orders[i];
                final stall = o['stall'] as Map<String, dynamic>? ?? {};
                final status = o['status'] as String? ?? 'NEW';
                final items = (o['items'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
                final deliveryAddress = o['deliveryAddress'] as String?;
                final note = o['note'] as String?;
                final statusVi = switch (status) {
                  'NEW' => 'Mới tạo',
                  'DELIVERING' => 'Đang giao',
                  'COMPLETED' => 'Hoàn thành',
                  'CANCELLED' => 'Đã hủy',
                  _ => status,
                };
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${o['orderCode']} · ${stall['name'] ?? ''}',
                                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                              ),
                            ),
                            Chip(label: Text(statusVi)),
                          ],
                        ),
                        if (items.isNotEmpty) ...[
                          const SizedBox(height: 6),
                          ...items.map((item) => Text(
                                '• ${item['productName']} ×${item['quantity']} — ${Formatters.vnd((item['lineTotalVnd'] as num?)?.toInt() ?? 0)}',
                                style: const TextStyle(fontSize: 13),
                              )),
                        ],
                        const SizedBox(height: 6),
                        Text(
                          'Tổng: ${Formatters.vnd(o['totalAmountVnd'] as int)}',
                          style: const TextStyle(color: AppColors.primaryRed, fontWeight: FontWeight.bold),
                        ),
                        if (deliveryAddress != null && deliveryAddress.isNotEmpty)
                          Text('Giao tới: $deliveryAddress'),
                        if (note != null && note.isNotEmpty)
                          Text('Ghi chú: $note', style: const TextStyle(color: AppColors.textSecondary)),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              Formatters.vnDateTime(o['createdAt'] as String?),
                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                            ),
                            if (status == 'NEW')
                              TextButton(
                                onPressed: () => _cancelOrder(o['id'] as String),
                                child: const Text('Hủy đơn', style: TextStyle(color: AppColors.dangerText)),
                              ),
                          ],
                        ),
                      ],
                    ),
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
