import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../app/app_theme.dart';
import '../../../core/utils/api_error.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/data/auth_repository.dart';
import '../data/marketplace_repository.dart';
import '../data/stall_cart_provider.dart';

class QuantityStepper extends StatelessWidget {
  final int quantity;
  final VoidCallback? onDecrement;
  final VoidCallback? onIncrement;
  final Key? decrementKey;
  final Key? incrementKey;

  const QuantityStepper({
    super.key,
    required this.quantity,
    this.onDecrement,
    this.onIncrement,
    this.decrementKey,
    this.incrementKey,
  });

  @override
  Widget build(BuildContext context) {
    final isSelected = quantity > 0;
    return Container(
      decoration: BoxDecoration(
        color: isSelected ? AppColors.secondarySoft.withValues(alpha: 0.55) : Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: isSelected ? AppColors.primaryRed : AppColors.cardBorder,
          width: isSelected ? 1.4 : 1,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            key: decrementKey,
            tooltip: 'Giảm số lượng',
            onPressed: onDecrement,
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints.tightFor(width: 32, height: 34),
            visualDensity: VisualDensity.compact,
            icon: Icon(
              Icons.remove,
              size: 18,
              color: onDecrement != null ? AppColors.primaryRed : Colors.grey.shade400,
            ),
          ),
          SizedBox(
            width: 26,
            child: Text(
              '$quantity',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 14,
                color: isSelected ? AppColors.primaryRed : AppColors.textPrimary,
              ),
            ),
          ),
          IconButton(
            key: incrementKey,
            tooltip: 'Tăng số lượng',
            onPressed: onIncrement,
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints.tightFor(width: 32, height: 34),
            visualDensity: VisualDensity.compact,
            icon: Icon(
              Icons.add,
              size: 18,
              color: onIncrement != null ? AppColors.primaryRed : Colors.grey.shade400,
            ),
          ),
        ],
      ),
    );
  }
}

class OrderReviewSheet extends ConsumerStatefulWidget {
  final PublicStall stall;
  final UserProfile user;
  final VoidCallback onOrderSuccess;

  const OrderReviewSheet({
    super.key,
    required this.stall,
    required this.user,
    required this.onOrderSuccess,
  });

  @override
  ConsumerState<OrderReviewSheet> createState() => _OrderReviewSheetState();
}

