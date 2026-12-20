import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../app/app_theme.dart';
import '../../../core/network/api_client.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/status_badge.dart';
import '../../auth/data/auth_repository.dart';

class VerificationScreen extends ConsumerStatefulWidget {
  const VerificationScreen({super.key});

  @override
  ConsumerState<VerificationScreen> createState() => _VerificationScreenState();
}

class _VerificationScreenState extends ConsumerState<VerificationScreen> {
  final _formKey = GlobalKey<FormState>();
  final _buildingCtrl = TextEditingController();
  final _apartmentCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();

  String? _selectedCommunityId;
  XFile? _pickedDoc;
  bool _submitting = false;
  bool _prefilled = false;
  late Future<List<dynamic>> _loadFuture;

  @override
  void initState() {
    super.initState();
    _loadFuture = _fetchData();
  }

  Future<List<dynamic>> _fetchData() {
    return Future.wait([
      ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/marketplace/config'),
      ref.read(apiClientProvider).dio.get<List<dynamic>>('/verifications/me'),
    ]);
  }

  void _reload() {
    setState(() {
      _loadFuture = _fetchData();
    });
  }

  @override
  void dispose() {
    _buildingCtrl.dispose();
    _apartmentCtrl.dispose();
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickDocument() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 85);
    if (picked != null && mounted) {
      setState(() => _pickedDoc = picked);
    }
  }

  Future<void> _submit(List<Map<String, dynamic>> communities) async {
    if (!_formKey.currentState!.validate()) return;

    final user = ref.read(authStateProvider).value;
    if (user == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vui lòng đăng nhập lại để gửi xác minh.')),
      );
      return;
    }

    if (_pickedDoc == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppColors.dangerText,
          content: Text('Vui lòng chọn ảnh thẻ cư dân / giấy tờ cư trú trước khi gửi.'),
        ),
      );
      return;
    }

    final communityId =
        _selectedCommunityId ?? (communities.isNotEmpty ? communities.first['id'] as String : null);
    if (communityId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Không tìm thấy danh sách khu dân cư. Vui lòng thử tải lại.')),
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      final docKey = await ref.read(apiClientProvider).uploadPickedImage(
            file: _pickedDoc!,
            purpose: 'VERIFICATION_DOC',
          );

      await ref.read(apiClientProvider).dio.post('/verifications', data: {
        'communityId': communityId,
        'building': _buildingCtrl.text.trim(),
        'apartmentCode': _apartmentCtrl.text.trim(),
        'fullName': _nameCtrl.text.trim(),
        'phone': _phoneCtrl.text.trim(),
        'documentKey': docKey,
      });

      await ref.read(authStateProvider.notifier).refreshProfile();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppColors.activeText,
          content: Text('Gửi hồ sơ xác minh thành công! Vui lòng chờ Quản trị viên duyệt.'),
        ),
      );
      setState(() => _pickedDoc = null);
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppColors.dangerText,
          content: Text(extractApiError(e)),
        ),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authStateProvider).value;
    if (!_prefilled && user != null) {
      _prefilled = true;
      _nameCtrl.text = user.fullName;
      if (user.phone != null) _phoneCtrl.text = user.phone!;
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Xác minh cư dân')),
      body: FutureBuilder<List<dynamic>>(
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
                    const Icon(Icons.cloud_off, size: 48, color: AppColors.primaryRed),
                    const SizedBox(height: 12),
                    Text(extractApiError(snapshot.error!), textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _reload, child: const Text('Thử lại')),
                  ],
                ),
              ),
            );
          }

          final configData = snapshot.data?[0].data as Map<String, dynamic>? ?? {};
          final communities = (configData['communities'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
          final submissions = (snapshot.data?[1].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();

          if (_selectedCommunityId == null && communities.isNotEmpty) {
            _selectedCommunityId = communities.first['id'] as String;
          }

          final hasPending = submissions.any((s) => s['status'] == 'PENDING');
          final isApproved = user?.isResidentVerified == true;

          return RefreshIndicator(
            onRefresh: () async => _reload(),
            child: Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.secondarySoft,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.verified_user, color: AppColors.primaryRed),
                            SizedBox(width: 8),
                            Text('Xác minh cư dân tin cậy',
                                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                          ],
                        ),
                        SizedBox(height: 8),
                        Text('1. Nhập thông tin căn hộ đang cư trú.\n'
                            '2. Đính kèm ảnh thẻ cư dân / giấy tờ hợp lệ.\n'
                            '3. Quản trị viên kiểm tra và cấp huy hiệu xác minh.'),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (isApproved)
                    const Card(
                      color: AppColors.activeBg,
                      child: ListTile(
                        leading: Icon(Icons.check_circle, color: AppColors.activeText),
                        title: Text('Tài khoản đã được xác minh cư dân',
                            style: TextStyle(fontWeight: FontWeight.bold, color: AppColors.activeText)),
                        subtitle: Text('Tài khoản của bạn đã có huy hiệu cư dân xác thực.'),
                      ),
                    )
                  else if (hasPending)
                    const Card(
                      color: AppColors.warningBg,
                      child: ListTile(
                        leading: Icon(Icons.hourglass_top, color: AppColors.warningText),
                        title: Text('Hồ sơ đang chờ Quản trị viên duyệt',
                            style: TextStyle(fontWeight: FontWeight.bold, color: AppColors.warningText)),
                        subtitle: Text('Bạn sẽ nhận được thông báo ngay khi hồ sơ được xử lý.'),
                      ),
                    )
                  else ...[
                    if (communities.isNotEmpty)
                      DropdownButtonFormField<String>(
                        initialValue: _selectedCommunityId,
                        items: communities
                            .map((c) => DropdownMenuItem(value: c['id'] as String, child: Text(c['name'] as String)))
                            .toList(),
                        onChanged: (v) => setState(() => _selectedCommunityId = v),
                        decoration: const InputDecoration(
                          labelText: 'Khu dân cư',
                          prefixIcon: Icon(Icons.location_city_outlined),
                        ),
                      ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _buildingCtrl,
                      maxLength: 60,
                      decoration: const InputDecoration(
                        labelText: 'Tòa nhà / Phân khu (vd: Landmark 2)',
                        prefixIcon: Icon(Icons.apartment_outlined),
                        counterText: '',
                      ),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Vui lòng nhập tên tòa nhà' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _apartmentCtrl,
                      maxLength: 60,
                      decoration: const InputDecoration(
                        labelText: 'Mã căn hộ (vd: LM2-18.06)',
                        prefixIcon: Icon(Icons.door_front_door_outlined),
                        counterText: '',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 2) ? 'Mã căn hộ phải có ít nhất 2 ký tự' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _nameCtrl,
                      maxLength: 120,
                      decoration: const InputDecoration(
                        labelText: 'Họ tên cư dân',
                        prefixIcon: Icon(Icons.person_outline),
                        counterText: '',
                      ),
                      validator: (v) => (v == null || v.trim().length < 2) ? 'Họ tên phải có ít nhất 2 ký tự' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _phoneCtrl,
                      maxLength: 20,
                      keyboardType: TextInputType.phone,
                      decoration: const InputDecoration(
                        labelText: 'Số điện thoại liên hệ',
                        prefixIcon: Icon(Icons.phone_outlined),
                        counterText: '',
                      ),
                      validator: (v) =>
                          (v == null || v.trim().length < 9) ? 'Số điện thoại phải có ít nhất 9 chữ số' : null,
                    ),
                    const SizedBox(height: 12),
                    Card(
                      child: ListTile(
                        leading: Icon(
                          _pickedDoc != null ? Icons.image : Icons.upload_file,
                          color: AppColors.primaryRed,
                        ),
                        title: Text(
                          _pickedDoc != null
                              ? 'Đã chọn ảnh: ${_pickedDoc!.name}'
                              : 'Đính kèm ảnh thẻ cư dân / giấy tờ *',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: Text(
                          _pickedDoc != null
                              ? 'Chạm để đổi ảnh khác'
                              : 'Bắt buộc tải ảnh thẻ cư dân rõ nét',
                        ),
                        trailing: TextButton(
                          onPressed: _submitting ? null : _pickDocument,
                          child: Text(_pickedDoc != null ? 'Đổi ảnh' : 'Chọn ảnh'),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    FilledButton.icon(
                      onPressed: _submitting ? null : () => _submit(communities),
                      icon: _submitting
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            )
                          : const Icon(Icons.send_rounded),
                      label: Text(_submitting ? 'Đang tải ảnh & gửi hồ sơ...' : 'Gửi hồ sơ xác minh'),
                    ),
                  ],
                  if (submissions.isNotEmpty) ...[
                    const SizedBox(height: 24),
                    const Text('Lịch sử hồ sơ đã gửi', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                    const SizedBox(height: 8),
                    ...submissions.map((s) {
                      final community = s['community'] as Map<String, dynamic>?;
                      return Card(
                        margin: const EdgeInsets.only(bottom: 8),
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
                                      '${s['building']} · Căn ${s['apartmentCode']}',
                                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                                    ),
                                  ),
                                  StatusBadge.verification(s['status'] as String),
                                ],
                              ),
                              if (community?['name'] != null) ...[
                                const SizedBox(height: 4),
                                Text('${community!['name']}', style: const TextStyle(color: AppColors.textSecondary)),
                              ],
                              const SizedBox(height: 4),
                              Text(
                                'Ngày gửi: ${Formatters.vnDateTime(s['createdAt'] as String?)}',
                                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                              ),
                              if (s['rejectionReason'] != null) ...[
                                const SizedBox(height: 8),
                                Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: AppColors.dangerBg,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    'Lý do từ chối: ${s['rejectionReason']}',
                                    style: const TextStyle(color: AppColors.dangerText),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      );
                    }),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
