import 'package:cho_vinhomes/core/network/api_client.dart';
import 'package:cho_vinhomes/core/storage/secure_token_storage.dart';
import 'package:cho_vinhomes/features/auth/data/auth_repository.dart';
import 'package:cho_vinhomes/features/payments/presentation/payments_screen.dart';
import 'package:cho_vinhomes/features/vendor_stall/presentation/vendor_stall_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _GuestAuthNotifier extends AuthNotifier {
  @override
  Future<UserProfile?> build() async => null;
}

class _VendorAuthNotifier extends AuthNotifier {
  @override
  Future<UserProfile?> build() async => const UserProfile(
        id: 'vendor-1',
        fullName: 'Nguyễn Minh Anh',
        phone: '0901000001',
        role: 'VENDOR',
        isResidentVerified: true,
      );
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient() : super(SecureTokenStorage()) {
    dio.interceptors.clear();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (options.path == '/marketplace/config') {
            return handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'packages': [
                    {
                      'id': 'pkg-1',
                      'code': 'MONTHLY',
                      'name': 'Gói 1 tháng',
                      'durationMonths': 1,
                      'priceVnd': 250000,
                      'discountPercent': 0,
                    },
                  ],
                  'marketingPackages': [
                    {
                      'id': 'mp-1',
                      'code': 'BOOST_3D',
                      'name': 'Đẩy Top 3 ngày',
                      'durationDays': 3,
                      'priceVnd': 50000,
                    },
                  ],
                },
              ),
            );
          }
          if (options.path == '/packages') {
            return handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: [
                  {
                    'id': 'pkg-1',
                    'code': 'MONTHLY',
                    'name': 'Gói 1 tháng',
                    'durationMonths': 1,
                    'priceVnd': 250000,
                    'discountPercent': 0,
                  },
                ],
              ),
            );
          }
          if (options.path == '/marketing-packages') {
            return handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: [
                  {
                    'id': 'mp-1',
                    'code': 'BOOST_3D',
                    'name': 'Đẩy Top 3 ngày',
                    'durationDays': 3,
                    'priceVnd': 50000,
                  },
                ],
              ),
            );
          }
          if (options.path == '/vendor/payments') {
            return handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'data': [
                    {
                      'id': 'ord-1',
                      'transferCode': 'CVHDEMO001',
                      'expectedAmountVnd': 250000,
                      'status': 'CONFIRMED',
                      'createdAt': '2026-12-17T15:51:13.540Z',
                      'package': {'name': 'Gói 1 tháng'},
                      'bankTransfer': {
                        'bankName': 'Vietcombank',
                        'accountNumber': '0000000000',
                        'accountName': 'CHO VINHOMES',
                      },
                    },
                  ],
                },
              ),
            );
          }
          return handler.reject(
            DioException(
              requestOptions: options,
              response: Response(requestOptions: options, statusCode: 404),
            ),
          );
        },
      ),
    );
  }
}

void main() {
  testWidgets('EditStallScreen shows current avatar and cover sections', (tester) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(
          home: EditStallScreen(
            stall: {
              'name': 'Sạp Bếp Nhà Minh Anh',
              'description': 'Chuyên đồ ăn nhà làm mỗi ngày.',
              'openingHours': '06:30 - 21:00',
              'publicPhone': '0901000001',
              'publicContactNote': 'Nhắn Zalo',
              'avatarUrl': 'https://example.com/avatar.jpg',
              'coverUrl': 'https://example.com/cover.jpg',
            },
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.text('Cập nhật ảnh đại diện sạp'), findsOneWidget);
    expect(find.text('Ảnh đại diện hiện tại'), findsOneWidget);
    expect(find.text('Cập nhật ảnh bìa sạp'), findsOneWidget);
    expect(find.text('Đang hiển thị ảnh bìa hiện tại'), findsOneWidget);
    expect(find.text('Ảnh bìa hiện tại'), findsOneWidget);
  });

  testWidgets('RentalPackagesAndPaymentsScreen loads packages for guest via public config', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_GuestAuthNotifier.new),
          apiClientProvider.overrideWithValue(_FakeApiClient()),
        ],
        child: const MaterialApp(home: RentalPackagesAndPaymentsScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Đăng nhập để mở sạp & tạo mã VietQR'), findsOneWidget);
    expect(find.text('Gói 1 tháng'), findsOneWidget);
    expect(find.text('Đẩy Top 3 ngày'), findsOneWidget);
  });

  testWidgets('RentalPackagesAndPaymentsScreen loads packages and history for vendor', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_VendorAuthNotifier.new),
          apiClientProvider.overrideWithValue(_FakeApiClient()),
        ],
        child: const MaterialApp(home: RentalPackagesAndPaymentsScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('1. Bảng giá gói thuê sạp'), findsOneWidget);
    expect(find.text('Gói 1 tháng'), findsOneWidget);
    expect(find.text('Đẩy Top 3 ngày'), findsOneWidget);
    expect(find.textContaining('CVHDEMO001'), findsOneWidget);
  });
}
