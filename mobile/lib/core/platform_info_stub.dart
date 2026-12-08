/// Version Android / iOS native : pas de navigateur.
class PlatformInfo {
  const PlatformInfo._();

  /// Adresse de la page web qui sert l'app (null hors navigateur).
  static String? get webOrigin => null;

  /// Navigateur d'iPhone ou d'iPad.
  static bool get isIosBrowser => false;

  /// App web ouverte depuis l'écran d'accueil (mode « application »).
  static bool get isInstalledWebApp => false;
}
