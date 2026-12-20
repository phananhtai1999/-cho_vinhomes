import 'package:cho_vinhomes/core/network/api_client.dart';
import 'package:cho_vinhomes/core/storage/secure_token_storage.dart';
import 'package:cho_vinhomes/features/auth/data/auth_repository.dart';
import 'package:cho_vinhomes/features/marketplace/data/marketplace_repository.dart';
import 'package:cho_vinhomes/features/marketplace/data/stall_cart_provider.dart';
import 'package:cho_vinhomes/features/marketplace/presentation/marketplace_screens.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _BuyerAuthNotifier extends AuthNotifier {
  @override
  Future<UserProfile?> build() async => const UserProfile(
        id: 'buyer-1',
        fullName: 'Nguyễn Văn Mua',
        phone: '0909555666',
        building: 'Landmark 2',
        apartmentCode: 'LM2-18.06',
        role: 'CUSTOMER',
        isResidentVerified: true,
      );
}

class _FakeOrderApiClient extends ApiClient {
  final List<Map<String, dynamic>> postedOrders = [];
  final bool rejectOwnStallOnPost;

  _FakeOrderApiClient({this.rejectOwnStallOnPost = false}) : super(SecureTokenStorage()) {
    dio.interceptors.clear();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (options.path == '/marketplace/stalls/stall-1/products') {
            return handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: {
                  'data': [
                    {
                      'id': 'prod-avail',
                      'stallId': 'stall-1',
                      'name': 'Cơm tấm sườn',
                      'description': 'Ngon chuẩn vị',
                      'priceVnd': 55000,
                      'stockQuantity': 3,
                      'availability': 'AVAILABLE',
                      'category': {'name': 'Đồ ăn'},
                      'images': const [],
                    },
                    {
                      'id': 'prod-soldout',
                      'stallId': 'stall-1',
                      'name': 'Bún bò Huế',
                      'description': 'Hết hôm nay',
                      'priceVnd': 60000,
                      'stockQuantity': 0,
                      'availability': 'SOLD_OUT',
                      'category': {'name': 'Đồ ăn'},
                      'images': const [],
                    },
                  ],
                },
              ),
            );
          }
          if (options.path == '/orders' && options.method == 'POST') {
            final payload = Map<String, dynamic>.from(options.data as Map);
            if (rejectOwnStallOnPost) {
              return handler.reject(
                DioException(
                  requestOptions: options,
                  type: DioExceptionType.badResponse,
                  response: Response(
                    requestOptions: options,
                    statusCode: 409,
                    data: {
                      'errorCode': 'CANNOT_ORDER_OWN_STALL',
                      'message': 'Bạn không thể tự đặt đơn hàng tại sạp của chính mình.',
                    },
                  ),
                ),
              );
            }
            postedOrders.add(payload);
            return handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 201,
                data: {
                  'id': 'order-1',
                  'orderCode': 'DH998877',
                  'status': 'NEW',
                  'totalAmountVnd': 110000,
                  'deliveryAddress': payload['deliveryAddress'],
                  'items': const [],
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
  group('StallCartNotifier unit tests', () {
    const availProduct = PublicProduct(
      id: 'p1',
      stallId: 's1',
      name: 'Xoài cát',
      description: 'Tươi ngon',
      priceVnd: 50000,
      stockQuantity: 2,
      availability: 'AVAILABLE',
      categoryName: 'Trái cây',
    );
    const soldOutProduct = PublicProduct(
      id: 'p2',
      stallId: 's1',
      name: 'Bưởi',
      description: 'Hết',
      priceVnd: 40000,
      stockQuantity: 0,
      availability: 'SOLD_OUT',
      categoryName: 'Trái cây',
    );

    test('prevents decrement below 0 and enforces stock limit', () {
      final container = ProviderContainer();
      addTearDown(container.dispose);

      final notifier = container.read(stallCartProvider.notifier);

      // Decrementing unselected item stays at 0
      notifier.decrement('s1', 'p1');
      expect(container.read(stallCartProvider).quantityOf('s1', 'p1'), 0);

      // Increment respects stock limit (max 2)
      notifier.increment('s1', availProduct);
      notifier.increment('s1', availProduct);
      notifier.increment('s1', availProduct);
      expect(container.read(stallCartProvider).quantityOf('s1', 'p1'), 2);
      expect(container.read(stallCartProvider).totalAmountForStall('s1'), 100000);

      // Sold out product cannot be added
      notifier.increment('s1', soldOutProduct);
      expect(container.read(stallCartProvider).quantityOf('s1', 'p2'), 0);

      // Decrement down to 0 removes item cleanly
      notifier.decrement('s1', 'p1');
      notifier.decrement('s1', 'p1');
      notifier.decrement('s1', 'p1');
      expect(container.read(stallCartProvider).itemsForStall('s1'), isEmpty);
    });
  });

  testWidgets('StallDetailScreen replaces Chọn gửi with - 0 + stepper and completes 2-step order confirmation',
      (tester) async {
    final fakeApi = _FakeOrderApiClient();
    const stall = PublicStall(
      id: 'stall-1',
      name: 'Sạp Thực Phẩm Sạch',
      description: 'Đồ ăn nhà làm mỗi ngày',
      ownerName: 'Chủ Sạp E2E',
      communityName: 'Vinhomes Central Park',
      productCount: 2,
      categoryNames: ['Đồ ăn'],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_BuyerAuthNotifier.new),
          apiClientProvider.overrideWithValue(fakeApi),
        ],
        child: const MaterialApp(home: StallDetailScreen(stall: stall)),
      ),
    );
    await tester.pumpAndSettle();

    // 1. No "Chọn gửi" button; SOLD_OUT shows "Hết hàng"
    expect(find.text('Chọn gửi'), findsNothing);
    expect(find.text('Hết hàng'), findsOneWidget);

    // Unselected item has disabled "-" button
    final decBtnBefore = tester.widget<IconButton>(find.byKey(const Key('qty_dec_prod-avail')));
    expect(decBtnBefore.onPressed, isNull);

    // 2. Tap "+" twice -> adds 2 items to temporary cart and shows "Đặt Hàng"
    await tester.tap(find.byKey(const Key('qty_inc_prod-avail')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('qty_inc_prod-avail')));
    await tester.pumpAndSettle();

    final decBtnAfter = tester.widget<IconButton>(find.byKey(const Key('qty_dec_prod-avail')));
    expect(decBtnAfter.onPressed, isNotNull);
    expect(find.text('Giỏ tạm (2 món)'), findsOneWidget);
    expect(find.byKey(const Key('place_order_button')), findsOneWidget);

    // 3. Tap "Đặt Hàng" -> opens order review sheet with item, price, qty, building & apartment
    await tester.tap(find.byKey(const Key('place_order_button')));
    await tester.pumpAndSettle();

    expect(find.text('Xác nhận thông tin đặt hàng'), findsOneWidget);
    expect(find.text('Landmark 2'), findsOneWidget);
    expect(find.text('LM2-18.06'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('order_note_field')), 'Ít mỡ hành');
    await tester.pumpAndSettle();

    // Tap review confirm -> opens final confirmation dialog
    await tester.tap(find.byKey(const Key('review_confirm_order_button')));
    await tester.pumpAndSettle();

    expect(find.text('Xác nhận đặt đơn hàng'), findsOneWidget);
    expect(find.textContaining('Căn hộ LM2-18.06 · Tòa Landmark 2'), findsOneWidget);

    // 4. Final confirmation creates order and clears temporary cart
    await tester.tap(find.byKey(const Key('final_confirm_order_button')));
    await tester.pumpAndSettle();

    expect(fakeApi.postedOrders, hasLength(1));
    expect(fakeApi.postedOrders.first['stallId'], 'stall-1');
    expect(fakeApi.postedOrders.first['building'], 'Landmark 2');
    expect(fakeApi.postedOrders.first['apartmentCode'], 'LM2-18.06');
    expect(fakeApi.postedOrders.first['note'], 'Ít mỡ hành');
    expect(fakeApi.postedOrders.first['items'], [
      {'productId': 'prod-avail', 'quantity': 2},
    ]);

    expect(find.text('Đặt hàng thành công!'), findsOneWidget);
    expect(find.text('Mã đơn: DH998877'), findsOneWidget);

    // Close success dialog and verify temporary cart is cleared
    await tester.tap(find.text('Đóng'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('place_order_button')), findsNothing);
    expect(find.text('Nhắn tin đặt hàng ngay'), findsOneWidget);
  });

  testWidgets('validates required building & apartmentCode and supports cancelling at final confirmation',
      (tester) async {
    final fakeApi = _FakeOrderApiClient();
    const stall = PublicStall(
      id: 'stall-1',
      name: 'Sạp Thực Phẩm Sạch',
      description: 'Đồ ăn nhà làm mỗi ngày',
      ownerName: 'Chủ Sạp E2E',
      communityName: 'Vinhomes Central Park',
      productCount: 2,
      categoryNames: ['Đồ ăn'],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_BuyerAuthNotifier.new),
          apiClientProvider.overrideWithValue(fakeApi),
        ],
        child: const MaterialApp(home: StallDetailScreen(stall: stall)),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('qty_inc_prod-avail')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('place_order_button')));
    await tester.pumpAndSettle();

    // Clear building and apartment -> validation blocks proceeding to final dialog
    await tester.enterText(find.byKey(const Key('order_building_field')), '');
    await tester.enterText(find.byKey(const Key('order_apartment_field')), '');
    await tester.tap(find.byKey(const Key('review_confirm_order_button')));
    await tester.pumpAndSettle();

    expect(find.text('Vui lòng nhập tòa nhà'), findsOneWidget);
    expect(find.text('Vui lòng nhập số căn hộ'), findsOneWidget);
    expect(find.byKey(const Key('final_confirm_order_button')), findsNothing);

    // Fill address, open final confirmation, and tap "Kiểm tra lại" -> does not post order
    await tester.enterText(find.byKey(const Key('order_building_field')), 'Park 1');
    await tester.enterText(find.byKey(const Key('order_apartment_field')), 'P1-05.05');
    await tester.tap(find.byKey(const Key('review_confirm_order_button')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('final_confirm_order_button')), findsOneWidget);
    await tester.tap(find.text('Kiểm tra lại'));
    await tester.pumpAndSettle();

    expect(fakeApi.postedOrders, isEmpty);
    expect(find.text('Xác nhận thông tin đặt hàng'), findsOneWidget);
  });

  testWidgets('notifies user when ordering from their own stall (client ownerId check & clear cart)',
      (tester) async {
    final fakeApi = _FakeOrderApiClient();
    const ownStall = PublicStall(
      id: 'stall-1',
      name: 'Sạp Bếp Nhà Minh Anh',
      description: 'Đồ ăn nhà làm mỗi ngày',
      ownerId: 'buyer-1',
      ownerName: 'Nguyễn Văn Mua',
      communityName: 'Vinhomes Central Park',
      productCount: 2,
      categoryNames: ['Đồ ăn'],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_BuyerAuthNotifier.new),
          apiClientProvider.overrideWithValue(fakeApi),
        ],
        child: const MaterialApp(home: StallDetailScreen(stall: ownStall)),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('qty_inc_prod-avail')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('place_order_button')));
    await tester.pumpAndSettle();

    // Inline warning banner appears inside "Xác nhận thông tin đặt hàng"
    expect(find.byKey(const Key('own_stall_order_warning')), findsOneWidget);
    expect(
      find.text('Đây là sạp của chính bạn. Bạn không thể tự đặt đơn hàng từ sạp của mình.'),
      findsOneWidget,
    );

    // Tapping "Đặt Hàng" notifies user immediately without calling API
    await tester.tap(find.byKey(const Key('review_confirm_order_button')));
    await tester.pumpAndSettle();

    expect(find.text('Không thể tự đặt đơn hàng'), findsOneWidget);
    expect(find.byKey(const Key('final_confirm_order_button')), findsNothing);
    expect(fakeApi.postedOrders, isEmpty);

    // Dismissing dialog stays on review sheet; tapping "Xóa giỏ tạm" clears cart and closes sheet
    await tester.tap(find.byKey(const Key('own_stall_ack_button')));
    await tester.pumpAndSettle();
    expect(find.text('Xác nhận thông tin đặt hàng'), findsOneWidget);

    await tester.tap(find.byKey(const Key('review_confirm_order_button')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('own_stall_clear_cart_button')));
    await tester.pumpAndSettle();

    expect(find.text('Xác nhận thông tin đặt hàng'), findsNothing);
    expect(find.text('Nhắn tin đặt hàng ngay'), findsOneWidget);
  });

  testWidgets('shows visible dialog when backend returns CANNOT_ORDER_OWN_STALL even if ownerId is null',
      (tester) async {
    final fakeApi = _FakeOrderApiClient(rejectOwnStallOnPost: true);
    const stallWithoutOwnerId = PublicStall(
      id: 'stall-1',
      name: 'Sạp Bếp Nhà Minh Anh',
      description: 'Đồ ăn nhà làm mỗi ngày',
      ownerName: 'Nguyễn Minh Anh',
      communityName: 'Vinhomes Central Park',
      productCount: 2,
      categoryNames: ['Đồ ăn'],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_BuyerAuthNotifier.new),
          apiClientProvider.overrideWithValue(fakeApi),
        ],
        child: const MaterialApp(home: StallDetailScreen(stall: stallWithoutOwnerId)),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('qty_inc_prod-avail')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('place_order_button')));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('review_confirm_order_button')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('final_confirm_order_button')));
    await tester.pumpAndSettle();

    expect(find.text('Không thể tự đặt đơn hàng'), findsOneWidget);
    expect(find.text('Bạn không thể tự đặt đơn hàng tại sạp của chính mình.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('own_stall_ack_button')));
    await tester.pumpAndSettle();
    expect(find.text('Xác nhận thông tin đặt hàng'), findsOneWidget);
  });
}
