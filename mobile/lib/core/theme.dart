import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Thème de la plateforme web (src/index.css, bloc [data-brand]) :
/// fond gris clair, cartes blanches bordées, rayon 14 px, police Plus Jakarta Sans,
/// et une seule couleur d'accent selon la marque.
enum Brand { mandis, newWorld }

class Palette {
  const Palette._();
  static const mandis = Color(0xFFF07800); // hsl(30 100% 47%)
  static const newWorld = Color(0xFF1D44E8); // hsl(229 82% 51%)

  static const success = Color(0xFF29A36A); // hsl(152 60% 40%)
  static const warning = Color(0xFFF59E0B); // hsl(38 92% 50%)
  static const danger = Color(0xFFDC2626); // hsl(0 72% 51%)
  static const info = Color(0xFF1A9FE0); // hsl(200 80% 50%)
  static const violet = Color(0xFF7C3AED);
}

/// Couleurs neutres du web, en clair et en sombre.
class Neutrals extends ThemeExtension<Neutrals> {
  const Neutrals({
    required this.background,
    required this.card,
    required this.foreground,
    required this.muted,
    required this.mutedForeground,
    required this.border,
  });

  final Color background, card, foreground, muted, mutedForeground, border;

  static const light = Neutrals(
    background: Color(0xFFF3F4F6), // 220 14% 96%
    card: Colors.white,
    foreground: Color(0xFF0F172A), // 222 47% 11%
    muted: Color(0xFFF3F4F6),
    mutedForeground: Color(0xFF6B7280), // 220 9% 46%
    border: Color(0xFFE5E7EB), // 220 13% 91%
  );

  static const dark = Neutrals(
    background: Color(0xFF111318), // 224 18% 8%
    card: Color(0xFF1A1D24), // 224 16% 12%
    foreground: Color(0xFFEDEEF1),
    muted: Color(0xFF23262E),
    mutedForeground: Color(0xFF969CA8),
    border: Color(0xFF2D3039),
  );

  @override
  Neutrals copyWith() => this;

  @override
  Neutrals lerp(ThemeExtension<Neutrals>? other, double t) => t < .5 ? this : (other as Neutrals? ?? this);
}

extension ThemeX on BuildContext {
  Neutrals get n => Theme.of(this).extension<Neutrals>()!;
  Color get primary => Theme.of(this).colorScheme.primary;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
}

const radius = 14.0;

ThemeData buildTheme(Brand brand, Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final n = dark ? Neutrals.dark : Neutrals.light;
  final base = brand == Brand.mandis ? Palette.mandis : Palette.newWorld;
  final primary = dark ? Color.lerp(base, Colors.white, .12)! : base;

  final scheme = ColorScheme.fromSeed(seedColor: base, brightness: brightness).copyWith(
    primary: primary,
    onPrimary: Colors.white,
    surface: n.card,
    onSurface: n.foreground,
    error: Palette.danger,
    outline: n.border,
    outlineVariant: n.border,
  );

  final text = GoogleFonts.plusJakartaSansTextTheme(ThemeData(brightness: brightness).textTheme)
      .apply(bodyColor: n.foreground, displayColor: n.foreground);

  OutlineInputBorder border(Color c, [double w = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide(color: c, width: w));

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: n.background,
    textTheme: text,
    extensions: [n],
    splashFactory: InkRipple.splashFactory,
    appBarTheme: AppBarTheme(
      backgroundColor: n.background,
      surfaceTintColor: Colors.transparent,
      foregroundColor: n.foreground,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: text.titleLarge?.copyWith(fontWeight: FontWeight.w700, fontSize: 20),
    ),
    cardTheme: CardThemeData(
      color: n.card,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius), side: BorderSide(color: n.border)),
    ),
    dividerTheme: DividerThemeData(color: n.border, space: 1, thickness: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: n.card,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      hintStyle: TextStyle(color: n.mutedForeground, fontSize: 14),
      labelStyle: TextStyle(color: n.mutedForeground),
      prefixIconColor: n.mutedForeground,
      border: border(n.border),
      enabledBorder: border(n.border),
      focusedBorder: border(primary, 1.6),
      errorBorder: border(Palette.danger),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: primary,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(50),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: text.labelLarge?.copyWith(fontWeight: FontWeight.w600, fontSize: 15),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: n.foreground,
        minimumSize: const Size.fromHeight(50),
        side: BorderSide(color: n.border),
        backgroundColor: n.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: text.labelLarge?.copyWith(fontWeight: FontWeight.w600, fontSize: 15),
      ),
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: primary)),
    chipTheme: ChipThemeData(
      backgroundColor: n.card,
      selectedColor: primary,
      side: BorderSide(color: n.border),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      labelStyle: text.labelLarge?.copyWith(fontWeight: FontWeight.w600),
      showCheckmark: false,
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: n.card,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: primary),
  );
}
