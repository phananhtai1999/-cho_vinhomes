import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cho_vinhomes/core/network/api_client.dart';
import 'package:cho_vinhomes/core/storage/secure_token_storage.dart';
import 'package:cho_vinhomes/features/auth/data/auth_repository.dart';
import 'package:cho_vinhomes/features/marketplace/data/marketplace_repository.dart';
import 'package:cho_vinhomes/main.dart';

class _FakeMarketplaceRepository extends MarketplaceRepository {
  _FakeMarketplaceRepository() : super(ApiClient(SecureTokenStorage()));

  @override
  Future<Map<String, dynamic>> getConfig() async => {
        'activeStallCount': 12,
        'communities': const [],
        'categories': const [],
      };

  @override
  Future<List<PublicStall>> listStalls({
    String? query,
    String? communityId,
    String? categoryId,
    bool? featuredOnly,
    int page = 1,
  }) async =>
      const [];

  @override
  Future<List<PublicProduct>> searchProducts({
    String? query,
    String? availability,
    String? categoryId,
  }) async =>
      const [];
}

class _FakeAuthNotifier extends AuthNotifier {
  @override
  Future<UserProfile?> build() async => null;
}

void main() {
  testWidgets('renders CHỢ VINHOMES navigation shell', (WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          marketplaceRepositoryProvider.overrideWithValue(_FakeMarketplaceRepository()),
          authStateProvider.overrideWith(_FakeAuthNotifier.new),
        ],
        child: const ChoVinhomesApp(),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('CHỢ VINHOMES'), findsOneWidget);
    expect(find.byType(NavigationBar), findsOneWidget);
  });
}
