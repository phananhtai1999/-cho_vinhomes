import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../app/app_theme.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/presentation/login_screen.dart';
import '../../orders_crm/presentation/vendor_orders_crm_screen.dart';
import '../../payments/presentation/payments_screen.dart';
import '../../vendor_products/presentation/vendor_products_screen.dart';

class VendorManagementTab extends ConsumerStatefulWidget {
  const VendorManagementTab({super.key});

  @override
  ConsumerState<VendorManagementTab> createState() => _VendorManagementTabState();
}

class _VendorManagementTabState extends ConsumerState<VendorManagementTab> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _hoursCtrl = TextEditingController(text: '07:00 - 21:00');
  final _phoneCtrl = TextEditingController();
  String? _communityId;
  bool _creating = false;
  Future<List<dynamic>>? _loadFuture;
  String? _loadedForUserId;

  Future<List<dynamic>> _fetchData() {
    return Future.wait([
      ref
          .read(apiClientProvider)
          .dio
          .get<Map<String, dynamic>>('/vendor/stall')
          .then<Map<String, dynamic>?>((r) => r.data)
          .catchError((err) {
        // 404 STALL_NOT_FOUND simply means user hasn't created a stall yet
        return null;
      }),
      ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/marketplace/config'),
    ]);
  }

  void _reload() {
    setState(() {
      _loadFuture = _fetchData();
    });
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _hoursCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _createStall(List<Map<String, dynamic>> communities) async {
    if (!_formKey.currentState!.validate()) return;
    final communityId = _communityId ?? (communities.isNotEmpty ? communities.first['id'] as String : null);
    if (communityId == null) return;

    setState(() => _creating = true);
    try {
      await ref.read(apiClientProvider).dio.post('/vendor/stall', data: {
        'name': _nameCtrl.text.trim(),
        'description': _descCtrl.text.trim(),
        'openingHours': _hoursCtrl.text.trim(),
        'communityId': communityId,
        if (_phoneCtrl.text.trim().isNotEmpty) 'publicPhone': _phoneCtrl.text.trim(),
      });
      await ref.read(authStateProvider.notifier).refreshProfile();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppColors.activeText,
          content: Text('Tạo sạp thành công! Vui lòng chọn gói thuê sạp để kích hoạt.'),
        ),
      );
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
      );
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authStateProvider).value;

    if (user == null) {
      _loadedForUserId = null;
      _loadFuture = null;
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircleAvatar(
                radius: 36,
                backgroundColor: AppColors.secondarySoft,
                child: Icon(Icons.storefront, size: 40, color: AppColors.primaryRed),
              ),
              const SizedBox(height: 14),
              const Text('Đăng nhập để mở & quản lý sạp hàng',
                  textAlign: TextAlign.center, style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              const Text('Tạo sạp trực tiếp, đăng tối đa 100 sản phẩm và chốt đơn trong chat.',
                  textAlign: TextAlign.center, style: TextStyle(color: AppColors.textSecondary)),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen())),
                child: const Text('Đăng nhập / Đăng ký'),
              ),
            ],
          ),
        ),
      );
    }

    if (_loadedForUserId != user.id || _loadFuture == null) {
      _loadedForUserId = user.id;
      _loadFuture = _fetchData();
    }

    return FutureBuilder<List<dynamic>>(
      future: _loadFuture,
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
                  const Icon(Icons.cloud_off, size: 42, color: AppColors.primaryRed),
                  const SizedBox(height: 10),
                  Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  OutlinedButton(onPressed: _reload, child: const Text('Thử lại')),
                ],
              ),
            ),
          );
        }

        final stall = snapshot.data?[0] as Map<String, dynamic>?;
        final configRes = snapshot.data?[1] as dynamic;
        final communities = ((configRes?.data as Map<String, dynamic>?)?['communities'] as List<dynamic>? ?? [])
            .cast<Map<String, dynamic>>();

        if (stall == null) {
          if (_communityId == null && communities.isNotEmpty) {
            _communityId = communities.first['id'] as String;
          }
          return Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const Text('Tạo sạp hàng của bạn', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                const SizedBox(height: 6),
                const Text('Sạp mới tạo sẽ ở trạng thái Chờ thanh toán gói thuê để kích hoạt.',
                    style: TextStyle(color: AppColors.textSecondary)),
                const SizedBox(height: 16),
                if (communities.isNotEmpty)
                  DropdownButtonFormField<String>(
                    initialValue: _communityId,
                    items: communities
                        .map((c) => DropdownMenuItem(value: c['id'] as String, child: Text(c['name'] as String)))
                        .toList(),
                    onChanged: (v) => _communityId = v,
                    decoration: const InputDecoration(labelText: 'Khu dân cư'),
                  ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _nameCtrl,
                  maxLength: 120,
                  decoration: const InputDecoration(labelText: 'Tên sạp hàng (tối thiểu 3 ký tự)', counterText: ''),
                  validator: (v) => (v == null || v.trim().length < 3) ? 'Tên sạp tối thiểu 3 ký tự' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _descCtrl,
                  maxLines: 3,
                  maxLength: 2000,
                  decoration: const InputDecoration(labelText: 'Mô tả sạp hàng (tối thiểu 10 ký tự)', counterText: ''),
                  validator: (v) => (v == null || v.trim().length < 10) ? 'Mô tả tối thiểu 10 ký tự' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _hoursCtrl,
                  maxLength: 120,
                  decoration: const InputDecoration(labelText: 'Giờ mở cửa (vd: 07:00 - 21:00)', counterText: ''),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _phoneCtrl,
                  maxLength: 20,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'SĐT liên hệ công khai', counterText: ''),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _creating ? null : () => _createStall(communities),
                  child: Text(_creating ? 'Đang tạo sạp...' : 'Khởi tạo sạp hàng'),
                ),
              ],
            ),
          );
        }

        final status = stall['status'] as String;
        final productCount = stall['productCount'] as int? ?? 0;
        final maxProducts = stall['maxProducts'] as int? ?? 100;
        final isFeatured = stall['isFeatured'] as bool? ?? false;
        final avatarUrl = stall['avatarUrl'] as String?;
        final coverUrl = stall['coverUrl'] as String?;

        return RefreshIndicator(
          onRefresh: () async => _reload(),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Card(
                clipBehavior: Clip.antiAlias,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (coverUrl != null && coverUrl.isNotEmpty)
                      Image.network(
                        coverUrl,
                        height: 130,
                        width: double.infinity,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                      ),
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(14),
                                child: Container(
                                  width: 54,
                                  height: 54,
                                  color: AppColors.secondarySoft,
                                  child: avatarUrl != null && avatarUrl.isNotEmpty
                                      ? Image.network(
                                          avatarUrl,
                                          fit: BoxFit.cover,
                                          errorBuilder: (_, __, ___) =>
                                              const Icon(Icons.storefront, color: AppColors.primaryRed, size: 28),
                                        )
                                      : const Icon(Icons.storefront, color: AppColors.primaryRed, size: 28),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(stall['name'] as String,
                                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                              ),
                              const SizedBox(width: 8),
                              StatusBadge.stall(status),
                            ],
                          ),
                      if (isFeatured) ...[
                        const SizedBox(height: 6),
                        Text(
                          '🔥 Đang Đẩy Top đến ${Formatters.vnDateTime(stall['featuredUntil'] as String?)}',
                          style: const TextStyle(color: AppColors.warningText, fontWeight: FontWeight.bold),
                        ),
                      ],
                      const SizedBox(height: 10),
                      Text('Số lượng sản phẩm: $productCount / $maxProducts',
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                      const SizedBox(height: 6),
                      LinearProgressIndicator(
                        value: (productCount / maxProducts).clamp(0.0, 1.0),
                        backgroundColor: AppColors.secondarySoft,
                        color: AppColors.primaryRed,
                        minHeight: 8,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        'Ngày hết hạn gói thuê: ${Formatters.vnDateTime(stall['subscriptionExpiresAt'] as String?)}',
                        style: const TextStyle(color: AppColors.textSecondary),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton.icon(
                        onPressed: () async {
                          final updated = await Navigator.push<bool>(
                            context,
                            MaterialPageRoute(builder: (_) => EditStallScreen(stall: stall)),
                          );
                          if (updated == true && mounted) _reload();
                        },
                        icon: const Icon(Icons.edit_outlined),
                        label: const Text('Chỉnh sửa thông tin & ảnh sạp'),
                      ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Card(
                child: ListTile(
                  leading: const CircleAvatar(
                    backgroundColor: AppColors.secondarySoft,
                    child: Icon(Icons.inventory_2, color: AppColors.primaryRed),
                  ),
                  title: const Text('Quản lý sản phẩm (Toggle 1 chạm)', style: TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: Text('Đang có $productCount / $maxProducts sản phẩm'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () async {
                    await Navigator.push(context, MaterialPageRoute(builder: (_) => const VendorProductsScreen()));
                    if (mounted) _reload();
                  },
                ),
              ),
              const SizedBox(height: 8),
              Card(
                child: ListTile(
                  leading: const CircleAvatar(
                    backgroundColor: AppColors.secondarySoft,
                    child: Icon(Icons.receipt_long, color: AppColors.primaryRed),
                  ),
                  title: const Text('Đơn hàng & Báo cáo khách (Mini-CRM)',
                      style: TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: const Text('Theo dõi đơn tạo trong chat & tổng chi tiêu từng khách'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const VendorOrdersAndCrmScreen()),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Card(
                child: ListTile(
                  leading: const CircleAvatar(
                    backgroundColor: AppColors.secondarySoft,
                    child: Icon(Icons.qr_code_2, color: AppColors.primaryRed),
                  ),
                  title: const Text('Gói thuê sạp, Đẩy Top & VietQR', style: TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: const Text('Gói thuê sạp, gói Marketing Đẩy Top và lịch sử CK'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () async {
                    await Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => const RentalPackagesAndPaymentsScreen()),
                    );
                    if (mounted) _reload();
                  },
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class EditStallScreen extends ConsumerStatefulWidget {
  final Map<String, dynamic> stall;
  const EditStallScreen({super.key, required this.stall});

  @override
  ConsumerState<EditStallScreen> createState() => _EditStallScreenState();
}

class _EditStallScreenState extends ConsumerState<EditStallScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl;
  late final TextEditingController _descCtrl;
  late final TextEditingController _hoursCtrl;
  late final TextEditingController _phoneCtrl;
  late final TextEditingController _noteCtrl;
  XFile? _avatarFile;
  XFile? _coverFile;
  Uint8List? _avatarBytes;
  Uint8List? _coverBytes;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.stall['name'] as String? ?? '');
    _descCtrl = TextEditingController(text: widget.stall['description'] as String? ?? '');
    _hoursCtrl = TextEditingController(text: widget.stall['openingHours'] as String? ?? '');
    _phoneCtrl = TextEditingController(text: widget.stall['publicPhone'] as String? ?? '');
    _noteCtrl = TextEditingController(text: widget.stall['publicContactNote'] as String? ?? '');
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _hoursCtrl.dispose();
    _phoneCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate() || _saving) return;
    setState(() => _saving = true);
    try {
      String? avatarKey;
      String? coverKey;
      if (_avatarFile != null) {
        avatarKey = await ref.read(apiClientProvider).uploadPickedImage(
              file: _avatarFile!,
              purpose: 'STALL_AVATAR',
            );
      }
      if (_coverFile != null) {
        coverKey = await ref.read(apiClientProvider).uploadPickedImage(
              file: _coverFile!,
              purpose: 'STALL_COVER',
            );
      }

      await ref.read(apiClientProvider).dio.patch('/vendor/stall', data: {
        'name': _nameCtrl.text.trim(),
        'description': _descCtrl.text.trim(),
        'openingHours': _hoursCtrl.text.trim(),
        'publicPhone': _phoneCtrl.text.trim(),
        'publicContactNote': _noteCtrl.text.trim(),
        if (avatarKey != null) 'avatarKey': avatarKey,
        if (coverKey != null) 'coverKey': coverKey,
      });

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(backgroundColor: AppColors.activeText, content: Text('Đã cập nhật thông tin sạp.')),
      );
      Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _buildAvatarPreview({
    required Uint8List? localBytes,
    required String? remoteUrl,
  }) {
    final hasRemote = remoteUrl != null && remoteUrl.isNotEmpty;
    Widget child;
    if (localBytes != null) {
      child = Image.memory(localBytes, fit: BoxFit.cover);
    } else if (hasRemote) {
      child = Image.network(
        remoteUrl,
        fit: BoxFit.cover,
        loadingBuilder: (context, img, progress) {
          if (progress == null) return img;
          return const Center(child: CircularProgressIndicator(strokeWidth: 2));
        },
        errorBuilder: (_, __, ___) => const Icon(
          Icons.broken_image_outlined,
          color: AppColors.primaryRed,
          size: 28,
        ),
      );
    } else {
      child = const Icon(
        Icons.account_circle_outlined,
        color: AppColors.primaryRed,
        size: 32,
      );
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 68,
        height: 68,
        decoration: BoxDecoration(
          color: AppColors.secondarySoft,
          border: Border.all(color: AppColors.cardBorder),
          borderRadius: BorderRadius.circular(12),
        ),
        child: child,
      ),
    );
  }

  Widget _buildCoverPreview({
    required Uint8List? localBytes,
    required String? remoteUrl,
  }) {
    final hasRemote = remoteUrl != null && remoteUrl.isNotEmpty;
    if (localBytes == null && !hasRemote) {
      return Container(
        height: 110,
        width: double.infinity,
        decoration: BoxDecoration(
          color: AppColors.secondarySoft,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: const Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.photo_outlined, color: AppColors.primaryRed, size: 30),
            SizedBox(height: 6),
            Text(
              'Chưa có ảnh bìa sạp',
              style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
            ),
          ],
        ),
      );
    }

    final Widget imageWidget = localBytes != null
        ? Image.memory(localBytes, height: 130, width: double.infinity, fit: BoxFit.cover)
        : Image.network(
            remoteUrl!,
            height: 130,
            width: double.infinity,
            fit: BoxFit.cover,
            loadingBuilder: (context, img, progress) {
              if (progress == null) return img;
              return const SizedBox(
                height: 130,
                child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
              );
            },
            errorBuilder: (_, __, ___) => Container(
              height: 110,
              width: double.infinity,
              color: AppColors.secondarySoft,
              child: const Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.broken_image_outlined, color: AppColors.primaryRed, size: 28),
                  SizedBox(height: 4),
                  Text('Không tải được ảnh bìa hiện tại',
                      style: TextStyle(color: AppColors.textSecondary, fontSize: 12)),
                ],
              ),
            ),
          );

    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Stack(
        children: [
          imageWidget,
          Positioned(
            left: 8,
            bottom: 8,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: Colors.black54,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                localBytes != null ? 'Ảnh bìa mới đã chọn' : 'Ảnh bìa hiện tại',
                style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w600),
              ),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final picker = ImagePicker();
    final currentAvatarUrl = widget.stall['avatarUrl'] as String?;
    final currentCoverUrl = widget.stall['coverUrl'] as String?;
    final hasCurrentAvatar = currentAvatarUrl != null && currentAvatarUrl.isNotEmpty;
    final hasCurrentCover = currentCoverUrl != null && currentCoverUrl.isNotEmpty;
    return Scaffold(
      appBar: AppBar(title: const Text('Chỉnh sửa sạp hàng')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextFormField(
              controller: _nameCtrl,
              maxLength: 120,
              decoration: const InputDecoration(labelText: 'Tên sạp hàng *', counterText: ''),
              validator: (v) => (v == null || v.trim().length < 3) ? 'Tối thiểu 3 ký tự' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _descCtrl,
              maxLines: 3,
              maxLength: 2000,
              decoration: const InputDecoration(labelText: 'Mô tả sạp *', counterText: ''),
              validator: (v) => (v == null || v.trim().length < 10) ? 'Tối thiểu 10 ký tự' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _hoursCtrl,
              maxLength: 120,
              decoration: const InputDecoration(labelText: 'Giờ mở cửa', counterText: ''),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _phoneCtrl,
              maxLength: 20,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Số điện thoại công khai', counterText: ''),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _noteCtrl,
              maxLength: 255,
              decoration: const InputDecoration(labelText: 'Ghi chú liên hệ (Zalo, giao hàng)', counterText: ''),
            ),
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    _buildAvatarPreview(
                      localBytes: _avatarBytes,
                      remoteUrl: currentAvatarUrl,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Cập nhật ảnh đại diện sạp',
                            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _avatarFile != null
                                ? 'Ảnh mới: ${_avatarFile!.name}'
                                : hasCurrentAvatar
                                    ? 'Ảnh đại diện hiện tại'
                                    : 'Chưa có ảnh đại diện',
                            style: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    TextButton(
                      onPressed: _saving
                          ? null
                          : () async {
                              final f = await picker.pickImage(
                                source: ImageSource.gallery,
                                maxWidth: 1200,
                                imageQuality: 85,
                              );
                              if (f != null) {
                                final bytes = await f.readAsBytes();
                                if (mounted) {
                                  setState(() {
                                    _avatarFile = f;
                                    _avatarBytes = bytes;
                                  });
                                }
                              }
                            },
                      child: const Text('Chọn ảnh'),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.photo_outlined, color: AppColors.primaryRed),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Cập nhật ảnh bìa sạp',
                                style: TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                _coverFile != null
                                    ? 'Ảnh bìa mới: ${_coverFile!.name}'
                                    : hasCurrentCover
                                        ? 'Đang hiển thị ảnh bìa hiện tại'
                                        : 'Chưa có ảnh bìa',
                                style: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        TextButton(
                          onPressed: _saving
                              ? null
                              : () async {
                                  final f = await picker.pickImage(
                                    source: ImageSource.gallery,
                                    maxWidth: 1600,
                                    imageQuality: 85,
                                  );
                                  if (f != null) {
                                    final bytes = await f.readAsBytes();
                                    if (mounted) {
                                      setState(() {
                                        _coverFile = f;
                                        _coverBytes = bytes;
                                      });
                                    }
                                  }
                                },
                          child: const Text('Chọn ảnh'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    _buildCoverPreview(
                      localBytes: _coverBytes,
                      remoteUrl: currentCoverUrl,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: Text(_saving ? 'Đang lưu...' : 'Lưu thay đổi'),
            ),
          ],
        ),
      ),
    );
  }
}