class _OrderReviewSheetState extends ConsumerState<OrderReviewSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _buildingCtrl;
  late final TextEditingController _apartmentCtrl;
  final _noteCtrl = TextEditingController();
  late bool _saveApartment;
  bool _submitting = false;

  bool get _isOwnStall =>
      widget.stall.ownerId != null && widget.stall.ownerId == widget.user.id;

  @override
  void initState() {
    super.initState();
    _buildingCtrl = TextEditingController(text: widget.user.building ?? '');
    _apartmentCtrl = TextEditingController(text: widget.user.apartmentCode ?? '');
    _saveApartment =
        (widget.user.building ?? '').trim().isEmpty && (widget.user.apartmentCode ?? '').trim().isEmpty;
  }

  @override
  void dispose() {
    _buildingCtrl.dispose();
    _apartmentCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _showOwnStallNoticeDialog(String message) async {
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.warning_amber_rounded, color: AppColors.warningText, size: 44),
        title: const Text('Không thể tự đặt đơn hàng'),
        content: Text(message),
        actions: [
          TextButton(
            key: const Key('own_stall_clear_cart_button'),
            onPressed: () {
              Navigator.pop(ctx);
              ref.read(stallCartProvider.notifier).clearStall(widget.stall.id);
              if (mounted) {
                Navigator.pop(context);
              }
            },
            child: const Text('Xóa giỏ tạm', style: TextStyle(color: AppColors.dangerText)),
          ),
          FilledButton(
            key: const Key('own_stall_ack_button'),
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Đã hiểu'),
          ),
        ],
      ),
    );
  }

  Future<void> _showOrderErrorDialog(String message) async {
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.error_outline, color: AppColors.dangerText, size: 42),
        title: const Text('Đặt hàng chưa thành công'),
        content: Text(message),
        actions: [
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Đã hiểu'),
          ),
        ],
      ),
    );
  }

  Future<void> _confirmAndSubmit(List<StallCartItem> cartItems, int totalQty, int totalVnd) async {
    if (cartItems.isEmpty || _submitting) return;
    if (_isOwnStall) {
      await _showOwnStallNoticeDialog(
        'Bạn là chủ sạp "${widget.stall.name}". Bạn không thể tự đặt đơn hàng từ sạp của chính mình.',
      );
      return;
    }
    if (!_formKey.currentState!.validate()) return;

    final building = _buildingCtrl.text.trim();
    final apartment = _apartmentCtrl.text.trim();
    final note = _noteCtrl.text.trim();

    final finalConfirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Xác nhận đặt đơn hàng'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Sạp: ${widget.stall.name}', style: const TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              ...cartItems.map(
                (item) => Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Row(
                    children: [
                      Expanded(child: Text('${item.product.name} ×${item.quantity}')),
                      Text(
                        Formatters.vnd(item.lineTotalVnd),
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ],
                  ),
                ),
              ),
              const Divider(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Tổng ($totalQty món):', style: const TextStyle(fontWeight: FontWeight.bold)),
                  Text(
                    Formatters.vnd(totalVnd),
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 16,
                      color: AppColors.primaryRed,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text('Địa chỉ giao: Căn hộ $apartment · Tòa $building'),
              if (note.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text('Ghi chú: $note', style: const TextStyle(color: AppColors.textSecondary)),
              ],
              const SizedBox(height: 12),
              const Text(
                'Sau khi xác nhận, đơn hàng sẽ được tạo chính thức và gửi thông báo ngay đến sạp hàng.',
                style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Kiểm tra lại'),
          ),
          FilledButton(
            key: const Key('final_confirm_order_button'),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Xác nhận đặt hàng'),
          ),
        ],
      ),
    );

    if (finalConfirmed != true || !mounted) return;

    setState(() => _submitting = true);
    try {
      final orderPayload = cartItems
          .map((item) => {'productId': item.product.id, 'quantity': item.quantity})
          .toList(growable: false);
      final createdOrder = await ref.read(marketplaceRepositoryProvider).placeOrder(
            stallId: widget.stall.id,
            items: orderPayload,
            building: building,
            apartmentCode: apartment,
            note: note,
          );

      if (_saveApartment &&
          (building != (widget.user.building ?? '').trim() ||
              apartment != (widget.user.apartmentCode ?? '').trim())) {
        try {
          await ref.read(authRepositoryProvider).updateApartment(
                building: building,
                apartmentCode: apartment,
              );
          await ref.read(authStateProvider.notifier).refreshProfile();
        } catch (_) {
          // Best-effort profile sync; never block an already created order.
        }
      }

      ref.read(stallCartProvider.notifier).clearStall(widget.stall.id);
      widget.onOrderSuccess();

      if (mounted) {
        Navigator.pop(context, createdOrder);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _submitting = false);
        final errorCode = extractApiErrorCode(e);
        final message = extractApiError(e);
        if (errorCode == 'CANNOT_ORDER_OWN_STALL') {
          await _showOwnStallNoticeDialog(message);
        } else {
          await _showOrderErrorDialog(message);
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final cartState = ref.watch(stallCartProvider);
    final cartItems = cartState.itemsForStall(widget.stall.id);
    final totalQty = cartState.totalQuantityForStall(widget.stall.id);
    final totalVnd = cartState.totalAmountForStall(widget.stall.id);

    return Padding(
      padding: EdgeInsets.fromLTRB(16, 4, 16, MediaQuery.of(context).viewInsets.bottom + 16),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * 0.86),
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Xác nhận thông tin đặt hàng',
                          style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                        ),
                        Text(
                          widget.stall.name,
                          style: const TextStyle(color: AppColors.textSecondary, fontSize: 13),
                        ),
                      ],
                    ),
                  ),
                  if (cartItems.isNotEmpty)
                    TextButton(
                      onPressed: _submitting
                          ? null
                          : () {
                              ref.read(stallCartProvider.notifier).clearStall(widget.stall.id);
                              Navigator.pop(context);
                            },
                      child: const Text('Xóa giỏ', style: TextStyle(color: AppColors.dangerText)),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              if (_isOwnStall)
                Container(
                  key: const Key('own_stall_order_warning'),
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.warningBg,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.secondaryGold),
                  ),
                  child: const Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(Icons.warning_amber_rounded, color: AppColors.warningText, size: 20),
                      SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Đây là sạp của chính bạn. Bạn không thể tự đặt đơn hàng từ sạp của mình.',
                          style: TextStyle(
                            color: AppColors.warningText,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    if (cartItems.isEmpty)
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 24),
                        child: Text(
                          'Giỏ hàng tạm đang trống. Vui lòng chọn món để đặt hàng.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.textSecondary),
                        ),
                      )
                    else
                      ...cartItems.map((item) {
                        final p = item.product;
                        final canInc =
                            (p.stockQuantity == null || item.quantity < p.stockQuantity!) && item.quantity < 999;
                        return Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(p.name, style: const TextStyle(fontWeight: FontWeight.bold)),
                                      const SizedBox(height: 2),
                                      Text(
                                        'Đơn giá: ${Formatters.vnd(p.priceVnd)}',
                                        style: const TextStyle(color: AppColors.textSecondary, fontSize: 12),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        'Thành tiền: ${Formatters.vnd(item.lineTotalVnd)}',
                                        style: const TextStyle(
                                          color: AppColors.primaryRed,
                                          fontWeight: FontWeight.bold,
                                          fontSize: 13,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                QuantityStepper(
                                  quantity: item.quantity,
                                  onDecrement: _submitting
                                      ? null
                                      : () => ref.read(stallCartProvider.notifier).decrement(widget.stall.id, p.id),
                                  onIncrement: _submitting || !canInc
                                      ? null
                                      : () => ref.read(stallCartProvider.notifier).increment(widget.stall.id, p),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                    const SizedBox(height: 8),
                    const Text(
                      'Địa chỉ giao hàng (Tòa nhà & Số căn hộ)',
                      style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                    ),
                    const SizedBox(height: 8),
                    TextFormField(
                      key: const Key('order_building_field'),
                      controller: _buildingCtrl,
                      maxLength: 60,
                      enabled: !_submitting,
                      decoration: const InputDecoration(
                        labelText: 'Tòa nhà / Phân khu *',
                        hintText: 'Ví dụ: Landmark 2, Park 1',
                        counterText: '',
                      ),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Vui lòng nhập tòa nhà' : null,
                    ),
                    const SizedBox(height: 10),
                    TextFormField(
                      key: const Key('order_apartment_field'),
                      controller: _apartmentCtrl,
                      maxLength: 60,
                      enabled: !_submitting,
                      decoration: const InputDecoration(
                        labelText: 'Số căn hộ *',
                        hintText: 'Ví dụ: LM2-18.06',
                        counterText: '',
                      ),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Vui lòng nhập số căn hộ' : null,
                    ),
                    CheckboxListTile(
                      value: _saveApartment,
                      onChanged: _submitting ? null : (v) => setState(() => _saveApartment = v ?? false),
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      controlAffinity: ListTileControlAffinity.leading,
                      title: const Text('Lưu số căn hộ & tòa nhà cho lần đặt sau', style: TextStyle(fontSize: 13)),
                    ),
                    const SizedBox(height: 6),
                    TextFormField(
                      key: const Key('order_note_field'),
                      controller: _noteCtrl,
                      maxLength: 255,
                      enabled: !_submitting,
                      decoration: const InputDecoration(
                        labelText: 'Ghi chú cho sạp (tùy chọn)',
                        hintText: 'Ví dụ: Giao trước 18h, ít đá...',
                        counterText: '',
                      ),
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.secondarySoft,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text('Tổng cộng ($totalQty món)', style: const TextStyle(fontWeight: FontWeight.w700)),
                          Text(
                            Formatters.vnd(totalVnd),
                            style: const TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w900,
                              color: AppColors.primaryRed,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  key: const Key('review_confirm_order_button'),
                  onPressed: cartItems.isEmpty || _submitting
                      ? null
                      : () => _confirmAndSubmit(cartItems, totalQty, totalVnd),
                  icon: const Icon(Icons.check_circle_outline),
                  label: Text(
                    _submitting ? 'Đang tạo đơn hàng...' : 'Đặt Hàng · ${Formatters.vnd(totalVnd)}',
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
