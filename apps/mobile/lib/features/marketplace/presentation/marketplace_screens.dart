import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../app/app_theme.dart';
import '../../../core/config/app_config.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/presentation/login_screen.dart';
import '../../chat/data/chat_repository.dart';
import '../../chat/presentation/chat_screens.dart';
import '../../orders_crm/presentation/vendor_orders_crm_screen.dart';
import '../../payments/presentation/payments_screen.dart';
import '../data/marketplace_repository.dart';
import '../data/stall_cart_provider.dart';
import 'stall_order_widgets.dart';

class MarketplaceHomeTab extends ConsumerStatefulWidget {
  const MarketplaceHomeTab({super.key});

  @override
  ConsumerState<MarketplaceHomeTab> createState() => _MarketplaceHomeTabState();
}

class _MarketplaceHomeTabState extends ConsumerState<MarketplaceHomeTab> {
  final _searchCtrl = TextEditingController();
  Timer? _debounce;
  String _query = '';
  String? _selectedCommunityId;
  String? _selectedCategoryId;
  late Future<List<PublicStall>> _stallsFuture;

  @override
  void initState() {
    super.initState();
    _stallsFuture = _fetchStalls();
  }

  Future<List<PublicStall>> _fetchStalls() {
    return ref.read(marketplaceRepositoryProvider).listStalls(
          query: _query,
          communityId: _selectedCommunityId,
          categoryId: _selectedCategoryId,
        );
  }

  void _reloadStalls() {
    setState(() {
      _stallsFuture = _fetchStalls();
    });
  }

