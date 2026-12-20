import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';

class PublicStall {
  final String id;
  final String name;
  final String description;
  final String? openingHours;
  final bool isFeatured;
  final String? avatarUrl;
  final String? coverUrl;
  final String? ownerId;
  final String ownerName;
  final String communityName;
  final String? publicPhone;
  final String? publicContactNote;
  final int productCount;
  final List<String> categoryNames;

  const PublicStall({
    required this.id,
    required this.name,
    required this.description,
    this.openingHours,
    this.isFeatured = false,
    this.avatarUrl,
    this.coverUrl,
    this.ownerId,
    required this.ownerName,
    required this.communityName,
    this.publicPhone,
    this.publicContactNote,
    required this.productCount,
    required this.categoryNames,
  });

  factory PublicStall.fromJson(Map<String, dynamic> json) => PublicStall(
        id: json['id'] as String,
        name: json['name'] as String,
        description: json['description'] as String? ?? '',
        openingHours: json['openingHours'] as String?,
        isFeatured: json['isFeatured'] as bool? ?? false,
        avatarUrl: json['avatarUrl'] as String?,
        coverUrl: json['coverUrl'] as String?,
        ownerId: json['ownerId'] as String?,
        ownerName: json['ownerName'] as String? ?? '',
        communityName: (json['community'] as Map<String, dynamic>?)?['name'] as String? ?? '',
        publicPhone: json['publicPhone'] as String?,
        publicContactNote: json['publicContactNote'] as String?,
        productCount: json['productCount'] as int? ?? 0,
        categoryNames: (json['categories'] as List<dynamic>? ?? [])
            .map((c) => (c as Map<String, dynamic>)['name'] as String)
            .toList(),
      );
}

class PublicProduct {
  final String id;
  final String stallId;
  final String name;
  final String description;
  final int priceVnd;
  final int? stockQuantity;
  final String availability;
  final String categoryName;
  final String? stallName;
  final String? publicPhone;
  final String? publicContactNote;
  final List<String> imageUrls;

  const PublicProduct({
    required this.id,
    required this.stallId,
    required this.name,
    required this.description,
    required this.priceVnd,
    this.stockQuantity,
    required this.availability,
    required this.categoryName,
    this.stallName,
    this.publicPhone,
    this.publicContactNote,
    this.imageUrls = const [],
  });

  factory PublicProduct.fromJson(Map<String, dynamic> json) {
    final stall = json['stall'] as Map<String, dynamic>?;
    final cat = json['category'] as Map<String, dynamic>?;
    final rawImages = (json['images'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    return PublicProduct(
      id: json['id'] as String,
      stallId: json['stallId'] as String,
      name: json['name'] as String,
      description: json['description'] as String? ?? '',
      priceVnd: json['priceVnd'] as int,
      stockQuantity: json['stockQuantity'] as int?,
      availability: json['availability'] as String,
      categoryName: cat?['name'] as String? ?? '',
      stallName: stall?['name'] as String?,
      publicPhone: stall?['publicPhone'] as String?,
      publicContactNote: stall?['publicContactNote'] as String?,
      imageUrls: rawImages
          .map((img) => img['url'] as String?)
          .whereType<String>()
          .toList(),
    );
  }
}

class MarketplaceRepository {
  final ApiClient _client;

  MarketplaceRepository(this._client);

  Future<Map<String, dynamic>> getConfig() async {
    final res = await _client.dio.get<Map<String, dynamic>>('/marketplace/config');
    return res.data!;
  }

  Future<List<PublicStall>> listStalls({
    String? query,
    String? communityId,
    String? categoryId,
    bool? featuredOnly,
    int page = 1,
  }) async {
    final res = await _client.dio.get<Map<String, dynamic>>(
      '/marketplace/stalls',
      queryParameters: {
        'page': page,
        'limit': 50,
        if (query != null && query.isNotEmpty) 'q': query,
        if (communityId != null && communityId.isNotEmpty) 'communityId': communityId,
        if (categoryId != null && categoryId.isNotEmpty) 'categoryId': categoryId,
        if (featuredOnly == true) 'featuredOnly': true,
      },
    );
    final items = res.data?['data'] as List<dynamic>? ?? [];
    return items.map((e) => PublicStall.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<PublicStall> getStall(String stallId) async {
    final res = await _client.dio.get<Map<String, dynamic>>('/marketplace/stalls/$stallId');
    return PublicStall.fromJson(res.data!);
  }

  Future<List<PublicProduct>> listStallProducts(String stallId, {String? availability}) async {
    final res = await _client.dio.get<Map<String, dynamic>>(
      '/marketplace/stalls/$stallId/products',
      queryParameters: {
        'limit': 100,
        if (availability != null && availability.isNotEmpty) 'availability': availability,
      },
    );
    final items = res.data?['data'] as List<dynamic>? ?? [];
    return items.map((e) => PublicProduct.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<List<PublicProduct>> searchProducts({
    String? query,
    String? availability,
    String? categoryId,
  }) async {
    final res = await _client.dio.get<Map<String, dynamic>>(
      '/marketplace/products',
      queryParameters: {
        'limit': 50,
        if (query != null && query.isNotEmpty) 'q': query,
        if (availability != null && availability.isNotEmpty) 'availability': availability,
        if (categoryId != null && categoryId.isNotEmpty) 'categoryId': categoryId,
      },
    );
    final items = res.data?['data'] as List<dynamic>? ?? [];
    return items.map((e) => PublicProduct.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<Map<String, dynamic>> placeOrder({
    required String stallId,
    required List<Map<String, dynamic>> items,
    required String building,
    required String apartmentCode,
    String? note,
  }) async {
    final trimmedBuilding = building.trim();
    final trimmedApartment = apartmentCode.trim();
    final deliveryAddress = 'Căn hộ $trimmedApartment · Tòa $trimmedBuilding';
    final res = await _client.dio.post<Map<String, dynamic>>(
      '/orders',
      data: {
        'stallId': stallId,
        'items': items,
        'building': trimmedBuilding,
        'apartmentCode': trimmedApartment,
        'deliveryAddress': deliveryAddress,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      },
    );
    return res.data!;
  }
}

final marketplaceRepositoryProvider = Provider<MarketplaceRepository>((ref) {
  return MarketplaceRepository(ref.watch(apiClientProvider));
});

final marketplaceConfigProvider = FutureProvider<Map<String, dynamic>>((ref) {
  return ref.watch(marketplaceRepositoryProvider).getConfig();
});
