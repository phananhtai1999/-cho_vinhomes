import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:image_picker/image_picker.dart';
import '../../../app/app_navigation.dart';
import '../../../app/app_theme.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/presentation/login_screen.dart';

class _PaymentsViewData {
  final List<Map<String, dynamic>> packages;
  final List<Map<String, dynamic>> marketingPackages;
  final List<Map<String, dynamic>> history;

  const _PaymentsViewData({
    required this.packages,
    required this.marketingPackages,
    required this.history,
  });
}

class RentalPackagesAndPaymentsScreen extends ConsumerStatefulWidget {
  const RentalPackagesAndPaymentsScreen({super.key});

  @override
  ConsumerState<RentalPackagesAndPaymentsScreen> createState() =>
      _RentalPackagesAndPaymentsScreenState();
}

class _RentalPackagesAndPaymentsScreenState
    extends ConsumerState<RentalPackagesAndPaymentsScreen> {
  Map<String, dynamic>? _activeOrder;
  final _noteCtrl = TextEditingController();
  XFile? _receiptFile;
  Uint8List? _receiptBytes;
  bool _busy = false;
  bool _autoSelectedInitialOrder = false;
  String? _loadedKey;
  Future<_PaymentsViewData>? _loadFuture;

  Future<_PaymentsViewData> _fetchData(UserProfile? user) async {
    final dio = ref.read(apiClientProvider).dio;
    if (user != null && user.role == 'VENDOR') {
      final results = await Future.wait([
        dio.get<List<dynamic>>('/packages'),
        dio.get<List<dynamic>>('/marketing-packages'),
        dio.get<Map<String, dynamic>>('/vendor/payments'),
      ]);
      final packages =
          (results[0].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
      final mktPackages =
          (results[1].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
      final history =
          ((results[2].data as Map<String, dynamic>?)?['data'] as List<dynamic>? ?? [])
              .cast<Map<String, dynamic>>();

      if (!_autoSelectedInitialOrder && _activeOrder == null) {
        _autoSelectedInitialOrder = true;
        for (final item in history) {
          final status = item['status'] as String?;
          if (status == 'PENDING' || status == 'SUBMITTED') {
            _activeOrder = item;
            break;
          }
        }
      } else if (_activeOrder != null) {
        final activeId = _activeOrder!['id'];
        for (final item in history) {
          if (item['id'] == activeId) {
            _activeOrder = item;
            break;
          }
        }
      }

      return _PaymentsViewData(
        packages: packages,
        marketingPackages: mktPackages,
        history: history,
      );
    }

    // Guest or CUSTOMER without a stall yet: fetch public packages from /marketplace/config
    final res = await dio.get<Map<String, dynamic>>('/marketplace/config');
    final cfg = res.data ?? const <String, dynamic>{};
    final packages =
        (cfg['packages'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    final mktPackages =
        (cfg['marketingPackages'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    return _PaymentsViewData(
      packages: packages,
      marketingPackages: mktPackages,
      history: const [],
    );
  }

  void _reload(UserProfile? user) {
    setState(() {
      _loadedKey = '${user?.id ?? 'guest'}:${user?.role ?? 'none'}';
      _loadFuture = _fetchData(user);
    });
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickReceipt() async {
    final picker = ImagePicker();
    final picked =
        await picker.pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (picked != null) {
      final bytes = await picked.readAsBytes();
      if (mounted) {
        setState(() {
          _receiptFile = picked;
          _receiptBytes = bytes;
        });
      }
    }
  }

  Future<void> _handleNonVendorTap(UserProfile? user) async {
    if (user == null) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen()));
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Vui lòng tạo sạp hàng ở tab "Quản lý sạp" trước khi đăng ký gói.'),
      ),
    );
    ref.read(mainTabIndexProvider.notifier).state = 3;
    if (mounted) Navigator.pop(context);
  }

  Future<void> _createRentalOrder(UserProfile? user, String packageId) async {
    if (user == null || user.role != 'VENDOR') {
      await _handleNonVendorTap(user);
      return;
    }
    await _createOrder(user, {'orderType': 'STALL_RENTAL', 'packageId': packageId});
  }

  Future<void> _createBoostOrder(UserProfile? user, String marketingPackageId) async {
    if (user == null || user.role != 'VENDOR') {
      await _handleNonVendorTap(user);
      return;
    }
    await _createOrder(
      user,
      {'orderType': 'MARKETING_BOOST', 'marketingPackageId': marketingPackageId},
    );
  }

  Future<void> _createOrder(UserProfile user, Map<String, dynamic> payload) async {
    setState(() => _busy = true);
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/vendor/payments',
        data: payload,
      );
      setState(() {
        _activeOrder = res.data;
        _receiptFile = null;
        _receiptBytes = null;
      });
      _reload(user);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitPaymentNotice(UserProfile user, String orderId) async {
    if (_receiptFile == null && _noteCtrl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppColors.dangerText,
          content: Text('Vui lòng đính kèm ảnh biên lai hoặc nhập ghi chú chuyển khoản.'),
        ),
      );
      return;
    }

    setState(() => _busy = true);
    try {
      String? receiptKey;
      if (_receiptFile != null) {
        receiptKey = await ref.read(apiClientProvider).uploadPickedImage(
              file: _receiptFile!,
              purpose: 'PAYMENT_RECEIPT',
            );
      }

      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/vendor/payments/$orderId/submit',
        data: {
          if (receiptKey != null) 'receiptImageKey': receiptKey,
          if (_noteCtrl.text.trim().isNotEmpty) 'transferNote': _noteCtrl.text.trim(),
        },
      );
      setState(() {
        _activeOrder = res.data;
        _receiptFile = null;
        _receiptBytes = null;
      });
      _reload(user);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            backgroundColor: AppColors.activeText,
            content: Text('Đã gửi thông báo chuyển khoản! Gói sẽ kích hoạt sau khi Admin xác nhận.'),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final authAsync = ref.watch(authStateProvider);
    final user = authAsync.value;
    final key = '${user?.id ?? 'guest'}:${user?.role ?? 'none'}';

    if (_loadedKey != key || _loadFuture == null) {
      _loadedKey = key;
      _loadFuture = _fetchData(user);
    }

    final isVendor = user != null && user.role == 'VENDOR';

    return Scaffold(
      appBar: AppBar(title: const Text('Gói thuê sạp & Đẩy Top')),
      body: FutureBuilder<_PaymentsViewData>(
        future: _loadFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting && !snapshot.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError && !snapshot.hasData) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.cloud_off, size: 48, color: AppColors.primaryRed),
                    const SizedBox(height: 10),
                    Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: () => _reload(user), child: const Text('Thử lại')),
                  ],
                ),
              ),
            );
          }

          final viewData = snapshot.data!;
          final packages = viewData.packages;
          final mktPackages = viewData.marketingPackages;
          final history = viewData.history;

          return RefreshIndicator(
            onRefresh: () async => _reload(user),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (!isVendor)
                  Card(
                    color: AppColors.secondarySoft,
                    margin: const EdgeInsets.only(bottom: 16),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const Icon(Icons.storefront, color: AppColors.primaryRed),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  user == null
                                      ? 'Đăng nhập để mở sạp & tạo mã VietQR'
                                      : 'Tạo sạp hàng trước khi thanh toán gói',
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.bold,
                                    color: AppColors.primaryRed,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            user == null
                                ? 'Bạn có thể xem trước bảng giá các gói bên dưới. Hãy đăng nhập và khởi tạo sạp ở tab "Quản lý sạp" để nhận mã chuyển khoản VietQR.'
                                : 'Bạn có thể xem trước bảng giá bên dưới. Hãy tạo thông tin sạp ở tab "Quản lý sạp" để hệ thống cấp mã chuyển khoản VietQR.',
                            style: const TextStyle(color: AppColors.textPrimary),
                          ),
                          const SizedBox(height: 12),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton.icon(
                              onPressed: () => _handleNonVendorTap(user),
                              icon: Icon(user == null ? Icons.login : Icons.add_business),
                              label: Text(
                                user == null ? 'Đăng nhập / Đăng ký' : 'Đi tới Quản lý sạp để tạo sạp',
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                if (isVendor && _activeOrder != null) _buildTransferCard(user, _activeOrder!),
                const Text(
                  '1. Bảng giá gói thuê sạp',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                ...packages.map((pkg) {
                  final discount = (pkg['discountPercent'] as num?)?.toInt() ?? 0;
                  final priceVnd = (pkg['priceVnd'] as num?)?.toInt() ?? 0;
                  final durationMonths = (pkg['durationMonths'] as num?)?.toInt() ?? 1;
                  final isYearly = pkg['code'] == 'YEARLY';
                  return Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                      side: BorderSide(
                        color: isYearly ? AppColors.secondaryGold : AppColors.cardBorder,
                        width: isYearly ? 2 : 1,
                      ),
                    ),
                    child: ListTile(
                      leading: const CircleAvatar(
                        backgroundColor: AppColors.secondarySoft,
                        child: Icon(Icons.calendar_month, color: AppColors.primaryRed),
                      ),
                      title: Row(
                        children: [
                          Flexible(
                            child: Text(
                              pkg['name'] as String? ?? '',
                              style: const TextStyle(fontWeight: FontWeight.bold),
                            ),
                          ),
                          if (discount > 0) ...[
                            const SizedBox(width: 6),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppColors.secondaryGold,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                '-$discount%',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.bold,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                      subtitle: Text('Thời hạn: $durationMonths tháng'),
                      trailing: FilledButton(
                        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                        onPressed: _busy ? null : () => _createRentalOrder(user, pkg['id'] as String),
                        child: Text(Formatters.vnd(priceVnd)),
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 18),
                const Text(
                  '2. Marketing Đẩy Top (Sạp Nổi Bật)',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                ...mktPackages.map((mp) {
                  final priceVnd = (mp['priceVnd'] as num?)?.toInt() ?? 0;
                  final durationDays = (mp['durationDays'] as num?)?.toInt() ?? 1;
                  return Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      leading: const CircleAvatar(
                        backgroundColor: AppColors.secondarySoft,
                        child: Icon(Icons.local_fire_department, color: AppColors.primaryRed),
                      ),
                      title: Text(
                        mp['name'] as String? ?? '',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                      subtitle: Text('Hiển thị nổi bật đầu trang chủ $durationDays ngày'),
                      trailing: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: AppColors.secondaryGold,
                          foregroundColor: AppColors.primaryDark,
                          minimumSize: const Size(0, 40),
                        ),
                        onPressed: _busy ? null : () => _createBoostOrder(user, mp['id'] as String),
                        child: Text(Formatters.vnd(priceVnd)),
                      ),
                    ),
                  );
                }),
                if (isVendor) ...[
                  const SizedBox(height: 18),
                  const Text(
                    'Lịch sử đơn thanh toán',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  if (history.isEmpty)
                    const Card(
                      child: Padding(
                        padding: EdgeInsets.all(16),
                        child: Text('Bạn chưa có đơn thanh toán nào.'),
                      ),
                    )
                  else
                    ...history.map((o) {
                      final pkg = o['package'] as Map<String, dynamic>?;
                      final mPkg = o['marketingPackage'] as Map<String, dynamic>?;
                      final amount = (o['expectedAmountVnd'] as num?)?.toInt() ?? 0;
                      final isSelected = _activeOrder?['id'] == o['id'];
                      return Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                          side: BorderSide(
                            color: isSelected ? AppColors.primaryRed : AppColors.cardBorder,
                            width: isSelected ? 1.5 : 1,
                          ),
                        ),
                        child: ListTile(
                          title: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Flexible(
                                child: Text(
                                  '${o['transferCode']} · ${Formatters.vnd(amount)}',
                                  style: const TextStyle(fontWeight: FontWeight.bold),
                                ),
                              ),
                              const SizedBox(width: 8),
                              StatusBadge.payment(o['status'] as String? ?? 'PENDING'),
                            ],
                          ),
                          subtitle: Text(
                            '${pkg?['name'] ?? mPkg?['name'] ?? ''} · ${Formatters.vnDateTime(o['createdAt'] as String?)}\nChạm để xem mã VietQR',
                          ),
                          isThreeLine: true,
                          trailing: const Icon(Icons.qr_code_2, color: AppColors.primaryRed),
                          onTap: () => setState(() {
                            _activeOrder = o;
                            _receiptFile = null;
                            _receiptBytes = null;
                          }),
                        ),
                      );
                    }),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildTransferCard(UserProfile user, Map<String, dynamic> order) {
    final bank = order['bankTransfer'] as Map<String, dynamic>? ?? {};
    final code = order['transferCode'] as String? ?? '';
    final accNum = bank['accountNumber'] as String? ?? '';
    final expectedAmount = (order['expectedAmountVnd'] as num?)?.toInt() ?? 0;
    final qrUrl = bank['qrImageUrl'] as String?;
    return Card(
      color: AppColors.secondarySoft,
      margin: const EdgeInsets.only(bottom: 16),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Chuyển khoản VietQR',
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.bold,
                    color: AppColors.primaryRed,
                  ),
                ),
                StatusBadge.payment(order['status'] as String? ?? 'PENDING'),
              ],
            ),
            const SizedBox(height: 10),
            Text('Ngân hàng: ${bank['bankName'] ?? ''}'),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Số tài khoản: $accNum',
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
                TextButton(
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: accNum));
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Đã sao chép STK')),
                    );
                  },
                  child: const Text('Sao chép'),
                ),
              ],
            ),
            Text('Chủ tài khoản: ${bank['accountName'] ?? ''}'),
            const SizedBox(height: 4),
            Text(
              'Số tiền: ${Formatters.vnd(expectedAmount)}',
              style: const TextStyle(
                color: AppColors.primaryRed,
                fontWeight: FontWeight.bold,
                fontSize: 16,
              ),
            ),
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Nội dung CK: $code',
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                ),
                TextButton.icon(
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: code));
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Đã sao chép mã CK')),
                    );
                  },
                  icon: const Icon(Icons.copy, size: 16),
                  label: const Text('Sao chép'),
                ),
              ],
            ),
            if (qrUrl != null && qrUrl.isNotEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Center(child: _VietQrImage(url: qrUrl)),
              ),
            const SizedBox(height: 8),
            if (order['status'] == 'PENDING' || order['status'] == 'SUBMITTED') ...[
              OutlinedButton.icon(
                onPressed: _busy ? null : _pickReceipt,
                icon: Icon(_receiptFile != null ? Icons.check_circle : Icons.receipt_long),
                label: Text(
                  _receiptFile != null
                      ? 'Đã chọn ảnh: ${_receiptFile!.name}'
                      : 'Đính kèm ảnh chụp biên lai CK',
                ),
              ),
              if (_receiptBytes != null) ...[
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Image.memory(
                    _receiptBytes!,
                    height: 140,
                    width: double.infinity,
                    fit: BoxFit.cover,
                  ),
                ),
              ],
              const SizedBox(height: 8),
              TextField(
                controller: _noteCtrl,
                maxLength: 255,
                decoration: const InputDecoration(
                  labelText: 'Ghi chú chuyển khoản',
                  counterText: '',
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _busy
                      ? null
                      : () => _submitPaymentNotice(user, order['id'] as String),
                  child: Text(_busy ? 'Đang tải biên lai...' : 'Tôi đã chuyển khoản'),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _VietQrImage extends StatefulWidget {
  final String url;
  const _VietQrImage({required this.url});

  @override
  State<_VietQrImage> createState() => _VietQrImageState();
}

class _VietQrImageState extends State<_VietQrImage> {
  static final Dio _qrDio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 12),
      receiveTimeout: const Duration(seconds: 12),
      responseType: ResponseType.bytes,
    ),
  );

  late Future<({Uint8List bytes, bool isSvg})> _qrFuture;

  @override
  void initState() {
    super.initState();
    _qrFuture = _loadQr();
  }

  @override
  void didUpdateWidget(covariant _VietQrImage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.url != widget.url) {
      _qrFuture = _loadQr();
    }
  }

  Future<({Uint8List bytes, bool isSvg})> _loadQr() async {
    final res = await _qrDio.get<List<int>>(widget.url);
    final raw = res.data;
    if (raw == null || raw.isEmpty) {
      throw Exception('Empty QR payload');
    }
    final bytes = Uint8List.fromList(raw);
    final contentType = (res.headers.value('content-type') ?? '').toLowerCase();
    final head = utf8.decode(bytes.take(120).toList(), allowMalformed: true).trimLeft().toLowerCase();
    final isSvg = contentType.contains('svg') || head.startsWith('<svg') || head.startsWith('<?xml');
    return (bytes: bytes, isSvg: isSvg);
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<({Uint8List bytes, bool isSvg})>(
      future: _qrFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Container(
            width: 200,
            height: 220,
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Center(child: CircularProgressIndicator()),
          );
        }
        if (snapshot.hasError || !snapshot.hasData) {
          return Column(
            children: [
              const Text(
                'Không tải được ảnh QR (vui lòng chuyển khoản theo thông tin trên).',
                textAlign: TextAlign.center,
              ),
              TextButton.icon(
                onPressed: () => setState(() => _qrFuture = _loadQr()),
                icon: const Icon(Icons.refresh, size: 16),
                label: const Text('Tải lại QR'),
              ),
            ],
          );
        }

        final qr = snapshot.data!;
        return Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.cardBorder),
          ),
          child: qr.isSvg
              ? SvgPicture.memory(
                  qr.bytes,
                  height: 220,
                  fit: BoxFit.contain,
                )
              : Image.memory(
                  qr.bytes,
                  height: 220,
                  fit: BoxFit.contain,
                  errorBuilder: (_, __, ___) => const Text(
                    'Không hiển thị được ảnh QR (vui lòng chuyển khoản theo thông tin trên).',
                  ),
                ),
        );
      },
    );
  }
}