  void _onSearchChanged(String val) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 380), () {
      if (!mounted) return;
      _query = val.trim();
      _reloadStalls();
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final configAsync = ref.watch(marketplaceConfigProvider);
    final config = configAsync.valueOrNull ?? {};
    final activeCount = config['activeStallCount'] ?? 0;
    final maxStalls = config['maxActiveStalls'] ?? AppConfig.initialMaxStalls;
    final maxProducts = config['maxProductsPerStall'] ?? AppConfig.maxProductsPerStall;
    final totalCapacity = (maxStalls as int) * (maxProducts as int);
    final communities = (config['communities'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    final categories = (config['categories'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();

    return FutureBuilder<List<PublicStall>>(
      future: _stallsFuture,
      builder: (context, snapshot) {
        final stalls = snapshot.data ?? const <PublicStall>[];
        final featuredStalls = stalls.where((s) => s.isFeatured).toList();
        final regularStalls = stalls.where((s) => !s.isFeatured).toList();

        return RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(marketplaceConfigProvider);
            _reloadStalls();
          },
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [AppColors.primaryRed, AppColors.primaryDark],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'CHỢ CƯ DÂN THÂN THIỆN',
                      style: TextStyle(
                        color: AppColors.secondaryGold,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.0,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Mua sắm dễ dàng – Kết nối hàng xóm tin cậy',
                      style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 6),
                    const Text(AppConfig.tagline, style: TextStyle(color: Colors.white70, fontSize: 13)),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.secondaryGold,
                        foregroundColor: AppColors.primaryDark,
                        minimumSize: const Size(0, 38),
                      ),
                      onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => const RentalPackagesAndPaymentsScreen()),
                      ),
                      icon: const Icon(Icons.storefront, size: 18),
                      label: const Text('Đăng ký mở sạp (4 gói thuê)'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _searchCtrl,
                onChanged: _onSearchChanged,
                decoration: InputDecoration(
                  hintText: 'Tìm tên sạp hàng hoặc sản phẩm...',
                  prefixIcon: const Icon(Icons.search),
                  suffixIcon: _searchCtrl.text.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.clear),
                          onPressed: () {
                            _debounce?.cancel();
                            _searchCtrl.clear();
                            _query = '';
                            _reloadStalls();
                          },
                        )
                      : null,
                ),
              ),
              if (communities.isNotEmpty) ...[
                const SizedBox(height: 10),
                SizedBox(
                  height: 36,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: const Text('Tất cả khu'),
                          selected: _selectedCommunityId == null,
                          onSelected: (_) {
                            _selectedCommunityId = null;
                            _reloadStalls();
                          },
                        ),
                      ),
                      ...communities.map((c) {
                        final id = c['id'] as String;
                        return Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(c['code'] as String? ?? c['name'] as String),
                            selected: _selectedCommunityId == id,
                            onSelected: (_) {
                              _selectedCommunityId = id;
                              _reloadStalls();
                            },
                          ),
                        );
                      }),
                    ],
                  ),
                ),
              ],
              if (categories.isNotEmpty) ...[
                const SizedBox(height: 8),
                SizedBox(
                  height: 36,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: const Text('Mọi danh mục'),
                          selected: _selectedCategoryId == null,
                          onSelected: (_) {
                            _selectedCategoryId = null;
                            _reloadStalls();
                          },
                        ),
                      ),
                      ...categories.map((c) {
                        final id = c['id'] as String;
                        return Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: ChoiceChip(
                            label: Text(c['name'] as String),
                            selected: _selectedCategoryId == id,
                            onSelected: (_) {
                              _selectedCategoryId = id;
                              _reloadStalls();
                            },
                          ),
                        );
                      }),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 14),
              Row(
                children: [
                  _StatBox(value: '$activeCount / $maxStalls', label: 'Sạp đang mở'),
                  const SizedBox(width: 12),
                  _StatBox(
                    value: Formatters.vnd(totalCapacity).replaceAll(' ₫', ''),
                    label: 'Sức chứa sản phẩm',
                  ),
                ],
              ),
              if (featuredStalls.isNotEmpty) ...[
                const SizedBox(height: 20),
                const Row(
                  children: [
                    Icon(Icons.local_fire_department, color: AppColors.primaryRed),
                    SizedBox(width: 6),
                    Text('Sạp Nổi Bật (Đẩy Top)', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  ],
                ),
                const SizedBox(height: 10),
                ...featuredStalls.map((s) => _StallCard(stall: s, highlighted: true, maxProducts: maxProducts)),
              ],
              const SizedBox(height: 20),
              const Text('Sạp đang hoạt động', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 10),
              if (snapshot.hasError)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      children: [
                        const Icon(Icons.wifi_off, size: 36, color: AppColors.primaryRed),
                        const SizedBox(height: 8),
                        Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                        const SizedBox(height: 10),
                        OutlinedButton(onPressed: _reloadStalls, child: const Text('Thử tải lại')),
                      ],
                    ),
                  ),
                )
              else if (snapshot.connectionState == ConnectionState.waiting && stalls.isEmpty)
                const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
              else if (stalls.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(20),
                    child: Text(
                      'Chưa có sạp hàng đang hoạt động phù hợp.',
                      textAlign: TextAlign.center,
                    ),
                  ),
                )
              else
                ...regularStalls.map((s) => _StallCard(stall: s, maxProducts: maxProducts)),
            ],
          ),
        );
      },
    );
  }
}

class _StatBox extends StatelessWidget {
  final String value;
  final String label;
  const _StatBox({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: AppColors.secondarySoft, borderRadius: BorderRadius.circular(14)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              value,
              style: const TextStyle(color: AppColors.primaryRed, fontSize: 21, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 2),
            Text(label, style: const TextStyle(color: Colors.brown, fontSize: 13)),
          ],
        ),
      ),
    );
  }
}

class _StallAvatar extends StatelessWidget {
  final String? url;
  final double size;
  const _StallAvatar({this.url, this.size = 54});

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: Container(
        width: size,
        height: size,
        color: AppColors.secondarySoft,
        child: url != null && url!.isNotEmpty
            ? Image.network(
                url!,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const Icon(Icons.storefront, color: AppColors.primaryRed, size: 28),
              )
            : const Icon(Icons.storefront, color: AppColors.primaryRed, size: 28),
      ),
    );
  }
}

