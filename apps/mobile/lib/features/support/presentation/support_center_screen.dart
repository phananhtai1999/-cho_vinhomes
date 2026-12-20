import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../app/app_theme.dart';
import '../../../core/utils/api_error.dart';
import '../../marketplace/data/marketplace_repository.dart';

class SupportCenterScreen extends ConsumerWidget {
  const SupportCenterScreen({super.key});

  Future<void> _openExternal(BuildContext context, String url) async {
    final uri = Uri.tryParse(url);
    if (uri != null && await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Không mở được liên kết: $url')),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final configAsync = ref.watch(marketplaceConfigProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Trung tâm hỗ trợ')),
      body: configAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) => Center(child: Text(extractApiError(err))),
        data: (cfg) {
          final support = (cfg['supportConfig'] as Map<String, dynamic>?) ?? {};
          final zalo = support['zaloUrl'] as String? ?? '';
          final fb = support['facebookUrl'] as String? ?? '';
          final hotline = support['hotline'] as String? ?? '';

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: AppColors.secondarySoft,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.support_agent, color: AppColors.primaryRed, size: 28),
                        SizedBox(width: 10),
                        Text('Ban quản lý CHỢ VINHOMES',
                            style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
                      ],
                    ),
                    SizedBox(height: 8),
                    Text('Liên hệ nhanh qua các kênh chính thức (cập nhật động từ hệ thống quản trị):'),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              if (zalo.isNotEmpty)
                Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: Color(0xFFE3F2FD),
                      child: Icon(Icons.chat, color: Colors.blue),
                    ),
                    title: const Text('Nhắn tin Zalo hỗ trợ', style: TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text(zalo),
                    trailing: const Icon(Icons.open_in_new),
                    onTap: () => _openExternal(context, zalo),
                  ),
                ),
              if (fb.isNotEmpty)
                Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: Color(0xFFE8EAF6),
                      child: Icon(Icons.facebook, color: Colors.indigo),
                    ),
                    title: const Text('Mở Fanpage Facebook', style: TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text(fb),
                    trailing: const Icon(Icons.open_in_new),
                    onTap: () => _openExternal(context, fb),
                  ),
                ),
              if (hotline.isNotEmpty)
                Card(
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: AppColors.activeBg,
                      child: Icon(Icons.phone_in_talk, color: AppColors.activeText),
                    ),
                    title: const Text('Gọi Hotline', style: TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text(hotline),
                    trailing: const Icon(Icons.call),
                    onTap: () => _openExternal(context, 'tel:$hotline'),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
