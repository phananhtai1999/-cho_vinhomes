import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cho_vinhomes/core/network/api_client.dart';
import 'package:cho_vinhomes/core/storage/secure_token_storage.dart';
import 'package:cho_vinhomes/features/auth/data/auth_repository.dart';
import 'package:cho_vinhomes/main.dart';

class _FakeAuthRepo extends AuthRepository {
  UserProfile _user;
  int updateCalls = 0;

  _FakeAuthRepo(this._user) : super(ApiClient(SecureTokenStorage()), SecureTokenStorage());

  @override
  Future<UserProfile?> restoreSession() async => _user;

  @override
  Future<UserProfile> updateApartment({String? building, String? apartmentCode}) async {
    updateCalls += 1;
    _user = UserProfile(
      id: _user.id,
      fullName: _user.fullName,
      phone: _user.phone,
      email: _user.email,
      building: (building == null || building.isEmpty) ? null : building,
      apartmentCode: (apartmentCode == null || apartmentCode.isEmpty) ? null : apartmentCode,
      role: _user.role,
      isResidentVerified: _user.isResidentVerified,
    );
    return _user;
  }
}

class _FakeAuthNotifier extends AuthNotifier {
  @override
  Future<UserProfile?> build() async => const UserProfile(
        id: 'u1',
        fullName: 'Nguyễn Minh Anh',
        phone: '0901000001',
        role: 'VENDOR',
        isResidentVerified: true,
      );
}

void main() {
  testWidgets('validates empty fields and saves apartment without controller disposal errors',
      (tester) async {
    const initialUser = UserProfile(
      id: 'u1',
      fullName: 'Nguyễn Minh Anh',
      phone: '0901000001',
      role: 'VENDOR',
      isResidentVerified: true,
    );
    final repo = _FakeAuthRepo(initialUser);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(repo),
          authStateProvider.overrideWith(_FakeAuthNotifier.new),
        ],
        child: const MaterialApp(home: Scaffold(body: AccountTab())),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Chưa cập nhật'), findsOneWidget);

    await tester.tap(find.text('Số căn hộ / Tòa nhà giao hàng'));
    await tester.pumpAndSettle();

    // Focus first field and attempt to save while both fields are empty
    await tester.tap(find.byKey(const Key('edit_apartment_building_field')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lưu'));
    await tester.pumpAndSettle();

    expect(find.text('Vui lòng nhập tòa nhà / phân khu'), findsOneWidget);
    expect(find.text('Vui lòng nhập mã căn hộ'), findsOneWidget);
    expect(repo.updateCalls, 0);

    // Fill only building -> still blocks saving until apartment code is entered
    await tester.enterText(find.byKey(const Key('edit_apartment_building_field')), 'Landmark 2');
    await tester.tap(find.text('Lưu'));
    await tester.pumpAndSettle();

    expect(find.text('Vui lòng nhập tòa nhà / phân khu'), findsNothing);
    expect(find.text('Vui lòng nhập mã căn hộ'), findsOneWidget);
    expect(repo.updateCalls, 0);

    // Fill apartment code and save -> succeeds and disposes controllers cleanly
    await tester.enterText(find.byKey(const Key('edit_apartment_code_field')), 'LM2-18.06');
    await tester.tap(find.text('Lưu'));
    await tester.pumpAndSettle();

    expect(repo.updateCalls, 1);
    expect(find.text('Đã cập nhật thông tin căn hộ.'), findsOneWidget);
    expect(find.text('Landmark 2 · LM2-18.06'), findsOneWidget);
  });

  testWidgets('cancelling focused edit apartment dialog does not dispose controllers prematurely',
      (tester) async {
    const initialUser = UserProfile(
      id: 'u1',
      fullName: 'Nguyễn Minh Anh',
      phone: '0901000001',
      role: 'VENDOR',
      isResidentVerified: true,
    );
    final repo = _FakeAuthRepo(initialUser);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(repo),
          authStateProvider.overrideWith(_FakeAuthNotifier.new),
        ],
        child: const MaterialApp(home: Scaffold(body: AccountTab())),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Số căn hộ / Tòa nhà giao hàng'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('edit_apartment_building_field')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hủy'));
    await tester.pumpAndSettle();

    expect(repo.updateCalls, 0);
    expect(find.text('Cập nhật căn hộ giao hàng'), findsNothing);
  });
}