class _ProductThumb extends StatelessWidget {
  final String? url;
  final double size;
  const _ProductThumb({this.url, this.size = 54});

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(10),
      child: Container(
        width: size,
        height: size,
        color: AppColors.secondarySoft,
        child: url != null && url!.isNotEmpty
            ? Image.network(
                url!,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => const Icon(Icons.restaurant, color: AppColors.primaryRed, size: 24),
              )
            : const Icon(Icons.restaurant, color: AppColors.primaryRed, size: 24),
      ),
    );
  }
}

class _StallCard extends StatelessWidget {
  final PublicStall stall;
  final bool highlighted;
  final int maxProducts;
  const _StallCard({required this.stall, this.highlighted = false, this.maxProducts = 100});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(
          color: highlighted ? AppColors.secondaryGold : AppColors.cardBorder,
          width: highlighted ? 2 : 1,
        ),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => StallDetailScreen(stall: stall))),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              _StallAvatar(url: stall.avatarUrl),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(stall.name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                        ),
                        if (stall.isFeatured)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(
                              color: AppColors.secondaryGold,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Text('Nổi bật',
                                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
                          ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${stall.ownerName} · ${stall.communityName}',
                      style: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${stall.productCount}/$maxProducts sản phẩm${stall.openingHours != null ? ' · ${stall.openingHours}' : ''}',
                      style: const TextStyle(color: AppColors.primaryRed, fontWeight: FontWeight.w600, fontSize: 12),
                    ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: AppColors.textSecondary),
            ],
          ),
        ),
      ),
    );
  }
}

class StallDetailScreen extends ConsumerStatefulWidget {
  final PublicStall stall;
  const StallDetailScreen({super.key, required this.stall});

  @override
  ConsumerState<StallDetailScreen> createState() => _StallDetailScreenState();
}

class _StallDetailScreenState extends ConsumerState<StallDetailScreen> {
  String? _availabilityFilter;
  late Future<List<PublicProduct>> _productsFuture;

  @override
  void initState() {
    super.initState();
    _productsFuture = _fetchProducts();
  }

  Future<List<PublicProduct>> _fetchProducts() async {
    final products = await ref.read(marketplaceRepositoryProvider).listStallProducts(
          widget.stall.id,
          availability: _availabilityFilter,
        );
    if (mounted && _availabilityFilter == null) {
      ref.read(stallCartProvider.notifier).syncProducts(widget.stall.id, products);
    }
    return products;
  }

  void _reloadProducts() {
    setState(() {
      _productsFuture = _fetchProducts();
    });
  }

