import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/secure_token_storage.dart';

class UserProfile {
  final String id;
  final String fullName;
  final String? phone;
  final String? email;
  final String? building;
  final String? apartmentCode;
  final String role;
  final bool isResidentVerified;

  const UserProfile({
    required this.id,
    required this.fullName,
    this.phone,
    this.email,
    this.building,
    this.apartmentCode,
    required this.role,
    required this.isResidentVerified,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
        id: json['id'] as String,
        fullName: json['fullName'] as String,
        phone: json['phone'] as String?,
        email: json['email'] as String?,
        building: json['building'] as String?,
        apartmentCode: json['apartmentCode'] as String?,
        role: json['role'] as String,
        isResidentVerified: json['isResidentVerified'] as bool? ?? false,
      );
}

class AuthRepository {
  final ApiClient _client;
  final SecureTokenStorage _storage;

  AuthRepository(this._client, this._storage);

  Future<UserProfile> login(String identifier, String password) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/auth/login',
      data: {'identifier': identifier, 'password': password, 'deviceInfo': 'Flutter Mobile'},
    );
    final data = res.data!;
    await _storage.saveTokens(
      accessToken: data['accessToken'] as String,
      refreshToken: data['refreshToken'] as String,
    );
    return UserProfile.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<UserProfile> register({
    required String fullName,
    String? phone,
    String? email,
    String? building,
    String? apartmentCode,
    required String password,
  }) async {
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/auth/register',
      data: {
        'fullName': fullName,
        if (phone != null && phone.isNotEmpty) 'phone': phone,
        if (email != null && email.isNotEmpty) 'email': email,
        if (building != null && building.isNotEmpty) 'building': building,
        if (apartmentCode != null && apartmentCode.isNotEmpty) 'apartmentCode': apartmentCode,
        'password': password,
        'deviceInfo': 'Flutter Mobile',
      },
    );
    final data = res.data!;
    await _storage.saveTokens(
      accessToken: data['accessToken'] as String,
      refreshToken: data['refreshToken'] as String,
    );
    return UserProfile.fromJson(data['user'] as Map<String, dynamic>);
  }

  Future<UserProfile> updateApartment({String? building, String? apartmentCode}) async {
    final res = await _client.dio.patch<Map<String, dynamic>>(
      '/me',
      data: {
        'building': building,
        'apartmentCode': apartmentCode,
      },
    );
    return UserProfile.fromJson(res.data!);
  }

  Future<UserProfile?> restoreSession() async {
    final token = await _storage.getAccessToken();
    if (token == null || token.isEmpty) return null;
    try {
      final res = await _client.dio.get<Map<String, dynamic>>('/me');
      return UserProfile.fromJson(res.data!);
    } catch (_) {
      return null;
    }
  }

  Future<void> logout() async {
    final refreshToken = await _storage.getRefreshToken();
    try {
      await _client.dio.post('/auth/logout', data: {'refreshToken': refreshToken});
    } catch (_) {
      // ignore network failure on logout
    }
    await _storage.clear();
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(ref.watch(apiClientProvider), ref.watch(tokenStorageProvider));
});

class AuthNotifier extends AsyncNotifier<UserProfile?> {
  @override
  Future<UserProfile?> build() {
    return ref.watch(authRepositoryProvider).restoreSession();
  }

  Future<void> login(String identifier, String password) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref.read(authRepositoryProvider).login(identifier, password),
    );
  }

  Future<void> register({
    required String fullName,
    String? phone,
    String? email,
    String? building,
    String? apartmentCode,
    required String password,
  }) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref.read(authRepositoryProvider).register(
            fullName: fullName,
            phone: phone,
            email: email,
            building: building,
            apartmentCode: apartmentCode,
            password: password,
          ),
    );
  }

  void setProfile(UserProfile user) {
    state = AsyncData(user);
  }

  Future<void> refreshProfile() async {
    final user = await ref.read(authRepositoryProvider).restoreSession();
    state = AsyncData(user);
  }

  Future<void> logout() async {
    await ref.read(authRepositoryProvider).logout();
    state = const AsyncData(null);
  }
}

final authStateProvider = AsyncNotifierProvider<AuthNotifier, UserProfile?>(AuthNotifier.new);
