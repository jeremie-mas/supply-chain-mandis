import 'dart:js_interop';

import 'package:web/web.dart' as web;

@JS('navigator.standalone')
external JSBoolean? get _iosStandalone;

/// Version web (navigateur, ou app ajoutée à l'écran d'accueil d'un iPhone).
class PlatformInfo {
  const PlatformInfo._();

  static String? get webOrigin => web.window.location.origin;

  static bool get isIosBrowser {
    final ua = web.window.navigator.userAgent;
    // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile
    return RegExp('iPhone|iPad|iPod').hasMatch(ua) ||
        (ua.contains('Macintosh') && web.window.navigator.maxTouchPoints > 1);
  }

  static bool get isInstalledWebApp =>
      (_iosStandalone?.toDart ?? false) || web.window.matchMedia('(display-mode: standalone)').matches;
}
