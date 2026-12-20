import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'app/app_navigation.dart';
import 'app/app_theme.dart';
import 'core/config/app_config.dart';
import 'core/utils/api_error.dart';
import 'core/widgets/status_badge.dart';
import 'features/auth/data/auth_repository.dart';
import 'features/auth/presentation/login_screen.dart';
import 'features/chat/presentation/chat_screens.dart';
import 'features/marketplace/presentation/marketplace_screens.dart';
import 'features/notifications/presentation/notifications_screen.dart';
import 'features/orders_crm/presentation/vendor_orders_crm_screen.dart';
import 'features/support/presentation/support_center_screen.dart';
import 'features/vendor_stall/presentation/vendor_stall_screen.dart';
import 'features/verification/presentation/verification_screen.dart';

void main() {
  runApp(const ProviderScope(child: ChoVinhomesApp()));
}

class ChoVinhomesApp extends StatelessWidget {
  const ChoVinhomesApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: AppConfig.brandName,
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      home: const MainShell(),
    );
  }
}

class MainShell extends ConsumerStatefulWidget {
  const MainShell({super.key});

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

class _MainShellState extends ConsumerState<MainShell> {
  @override
  Widget build(BuildContext context) {
    final tab = ref.watch(mainTabIndexProvider);
    final unreadCount = ref.watch(unreadNotificationCountProvider).valueOrNull ?? 0;
    return Scaffold(
      appBar: AppBar(
        title: const Row(
          children: [
            Icon(Icons.storefront, color: AppColors.secondaryGold),
            SizedBox(width: 9),
            Text(AppConfig.brandName, style: TextStyle(fontWeight: FontWeight.w900)),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Trung tâm hỗ trợ',
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => const SupportCenterScreen()),
            ),
            icon: const Icon(Icons.support_agent),
          ),
          IconButton(
            tooltip: 'Thông báo',
            onPressed: () async {
              await Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const NotificationsScreen()),
              );
              ref.invalidate(unreadNotificationCountProvider);
            },
            icon: Badge(
              isLabelVisible: unreadCount > 0,
              backgroundColor: AppColors.secondaryGold,
              textColor: AppColors.primaryDark,
              label: Text(unreadCount > 99 ? '99+' : '$unreadCount'),
              child: const Icon(Icons.notifications_none),
            ),
          ),
        ],
      ),
      body: IndexedStack(
        index: tab,
        children: const [
          MarketplaceHomeTab(),
          ProductSearchTab(),
          ChatListTab(),
          VendorManagementTab(),
          AccountTab(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (v) => ref.read(mainTabIndexProvider.notifier).state = v,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Trang chủ'),
          NavigationDestination(icon: Icon(Icons.search), label: 'Tìm kiếm'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble), label: 'Tin nhắn'),
          NavigationDestination(icon: Icon(Icons.store_outlined), selectedIcon: Icon(Icons.store), label: 'Quản lý sạp'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Tài khoản'),
        ],
      ),
    );
  }
}

class AccountTab extends ConsumerWidget {
  const AccountTab({super.key});

