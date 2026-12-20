import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'marketplace_repository.dart';

class StallCartItem {
  final PublicProduct product;
  final int quantity;

  const StallCartItem({
    required this.product,
    required this.quantity,
  });

  int get lineTotalVnd => product.priceVnd * quantity;

  StallCartItem copyWith({
    PublicProduct? product,
    int? quantity,
  }) {
    return StallCartItem(
      product: product ?? this.product,
      quantity: quantity ?? this.quantity,
    );
  }
}

class StallCartState {
  final Map<String, Map<String, StallCartItem>> cartsByStall;

  const StallCartState({this.cartsByStall = const {}});

  Map<String, StallCartItem> _stallMap(String stallId) => cartsByStall[stallId] ?? const {};

  List<StallCartItem> itemsForStall(String stallId) => _stallMap(stallId).values.toList(growable: false);

  int quantityOf(String stallId, String productId) => _stallMap(stallId)[productId]?.quantity ?? 0;

  int totalQuantityForStall(String stallId) {
    int total = 0;
    for (final item in _stallMap(stallId).values) {
      total += item.quantity;
    }
    return total;
  }

  int totalAmountForStall(String stallId) {
    int total = 0;
    for (final item in _stallMap(stallId).values) {
      total += item.lineTotalVnd;
    }
    return total;
  }
}

class StallCartNotifier extends Notifier<StallCartState> {
  static const int maxQuantityPerItem = 999;

  @override
  StallCartState build() => const StallCartState();

  int _effectiveMax(PublicProduct product) {
    final stock = product.stockQuantity;
    if (stock == null) return maxQuantityPerItem;
    if (stock <= 0) return 0;
    return stock < maxQuantityPerItem ? stock : maxQuantityPerItem;
  }

  void increment(String stallId, PublicProduct product) {
    if (product.availability != 'AVAILABLE') return;
    final currentMap = Map<String, StallCartItem>.from(state.cartsByStall[stallId] ?? const {});
    final existing = currentMap[product.id];
    final currentQty = existing?.quantity ?? 0;
    final maxAllowed = _effectiveMax(product);
    if (currentQty >= maxAllowed) return;

    currentMap[product.id] = StallCartItem(product: product, quantity: currentQty + 1);
    final nextCarts = Map<String, Map<String, StallCartItem>>.from(state.cartsByStall);
    nextCarts[stallId] = Map.unmodifiable(currentMap);
    state = StallCartState(cartsByStall: Map.unmodifiable(nextCarts));
  }

  void decrement(String stallId, String productId) {
    final existingMap = state.cartsByStall[stallId];
    if (existingMap == null) return;
    final existing = existingMap[productId];
    if (existing == null || existing.quantity <= 0) return;

    final currentMap = Map<String, StallCartItem>.from(existingMap);
    if (existing.quantity <= 1) {
      currentMap.remove(productId);
    } else {
      currentMap[productId] = existing.copyWith(quantity: existing.quantity - 1);
    }

    final nextCarts = Map<String, Map<String, StallCartItem>>.from(state.cartsByStall);
    if (currentMap.isEmpty) {
      nextCarts.remove(stallId);
    } else {
      nextCarts[stallId] = Map.unmodifiable(currentMap);
    }
    state = StallCartState(cartsByStall: Map.unmodifiable(nextCarts));
  }

  void syncProducts(String stallId, List<PublicProduct> latestProducts) {
    final existingMap = state.cartsByStall[stallId];
    if (existingMap == null || existingMap.isEmpty) return;

    final latestById = {for (final p in latestProducts) p.id: p};
    final updatedMap = <String, StallCartItem>{};
    bool changed = false;

    for (final entry in existingMap.entries) {
      final latest = latestById[entry.key];
      if (latest == null) {
        changed = true;
        continue;
      }
      if (latest.availability != 'AVAILABLE') {
        changed = true;
        continue;
      }
      final maxAllowed = _effectiveMax(latest);
      if (maxAllowed <= 0) {
        changed = true;
        continue;
      }
      final clampedQty = entry.value.quantity > maxAllowed ? maxAllowed : entry.value.quantity;
      if (clampedQty != entry.value.quantity ||
          latest.priceVnd != entry.value.product.priceVnd ||
          latest.name != entry.value.product.name ||
          latest.stockQuantity != entry.value.product.stockQuantity) {
        changed = true;
      }
      updatedMap[entry.key] = StallCartItem(product: latest, quantity: clampedQty);
    }

    if (!changed) return;

    final nextCarts = Map<String, Map<String, StallCartItem>>.from(state.cartsByStall);
    if (updatedMap.isEmpty) {
      nextCarts.remove(stallId);
    } else {
      nextCarts[stallId] = Map.unmodifiable(updatedMap);
    }
    state = StallCartState(cartsByStall: Map.unmodifiable(nextCarts));
  }

  void clearStall(String stallId) {
    if (!state.cartsByStall.containsKey(stallId)) return;
    final nextCarts = Map<String, Map<String, StallCartItem>>.from(state.cartsByStall)..remove(stallId);
    state = StallCartState(cartsByStall: Map.unmodifiable(nextCarts));
  }
}

final stallCartProvider = NotifierProvider<StallCartNotifier, StallCartState>(StallCartNotifier.new);