  Future<void> _callVendor(String phone) async {
    final uri = Uri.parse('tel:$phone');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  Future<UserProfile?> _ensureLoggedIn() async {
    final state = ref.read(authStateProvider);
    final current = state.isLoading ? await ref.read(authStateProvider.future) : state.value;
    if (current != null) return current;
    if (!mounted) return null;
    final loggedIn = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
    if (loggedIn != true || !mounted) return null;
    return ref.read(authStateProvider).value;
  }

  Future<Map<String, dynamic>?> _ensureChatOpened() async {
    final user = await _ensureLoggedIn();
    if (user == null || !mounted) return null;
    try {
      return await ref.read(chatRepositoryProvider).openConversation(widget.stall.id);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(extractApiError(e))));
      }
      return null;
    }
  }

  Future<void> _openChat() async {
    final conv = await _ensureChatOpened();
    if (conv != null && mounted) {
      await Navigator.push(context, MaterialPageRoute(builder: (_) => ChatDetailScreen(conversation: conv)));
    }
  }

  Future<void> _openOrderReview() async {
    final user = await _ensureLoggedIn();
    if (user == null || !mounted) return;

    final createdOrder = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => OrderReviewSheet(
        stall: widget.stall,
        user: user,
        onOrderSuccess: _reloadProducts,
      ),
    );

    if (createdOrder == null || !mounted) return;

    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.check_circle, color: AppColors.activeText, size: 48),
        title: const Text('Đặt hàng thành công!'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Mã đơn: ${createdOrder['orderCode'] ?? ''}',
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
            ),
            const SizedBox(height: 6),
            Text(
              'Tổng tiền: ${Formatters.vnd((createdOrder['totalAmountVnd'] as num?)?.toInt() ?? 0)}',
              style: const TextStyle(color: AppColors.primaryRed, fontWeight: FontWeight.bold),
            ),
            if ((createdOrder['deliveryAddress'] as String?)?.isNotEmpty == true) ...[
              const SizedBox(height: 6),
              Text('Giao tới: ${createdOrder['deliveryAddress']}'),
            ],
            const SizedBox(height: 10),
            Text(
              'Đơn hàng đã được tạo chính thức và gửi thông báo đến sạp "${widget.stall.name}".',
              style: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Đóng'),
          ),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              Navigator.push(context, MaterialPageRoute(builder: (_) => const BuyerOrdersScreen()));
            },
            child: const Text('Xem đơn của tôi'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.stall;
    final cartState = ref.watch(stallCartProvider);
    final cartItems = cartState.itemsForStall(s.id);
    final totalQty = cartState.totalQuantityForStall(s.id);
    final totalVnd = cartState.totalAmountForStall(s.id);

    return Scaffold(
      appBar: AppBar(title: Text(s.name)),
      bottomNavigationBar: SafeArea(
        child: Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: AppColors.cardBorder)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
          child: cartItems.isEmpty
              ? FilledButton.icon(
                  onPressed: _openChat,
                  icon: const Icon(Icons.chat),
                  label: const Text('Nhắn tin đặt hàng ngay'),
                )
              : Row(
                  children: [
                    IconButton.outlined(
                      tooltip: 'Nhắn tin với sạp',
                      onPressed: _openChat,
                      style: IconButton.styleFrom(
                        foregroundColor: AppColors.primaryRed,
                        side: const BorderSide(color: AppColors.primaryRed),
                        minimumSize: const Size(48, 48),
                      ),
                      icon: const Icon(Icons.chat_outlined),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Giỏ tạm ($totalQty món)',
                            style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                          ),
                          Text(
                            Formatters.vnd(totalVnd),
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                              color: AppColors.primaryRed,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 10),
                    FilledButton.icon(
                      key: const Key('place_order_button'),
                      onPressed: _openOrderReview,
                      icon: const Icon(Icons.shopping_bag_outlined, size: 18),
                      label: const Text('Đặt Hàng'),
                    ),
                  ],
                ),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: () async => _reloadProducts(),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (s.coverUrl != null && s.coverUrl!.isNotEmpty) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(16),
                child: Image.network(
                  s.coverUrl!,
                  height: 150,
                  width: double.infinity,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                ),
              ),
              const SizedBox(height: 12),
            ],
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        _StallAvatar(url: s.avatarUrl, size: 48),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(s.ownerName, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
                              Text('${s.communityName} · ${s.productCount} sản phẩm',
                                  style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                            ],
                          ),
                        ),
                      ],
                    ),
                    if (s.openingHours != null && s.openingHours!.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text('🕒 Giờ mở cửa: ${s.openingHours}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    ],
                    const SizedBox(height: 8),
                    Text(s.description),
                    if (s.publicPhone != null && s.publicPhone!.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: () => _callVendor(s.publicPhone!),
                        icon: const Icon(Icons.phone),
                        label: Text('Gọi điện: ${s.publicPhone}'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Tất cả'),
                  selected: _availabilityFilter == null,
                  onSelected: (_) {
                    _availabilityFilter = null;
                    _reloadProducts();
                  },
                ),
                ChoiceChip(
                  label: const Text('Còn hàng'),
                  selected: _availabilityFilter == 'AVAILABLE',
                  onSelected: (_) {
                    _availabilityFilter = 'AVAILABLE';
                    _reloadProducts();
                  },
                ),
                ChoiceChip(
                  label: const Text('Bán hết'),
                  selected: _availabilityFilter == 'SOLD_OUT',
                  onSelected: (_) {
                    _availabilityFilter = 'SOLD_OUT';
                    _reloadProducts();
                  },
                ),
              ],
            ),
            const SizedBox(height: 12),
            FutureBuilder<List<PublicProduct>>(
              future: _productsFuture,
              builder: (context, snapshot) {
                if (snapshot.connectionState == ConnectionState.waiting) {
                  return const Center(child: Padding(padding: EdgeInsets.all(20), child: CircularProgressIndicator()));
                }
                if (snapshot.hasError) {
                  return Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                          const SizedBox(height: 8),
                          OutlinedButton(onPressed: _reloadProducts, child: const Text('Thử lại')),
                        ],
                      ),
                    ),
                  );
                }
                final products = snapshot.data ?? [];
                if (products.isEmpty) {
                  return const Card(
                    child: Padding(
                      padding: EdgeInsets.all(20),
                      child: Text('Chưa có sản phẩm phù hợp.', textAlign: TextAlign.center),
                    ),
                  );
                }
                return Column(
                  children: products.map((p) {
                    final isAvailable = p.availability == 'AVAILABLE';
                    final thumb = p.imageUrls.isNotEmpty ? p.imageUrls.first : null;
                    final qty = cartState.quantityOf(s.id, p.id);
                    final canIncrement = isAvailable &&
                        (p.stockQuantity == null || qty < p.stockQuantity!) &&
                        qty < StallCartNotifier.maxQuantityPerItem;

                    return Opacity(
                      opacity: isAvailable ? 1.0 : 0.55,
                      child: Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                          side: BorderSide(
                            color: qty > 0 ? AppColors.primaryRed : AppColors.cardBorder,
                            width: qty > 0 ? 1.5 : 1,
                          ),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          child: Row(
                            children: [
                              _ProductThumb(url: thumb, size: 56),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(p.name, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                                    const SizedBox(height: 4),
                                    Wrap(
                                      spacing: 6,
                                      runSpacing: 4,
                                      crossAxisAlignment: WrapCrossAlignment.center,
                                      children: [
                                        Text(
                                          Formatters.vnd(p.priceVnd),
                                          style: const TextStyle(
                                            color: AppColors.primaryRed,
                                            fontWeight: FontWeight.bold,
                                          ),
                                        ),
                                        StatusBadge.availability(p.availability),
                                        if (isAvailable && p.stockQuantity != null)
                                          Text(
                                            'Còn ${p.stockQuantity}',
                                            style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
                                          ),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              if (isAvailable)
                                QuantityStepper(
                                  quantity: qty,
                                  decrementKey: Key('qty_dec_${p.id}'),
                                  incrementKey: Key('qty_inc_${p.id}'),
                                  onDecrement: qty > 0
                                      ? () => ref.read(stallCartProvider.notifier).decrement(s.id, p.id)
                                      : null,
                                  onIncrement: canIncrement
                                      ? () => ref.read(stallCartProvider.notifier).increment(s.id, p)
                                      : null,
                                )
                              else
                                FilledButton(
                                  style: FilledButton.styleFrom(
                                    minimumSize: const Size(0, 36),
                                    padding: const EdgeInsets.symmetric(horizontal: 12),
                                  ),
                                  onPressed: null,
                                  child: const Text('Hết hàng'),
                                ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class ProductSearchTab extends ConsumerStatefulWidget {
  const ProductSearchTab({super.key});

  @override
  ConsumerState<ProductSearchTab> createState() => _ProductSearchTabState();
}

class _ProductSearchTabState extends ConsumerState<ProductSearchTab> {
  final _ctrl = TextEditingController();
  Timer? _debounce;
  String _query = '';
  String? _availability;
  late Future<List<PublicProduct>> _searchFuture;

  @override
  void initState() {
    super.initState();
    _searchFuture = _fetchSearch();
  }

  Future<List<PublicProduct>> _fetchSearch() {
    return ref.read(marketplaceRepositoryProvider).searchProducts(
          query: _query,
          availability: _availability,
        );
  }

  void _reloadSearch() {
    setState(() {
      _searchFuture = _fetchSearch();
    });
  }

  void _onChanged(String v) {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 380), () {
      if (!mounted) return;
      _query = v.trim();
      _reloadSearch();
    });
  }

  Future<void> _openStallForProduct(PublicProduct p) async {
    try {
      final stall = await ref.read(marketplaceRepositoryProvider).getStall(p.stallId);
      if (mounted) {
        await Navigator.push(context, MaterialPageRoute(builder: (_) => StallDetailScreen(stall: stall)));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(backgroundColor: AppColors.dangerText, content: Text(extractApiError(e))),
        );
      }
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: () async => _reloadSearch(),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('Tìm kiếm sản phẩm', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
          const SizedBox(height: 12),
          TextField(
            controller: _ctrl,
            onChanged: _onChanged,
            decoration: InputDecoration(
              hintText: 'Nhập tên sản phẩm (vd: xoài, bánh, rau)...',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: _ctrl.text.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.clear),
                      onPressed: () {
                        _debounce?.cancel();
                        _ctrl.clear();
                        _query = '';
                        _reloadSearch();
                      },
                    )
                  : null,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            children: [
              ChoiceChip(
                label: const Text('Tất cả'),
                selected: _availability == null,
                onSelected: (_) {
                  _availability = null;
                  _reloadSearch();
                },
              ),
              ChoiceChip(
                label: const Text('Còn hàng'),
                selected: _availability == 'AVAILABLE',
                onSelected: (_) {
                  _availability = 'AVAILABLE';
                  _reloadSearch();
                },
              ),
              ChoiceChip(
                label: const Text('Bán hết'),
                selected: _availability == 'SOLD_OUT',
                onSelected: (_) {
                  _availability = 'SOLD_OUT';
                  _reloadSearch();
                },
              ),
            ],
          ),
          const SizedBox(height: 12),
          FutureBuilder<List<PublicProduct>>(
            future: _searchFuture,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: Padding(padding: EdgeInsets.all(20), child: CircularProgressIndicator()));
              }
              if (snapshot.hasError) {
                return Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      children: [
                        Text(extractApiError(snapshot.error!)),
                        const SizedBox(height: 8),
                        OutlinedButton(onPressed: _reloadSearch, child: const Text('Thử lại')),
                      ],
                    ),
                  ),
                );
              }
              final items = snapshot.data ?? [];
              if (items.isEmpty) {
                return const Card(
                  child: Padding(
                    padding: EdgeInsets.all(20),
                    child: Text('Không tìm thấy sản phẩm phù hợp.', textAlign: TextAlign.center),
                  ),
                );
              }
              return Column(
                children: items.map((p) {
                  final thumb = p.imageUrls.isNotEmpty ? p.imageUrls.first : null;
                  return Opacity(
                    opacity: p.availability == 'AVAILABLE' ? 1.0 : 0.6,
                    child: Card(
                      margin: const EdgeInsets.only(bottom: 8),
                      child: ListTile(
                        leading: _ProductThumb(url: thumb, size: 50),
                        title: Text(p.name, style: const TextStyle(fontWeight: FontWeight.bold)),
                        subtitle: Text(
                          '${Formatters.vnd(p.priceVnd)} · ${p.stallName ?? ''}',
                          style: const TextStyle(color: AppColors.primaryRed, fontWeight: FontWeight.w600),
                        ),
                        trailing: StatusBadge.availability(p.availability),
                        onTap: () => _openStallForProduct(p),
                      ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}
