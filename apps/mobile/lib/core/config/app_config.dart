class AppConfig {
  static const String brandName = String.fromEnvironment(
    'BRAND_NAME',
    defaultValue: 'CHỢ VINHOMES',
  );
  static const String tagline = String.fromEnvironment(
    'BRAND_TAGLINE',
    defaultValue: 'Khu chợ cư dân · TP.HCM',
  );
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3000/api/v1',
  );
  static const bool isProduction = bool.fromEnvironment(
    'IS_PRODUCTION',
    defaultValue: false,
  );

  static String get socketBaseUrl {
    final idx = apiBaseUrl.indexOf('/api/');
    return idx > 0 ? apiBaseUrl.substring(0, idx) : apiBaseUrl;
  }

  static const int maxProductsPerStall = 100;
  static const int initialMaxStalls = 100;
}
