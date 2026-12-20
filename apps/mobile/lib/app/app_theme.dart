import 'package:flutter/material.dart';

class AppColors {
  static const Color primaryRed = Color(0xFFC91D22);
  static const Color primaryDark = Color(0xFF9F1018);
  static const Color secondaryGold = Color(0xFFFFD34E);
  static const Color secondarySoft = Color(0xFFFFF0D2);
  static const Color backgroundCream = Color(0xFFFFFBF5);
  static const Color cardBorder = Color(0xFFF0E6DC);
  static const Color textPrimary = Color(0xFF1F1A17);
  static const Color textSecondary = Color(0xFF6B5E57);
  static const Color activeBg = Color(0xFFE1F4E5);
  static const Color activeText = Color(0xFF136F36);
  static const Color warningBg = Color(0xFFFFF4D6);
  static const Color warningText = Color(0xFF945B00);
  static const Color dangerBg = Color(0xFFFFE2E2);
  static const Color dangerText = Color(0xFFB41E22);
  static const Color neutralBg = Color(0xFFF0ECE9);
  static const Color neutralText = Color(0xFF5A524C);
}

ThemeData buildAppTheme() {
  return ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(
      seedColor: AppColors.primaryRed,
      primary: AppColors.primaryRed,
      secondary: AppColors.secondaryGold,
      surface: Colors.white,
    ),
    scaffoldBackgroundColor: AppColors.backgroundCream,
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.primaryRed,
      foregroundColor: Colors.white,
      centerTitle: false,
      elevation: 0,
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.cardBorder),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: AppColors.secondarySoft,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontSize: 12,
          fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
          color: selected ? AppColors.primaryRed : AppColors.textSecondary,
        );
      }),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.primaryRed,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.primaryRed,
        minimumSize: const Size(0, 46),
        side: const BorderSide(color: AppColors.primaryRed),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: AppColors.cardBorder),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: AppColors.cardBorder),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: AppColors.primaryRed, width: 1.5),
      ),
    ),
  );
}
