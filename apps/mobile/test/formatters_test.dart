import 'package:flutter_test/flutter_test.dart';
import 'package:cho_vinhomes/core/utils/formatters.dart';

void main() {
  test('formats VND integer cleanly', () {
    expect(Formatters.vnd(250000), '250.000 ₫');
    expect(Formatters.vnd(2000000), '2.000.000 ₫');
  });

  test('converts UTC timestamp to Asia/Ho_Chi_Minh UTC+7', () {
    expect(Formatters.vnDateTime('2026-12-17T02:30:00.000Z'), '09:30 · 17/12/2026');
  });
}
