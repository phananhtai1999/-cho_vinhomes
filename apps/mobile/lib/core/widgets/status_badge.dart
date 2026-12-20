import 'package:flutter/material.dart';
import '../../app/app_theme.dart';

class StatusBadge extends StatelessWidget {
  final String label;
  final Color bgColor;
  final Color textColor;

  const StatusBadge({
    super.key,
    required this.label,
    required this.bgColor,
    required this.textColor,
  });

  factory StatusBadge.stall(String status) {
    switch (status) {
      case 'ACTIVE':
        return const StatusBadge(label: 'Đang hoạt động', bgColor: AppColors.activeBg, textColor: AppColors.activeText);
      case 'EXPIRING':
        return const StatusBadge(label: 'Sắp hết hạn', bgColor: AppColors.warningBg, textColor: AppColors.warningText);
      case 'PENDING_PAYMENT':
        return const StatusBadge(label: 'Chờ thanh toán', bgColor: AppColors.warningBg, textColor: AppColors.warningText);
      case 'PENDING_APPROVAL':
        return const StatusBadge(label: 'Chờ Admin duyệt', bgColor: AppColors.warningBg, textColor: AppColors.warningText);
      case 'EXPIRED':
        return const StatusBadge(label: 'Đã hết hạn', bgColor: AppColors.dangerBg, textColor: AppColors.dangerText);
      case 'SUSPENDED':
        return const StatusBadge(label: 'Đang tạm khóa', bgColor: AppColors.dangerBg, textColor: AppColors.dangerText);
      default:
        return const StatusBadge(label: 'Bản nháp', bgColor: AppColors.neutralBg, textColor: AppColors.neutralText);
    }
  }

  factory StatusBadge.verification(String status) {
    switch (status) {
      case 'APPROVED':
        return const StatusBadge(label: 'Đã xác minh', bgColor: AppColors.activeBg, textColor: AppColors.activeText);
      case 'REJECTED':
        return const StatusBadge(label: 'Bị từ chối', bgColor: AppColors.dangerBg, textColor: AppColors.dangerText);
      default:
        return const StatusBadge(label: 'Đang chờ duyệt', bgColor: AppColors.warningBg, textColor: AppColors.warningText);
    }
  }

  factory StatusBadge.payment(String status) {
    switch (status) {
      case 'CONFIRMED':
        return const StatusBadge(label: 'Đã xác nhận', bgColor: AppColors.activeBg, textColor: AppColors.activeText);
      case 'SUBMITTED':
        return const StatusBadge(label: 'Đã báo CK · Chờ duyệt', bgColor: AppColors.warningBg, textColor: AppColors.warningText);
      case 'REJECTED':
        return const StatusBadge(label: 'Bị từ chối', bgColor: AppColors.dangerBg, textColor: AppColors.dangerText);
      case 'CANCELLED':
        return const StatusBadge(label: 'Đã hủy', bgColor: AppColors.neutralBg, textColor: AppColors.neutralText);
      default:
        return const StatusBadge(label: 'Chờ chuyển khoản', bgColor: AppColors.warningBg, textColor: AppColors.warningText);
    }
  }

  factory StatusBadge.availability(String availability) {
    switch (availability) {
      case 'AVAILABLE':
        return const StatusBadge(label: 'Còn hàng', bgColor: AppColors.activeBg, textColor: AppColors.activeText);
      case 'SOLD_OUT':
        return const StatusBadge(label: 'Bán hết', bgColor: AppColors.dangerBg, textColor: AppColors.dangerText);
      default:
        return const StatusBadge(label: 'Đang ẩn', bgColor: AppColors.neutralBg, textColor: AppColors.neutralText);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        label,
        style: TextStyle(color: textColor, fontWeight: FontWeight.w700, fontSize: 12),
      ),
    );
  }
}
