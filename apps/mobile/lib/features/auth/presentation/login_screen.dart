import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../app/app_theme.dart';
import '../../../core/config/app_config.dart';
import '../../../core/utils/api_error.dart';
import '../data/auth_repository.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _buildingCtrl = TextEditingController();
  final _apartmentCtrl = TextEditingController();
  bool _isRegister = false;
  bool _obscurePassword = true;
  String? _errorText;

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _emailCtrl.dispose();
    _buildingCtrl.dispose();
    _apartmentCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _errorText = null);

    final notifier = ref.read(authStateProvider.notifier);
    if (_isRegister) {
      await notifier.register(
        fullName: _nameCtrl.text.trim(),
        phone: _phoneCtrl.text.trim(),
        email: _emailCtrl.text.trim(),
        building: _buildingCtrl.text.trim(),
        apartmentCode: _apartmentCtrl.text.trim(),
        password: _passwordCtrl.text,
      );
    } else {
      await notifier.login(_identifierCtrl.text.trim(), _passwordCtrl.text);
    }

    if (!mounted) return;
    final state = ref.read(authStateProvider);
    if (state.hasError) {
      setState(() => _errorText = extractApiError(state.error!));
    } else if (state.value != null) {
      Navigator.of(context).pop(true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final loading = ref.watch(authStateProvider).isLoading;
    return Scaffold(
      appBar: AppBar(title: Text(_isRegister ? 'Đăng ký tài khoản' : 'Đăng nhập')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(colors: [AppColors.primaryRed, AppColors.primaryDark]),
                borderRadius: BorderRadius.circular(18),
              ),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(Icons.storefront, color: AppColors.secondaryGold),
                      SizedBox(width: 8),
                      Text(
                        AppConfig.brandName,
                        style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18),
                      ),
                    ],
                  ),
                  SizedBox(height: 6),
                  Text(
                    'Đăng ký nhanh để nhắn tin đặt hàng hoặc mở sạp kinh doanh ngay.',
                    style: TextStyle(color: Colors.white70, fontSize: 13),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('Đăng nhập'), icon: Icon(Icons.login)),
                ButtonSegment(value: true, label: Text('Đăng ký mới'), icon: Icon(Icons.person_add)),
              ],
              selected: {_isRegister},
              onSelectionChanged: (s) => setState(() {
                _isRegister = s.first;
                _errorText = null;
              }),
            ),
            const SizedBox(height: 16),
            if (_errorText != null) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.dangerBg,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.error_outline, color: AppColors.dangerText),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(_errorText!, style: const TextStyle(color: AppColors.dangerText)),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
            ],
            if (_isRegister) ...[
              TextFormField(
                controller: _nameCtrl,
                decoration: const InputDecoration(
                  labelText: 'Họ và tên *',
                  prefixIcon: Icon(Icons.badge_outlined),
                ),
                validator: (v) => (v == null || v.trim().length < 2) ? 'Vui lòng nhập họ tên' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(
                  labelText: 'Số điện thoại *',
                  prefixIcon: Icon(Icons.phone_outlined),
                ),
                validator: (v) {
                  final hasPhone = v != null && v.trim().isNotEmpty;
                  final hasEmail = _emailCtrl.text.trim().isNotEmpty;
                  if (!hasPhone && !hasEmail) return 'Nhập số điện thoại hoặc email';
                  if (hasPhone && v.trim().length < 9) return 'Số điện thoại tối thiểu 9 chữ số';
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: 'Email (tùy chọn)',
                  prefixIcon: Icon(Icons.email_outlined),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _buildingCtrl,
                      decoration: const InputDecoration(labelText: 'Tòa nhà (tùy chọn)'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextFormField(
                      controller: _apartmentCtrl,
                      decoration: const InputDecoration(labelText: 'Mã căn hộ (tùy chọn)'),
                    ),
                  ),
                ],
              ),
            ] else ...[
              TextFormField(
                controller: _identifierCtrl,
                decoration: const InputDecoration(
                  labelText: 'Số điện thoại hoặc Email',
                  prefixIcon: Icon(Icons.person_outline),
                ),
                validator: (v) => (v == null || v.trim().length < 3) ? 'Vui lòng nhập SĐT hoặc Email' : null,
              ),
            ],
            const SizedBox(height: 12),
            TextFormField(
              controller: _passwordCtrl,
              obscureText: _obscurePassword,
              decoration: InputDecoration(
                labelText: 'Mật khẩu (tối thiểu 8 ký tự)',
                prefixIcon: const Icon(Icons.lock_outline),
                suffixIcon: IconButton(
                  icon: Icon(_obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                  onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                ),
              ),
              validator: (v) => (v == null || v.length < 8) ? 'Mật khẩu phải có ít nhất 8 ký tự' : null,
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: loading ? null : _submit,
              child: loading
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(_isRegister ? 'Tạo tài khoản ngay' : 'Đăng nhập'),
            ),
          ],
        ),
      ),
    );
  }
}