  Future<void> _editApartment(BuildContext context, WidgetRef ref, UserProfile user) async {
    final saved = await showDialog<bool>(
      context: context,
      builder: (_) => _EditApartmentDialog(
        initialBuilding: user.building,
        initialApartmentCode: user.apartmentCode,
      ),
    );

    if (saved == true && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Đã cập nhật thông tin căn hộ.')),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authStateProvider).value;

    if (user == null) {
      return ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const SizedBox(height: 40),
          const CircleAvatar(
            radius: 36,
            backgroundColor: AppColors.secondarySoft,
            child: Icon(Icons.person_outline, size: 40, color: AppColors.primaryRed),
          ),
          const SizedBox(height: 14),
          const Text('Chào mừng đến ${AppConfig.brandName}',
              textAlign: TextAlign.center, style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          const SizedBox(height: 6),
          const Text('Đăng nhập để nhắn tin đặt hàng, theo dõi đơn và mở sạp kinh doanh.',
              textAlign: TextAlign.center, style: TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen())),
            child: const Text('Đăng nhập / Đăng ký cư dân'),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SupportCenterScreen())),
            icon: const Icon(Icons.support_agent),
            label: const Text('Trung tâm hỗ trợ'),
          ),
        ],
      );
    }

    final apartmentSummary = [user.building, user.apartmentCode]
        .where((s) => s != null && s.trim().isNotEmpty)
        .map((s) => s!.trim())
        .join(' · ');

    return RefreshIndicator(
      onRefresh: () => ref.read(authStateProvider.notifier).refreshProfile(),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  const CircleAvatar(
                    radius: 28,
                    backgroundColor: AppColors.secondarySoft,
                    child: Icon(Icons.person, color: AppColors.primaryRed, size: 30),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(user.fullName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17)),
                        const SizedBox(height: 2),
                        Text(user.phone ?? user.email ?? '',
                            style: const TextStyle(color: AppColors.textSecondary)),
                        if (apartmentSummary.isNotEmpty)
                          Text(
                            'Căn hộ: $apartmentSummary',
                            style: const TextStyle(color: AppColors.textSecondary, fontSize: 12),
                          ),
                        const SizedBox(height: 6),
                        if (user.isResidentVerified) StatusBadge.verification('APPROVED'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: const Icon(Icons.apartment, color: AppColors.primaryRed),
              title: const Text('Số căn hộ / Tòa nhà giao hàng', style: TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text(apartmentSummary.isNotEmpty ? apartmentSummary : 'Chưa cập nhật'),
              trailing: const Icon(Icons.edit_outlined),
              onTap: () => _editApartment(context, ref, user),
            ),
          ),
          const SizedBox(height: 8),
          Card(
            child: ListTile(
              leading: const Icon(Icons.shopping_bag_outlined, color: AppColors.primaryRed),
              title: const Text('Đơn hàng đã đặt của tôi', style: TextStyle(fontWeight: FontWeight.w600)),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const BuyerOrdersScreen())),
            ),
          ),
          const SizedBox(height: 8),
          Card(
            child: ListTile(
              leading: const Icon(Icons.verified_user, color: AppColors.primaryRed),
              title: const Text('Xác minh cư dân (tùy chọn)', style: TextStyle(fontWeight: FontWeight.w600)),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const VerificationScreen())),
            ),
          ),
          const SizedBox(height: 8),
          Card(
            child: ListTile(
              leading: const Icon(Icons.support_agent, color: AppColors.primaryRed),
              title: const Text('Trung tâm hỗ trợ (Zalo / Facebook / Hotline)',
                  style: TextStyle(fontWeight: FontWeight.w600)),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SupportCenterScreen())),
            ),
          ),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            onPressed: () => ref.read(authStateProvider.notifier).logout(),
            icon: const Icon(Icons.logout),
            label: const Text('Đăng xuất'),
          ),
        ],
      ),
    );
  }
}

class _EditApartmentDialog extends ConsumerStatefulWidget {
  final String? initialBuilding;
  final String? initialApartmentCode;

  const _EditApartmentDialog({
    this.initialBuilding,
    this.initialApartmentCode,
  });

  @override
  ConsumerState<_EditApartmentDialog> createState() => _EditApartmentDialogState();
}

class _EditApartmentDialogState extends ConsumerState<_EditApartmentDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _buildingCtrl;
  late final TextEditingController _apartmentCtrl;
  bool _saving = false;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _buildingCtrl = TextEditingController(text: widget.initialBuilding ?? '');
    _apartmentCtrl = TextEditingController(text: widget.initialApartmentCode ?? '');
  }

  @override
  void dispose() {
    _buildingCtrl.dispose();
    _apartmentCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_saving) return;
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _saving = true;
      _errorText = null;
    });
    try {
      final updatedUser = await ref.read(authRepositoryProvider).updateApartment(
            building: _buildingCtrl.text.trim(),
            apartmentCode: _apartmentCtrl.text.trim(),
          );
      ref.read(authStateProvider.notifier).setProfile(updatedUser);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _errorText = extractApiError(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Cập nhật căn hộ giao hàng'),
      content: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextFormField(
                key: const Key('edit_apartment_building_field'),
                controller: _buildingCtrl,
                maxLength: 60,
                enabled: !_saving,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'Tòa nhà / Phân khu',
                  hintText: 'Ví dụ: Landmark 2, Park 1',
                  counterText: '',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'Vui lòng nhập tòa nhà / phân khu' : null,
              ),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('edit_apartment_code_field'),
                controller: _apartmentCtrl,
                maxLength: 60,
                enabled: !_saving,
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
                decoration: const InputDecoration(
                  labelText: 'Mã căn hộ',
                  hintText: 'Ví dụ: LM2-18.06',
                  counterText: '',
                ),
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? 'Vui lòng nhập mã căn hộ' : null,
              ),
              if (_errorText != null) ...[
                const SizedBox(height: 10),
                Text(
                  _errorText!,
                  style: const TextStyle(color: AppColors.dangerText, fontSize: 12),
                ),
              ],
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: _saving ? null : () => Navigator.pop(context, false),
          child: const Text('Hủy'),
        ),
        FilledButton(
          onPressed: _saving ? null : _submit,
          child: Text(_saving ? 'Đang lưu...' : 'Lưu'),
        ),
      ],
    );
  }
}
