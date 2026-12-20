import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../app/app_theme.dart';
import '../../../core/config/app_config.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/status_badge.dart';

class VendorProductsScreen extends ConsumerStatefulWidget {
  const VendorProductsScreen({super.key});

  @override
  ConsumerState<VendorProductsScreen> createState() => _VendorProductsScreenState();
}

class _VendorProductsScreenState extends ConsumerState<VendorProductsScreen> {
  late Future<List<dynamic>> _loadFuture;

  @override
  void initState() {
    super.initState();
    _loadFuture = _loadData();
  }

  Future<List<dynamic>> _loadData() {
    return Future.wait([
      ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/vendor/products?limit=100'),
      ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/marketplace/config'),
    ]);
  }

  void _reload() {
    setState(() {
      _loadFuture = _loadData();
    });
  }

  Future<void> _showProductDialog(
    List<Map<String, dynamic>> categories, {
    Map<String, dynamic>? existing,
  }) async {
    final formKey = GlobalKey<FormState>();
    final nameCtrl = TextEditingController(text: existing?['name'] as String? ?? '');
    final descCtrl = TextEditingController(text: existing?['description'] as String? ?? '');
    final priceCtrl = TextEditingController(
      text: existing != null ? '${existing['priceVnd']}' : '',
    );
    final stockCtrl = TextEditingController(
      text: existing?['stockQuantity'] != null ? '${existing!['stockQuantity']}' : '',
    );
    String selectedCat =
        (existing?['category'] as Map<String, dynamic>?)?['id'] as String? ??
            (categories.first['id'] as String);
    final existingImages = (existing?['images'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    final existingThumbUrl = existingImages.isNotEmpty ? existingImages.first['url'] as String? : null;
    XFile? pickedImage;
    Uint8List? pickedBytes;
    bool saving = false;

    final saved = await showDialog<bool>(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: Text(existing == null ? 'Thêm sản phẩm mới' : 'Chỉnh sửa sản phẩm'),
          content: Form(
            key: formKey,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextFormField(
                    controller: nameCtrl,
                    maxLength: 160,
                    decoration: const InputDecoration(labelText: 'Tên sản phẩm', counterText: ''),
                    validator: (v) => (v == null || v.trim().length < 2) ? 'Tối thiểu 2 ký tự' : null,
                  ),
                  const SizedBox(height: 8),
                  TextFormField(
                    controller: descCtrl,
                    maxLength: 3000,
                    maxLines: 2,
                    decoration: const InputDecoration(labelText: 'Mô tả sản phẩm', counterText: ''),
                    validator: (v) => (v == null || v.trim().length < 5) ? 'Tối thiểu 5 ký tự' : null,
                  ),
                  const SizedBox(height: 8),
                  TextFormField(
                    controller: priceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Giá bán (VND nguyên)'),
                    validator: (v) {
                      final n = int.tryParse(v?.trim() ?? '');
                      if (n == null || n < 0 || n > 1000000000) return 'Nhập số tiền VND hợp lệ';
                      return null;
                    },
                  ),
                  const SizedBox(height: 8),
                  TextFormField(
                    controller: stockCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'Tồn kho (tùy chọn, bỏ trống = không giới hạn)'),
                    validator: (v) {
                      final t = v?.trim() ?? '';
                      if (t.isEmpty) return null;
                      final n = int.tryParse(t);
                      if (n == null || n < 0 || n > 1000000) return 'Số lượng không hợp lệ';
                      return null;
                    },
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: selectedCat,
                    items: categories
                        .map((c) => DropdownMenuItem(value: c['id'] as String, child: Text(c['name'] as String)))
                        .toList(),
                    onChanged: (v) {
                      if (v != null) selectedCat = v;
                    },
                    decoration: const InputDecoration(labelText: 'Danh mục'),
                  ),
                  const SizedBox(height: 10),
                  if (pickedBytes != null || (existingThumbUrl != null && existingThumbUrl.isNotEmpty)) ...[
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: SizedBox(
                        width: 92,
                        height: 92,
                        child: pickedBytes != null
                            ? Image.memory(pickedBytes!, fit: BoxFit.cover)
                            : Image.network(
                                existingThumbUrl!,
                                fit: BoxFit.cover,
                                errorBuilder: (_, __, ___) => const Icon(Icons.restaurant, color: AppColors.primaryRed),
                              ),
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  OutlinedButton.icon(
                    onPressed: saving
                        ? null
                        : () async {
                            final f = await ImagePicker().pickImage(
                              source: ImageSource.gallery,
                              maxWidth: 1600,
                              imageQuality: 85,
                            );
                            if (f != null) {
                              final bytes = await f.readAsBytes();
                              setDlg(() {
                                pickedImage = f;
                                pickedBytes = bytes;
                              });
                            }
                          },
                    icon: const Icon(Icons.photo_camera_outlined),
                    label: Text(
                      pickedImage != null
                          ? 'Ảnh mới: ${pickedImage!.name}'
                          : existingThumbUrl != null
                              ? 'Đổi ảnh sản phẩm'
                              : 'Chọn ảnh sản phẩm (tùy chọn)',
                    ),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(onPressed: saving ? null : () => Navigator.pop(ctx, false), child: const Text('Hủy')),
            FilledButton(
              onPressed: saving
                  ? null
                  : () async {
                      if (!formKey.currentState!.validate()) return;
                      setDlg(() => saving = true);
                      try {
                        String? imageKey;
                        if (pickedImage != null) {
                          imageKey = await ref.read(apiClientProvider).uploadPickedImage(
                                file: pickedImage!,
                                purpose: 'PRODUCT_IMAGE',
                              );
                        }
                        final stockText = stockCtrl.text.trim();
                        final payload = <String, dynamic>{
                          'name': nameCtrl.text.trim(),
                          'description': descCtrl.text.trim(),
                          'priceVnd': int.parse(priceCtrl.text.trim()),
                          'categoryId': selectedCat,
                          if (stockText.isNotEmpty) 'stockQuantity': int.parse(stockText),
                          if (imageKey != null) 'imageKeys': [imageKey],
                        };

                        if (existing == null) {
                          await ref.read(apiClientProvider).dio.post('/vendor/products', data: payload);
                        } else {
                          await ref
                              .read(apiClientProvider)
                              .dio
                              .patch('/vendor/products/${existing['id']}', data: payload);
                        }
                        if (ctx.mounted) Navigator.pop(ctx, true);
                      } catch (e) {
                        if (ctx.mounted) {
                          setDlg(() => saving = false);
                          ScaffoldMessenger.of(ctx).showSnackBar(
                            SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
                          );
                        }
                      }
                    },
              child: Text(saving ? 'Đang lưu...' : 'Lưu sản phẩm'),
            ),
          ],
        ),
      ),
    );
    nameCtrl.dispose();
    descCtrl.dispose();
    priceCtrl.dispose();
    stockCtrl.dispose();

    if (saved == true && mounted) _reload();
  }

  Future<void> _setAvailability(String productId, String availability) async {
    try {
      await ref.read(apiClientProvider).dio.patch(
        '/vendor/products/$productId/availability',
        data: {'availability': availability},
      );
      if (mounted) _reload();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    }
  }

  Future<void> _deleteProduct(String productId, String productName) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Xác nhận xóa sản phẩm'),
        content: Text('Bạn có chắc muốn xóa "$productName" khỏi sạp hàng không?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Hủy')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Xóa')),
        ],
      ),
    );
    if (confirm != true) return;

    try {
      await ref.read(apiClientProvider).dio.delete('/vendor/products/$productId');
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
    return FutureBuilder<List<dynamic>>(
      future: _loadFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return Scaffold(
            appBar: AppBar(title: const Text('Quản lý sản phẩm')),
            body: const Center(child: CircularProgressIndicator()),
          );
        }
        if (snapshot.hasError) {
          return Scaffold(
            appBar: AppBar(title: const Text('Quản lý sản phẩm')),
            body: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.cloud_off, size: 42, color: AppColors.primaryRed),
                    const SizedBox(height: 10),
                    Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _reload, child: const Text('Thử lại')),
                  ],
                ),
              ),
            ),
          );
        }

        final products = ((snapshot.data?[0].data as Map<String, dynamic>?)?['data'] as List<dynamic>? ?? [])
            .cast<Map<String, dynamic>>();
        final cfg = snapshot.data?[1].data as Map<String, dynamic>? ?? {};
        final maxProducts = cfg['maxProductsPerStall'] as int? ?? AppConfig.maxProductsPerStall;
        final categories = (cfg['categories'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();

        return Scaffold(
          appBar: AppBar(
            title: Text('Sản phẩm (${products.length}/$maxProducts)'),
          ),
          floatingActionButton: categories.isEmpty
              ? null
              : FloatingActionButton.extended(
                  backgroundColor: AppColors.primaryRed,
                  foregroundColor: Colors.white,
                  onPressed: products.length >= maxProducts ? null : () => _showProductDialog(categories),
                  icon: const Icon(Icons.add),
                  label: const Text('Thêm sản phẩm'),
                ),
          body: RefreshIndicator(
            onRefresh: () async => _reload(),
            child: products.isEmpty
                ? ListView(
                    children: const [
                      SizedBox(height: 120),
                      Padding(
                        padding: EdgeInsets.all(24),
                        child: Text(
                          'Chưa có sản phẩm nào trong sạp.\nNhấn "Thêm sản phẩm" để đăng món hàng đầu tiên.',
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  )
                : ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: products.length,
                    itemBuilder: (_, idx) {
                      final p = products[idx];
                      final avail = p['availability'] as String;
                      final isAvailable = avail == 'AVAILABLE';
                      final images = (p['images'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
                      final thumbUrl = images.isNotEmpty ? images.first['url'] as String? : null;

                      return Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          leading: ClipRRect(
                            borderRadius: BorderRadius.circular(10),
                            child: Container(
                              width: 48,
                              height: 48,
                              color: AppColors.secondarySoft,
                              child: thumbUrl != null && thumbUrl.isNotEmpty
                                  ? Image.network(
                                      thumbUrl,
                                      fit: BoxFit.cover,
                                      errorBuilder: (_, __, ___) =>
                                          const Icon(Icons.restaurant, color: AppColors.primaryRed),
                                    )
                                  : const Icon(Icons.restaurant, color: AppColors.primaryRed),
                            ),
                          ),
                          title: Text(p['name'] as String, style: const TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Row(
                              children: [
                                Text(
                                  Formatters.vnd(p['priceVnd'] as int),
                                  style: const TextStyle(
                                      color: AppColors.primaryRed, fontWeight: FontWeight.bold),
                                ),
                                const SizedBox(width: 8),
                                StatusBadge.availability(avail),
                              ],
                            ),
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Switch(
                                value: isAvailable,
                                activeThumbColor: AppColors.activeText,
                                onChanged: (v) =>
                                    _setAvailability(p['id'] as String, v ? 'AVAILABLE' : 'SOLD_OUT'),
                              ),
                              PopupMenuButton<String>(
                                onSelected: (action) {
                                  if (action == 'EDIT') {
                                    _showProductDialog(categories, existing: p);
                                  } else if (action == 'DELETE') {
                                    _deleteProduct(p['id'] as String, p['name'] as String);
                                  } else {
                                    _setAvailability(p['id'] as String, action);
                                  }
                                },
                                itemBuilder: (_) => const [
                                  PopupMenuItem(value: 'EDIT', child: Text('Chỉnh sửa')),
                                  PopupMenuItem(value: 'HIDDEN', child: Text('Ẩn sản phẩm')),
                                  PopupMenuItem(value: 'DELETE', child: Text('Xóa sản phẩm')),
                                ],
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        );
      },
    );
  }
}
