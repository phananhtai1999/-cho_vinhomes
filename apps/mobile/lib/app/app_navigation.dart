import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Controls the active bottom navigation tab index in [MainShell].
/// Tabs: 0=Trang chủ, 1=Tìm kiếm, 2=Tin nhắn, 3=Quản lý sạp, 4=Tài khoản.
final mainTabIndexProvider = StateProvider<int>((ref) => 0);
