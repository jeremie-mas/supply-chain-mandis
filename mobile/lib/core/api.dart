import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'platform_info.dart';

/// Adresse du backend Django.
/// À fournir au lancement : `flutter run --dart-define=API_URL=https://mondomaine.com`.
/// Par défaut :
///  - version web : le domaine qui sert l'app (en production, Caddy sert l'app sur /m/ et l'API sur le même domaine) ;
///  - émulateur Android : 10.0.2.2, l'adresse de la machine hôte vue depuis l'émulateur ;
///  - sinon localhost.
String get apiOrigin {
  const fromEnv = String.fromEnvironment('API_URL');
  if (fromEnv.isNotEmpty) return fromEnv.replaceAll(RegExp(r'/$'), '');
  if (kIsWeb && PlatformInfo.webOrigin != null) return PlatformInfo.webOrigin!;
  if (defaultTargetPlatform == TargetPlatform.android) return 'http://10.0.2.2:8000';
  return 'http://localhost:8000';
}

class ApiException implements Exception {
  ApiException(this.message, [this.status]);
  final String message;
  final int? status;
  @override
  String toString() => message;
}

/// Session JWT Django : accès 1 h, rafraîchissement 7 j.
class Session {
  Session({required this.access, required this.refresh, required this.user});
  String access;
  String refresh;
  Map<String, dynamic> user;

  Map<String, dynamic> toJson() => {'access': access, 'refresh': refresh, 'user': user};
  static Session fromJson(Map<String, dynamic> j) =>
      Session(access: j['access'], refresh: j['refresh'], user: Map<String, dynamic>.from(j['user']));
}

/// Client du backend Django, avec la même API que le web :
///   /api/v1/auth/…      connexion, mot de passe
///   /rest/v1/{table}    lecture et écriture au format PostgREST (filtres `col=eq.valeur`)
///   /rest/v1/rpc/{fn}   fonctions
/// Les droits sont appliqués par Django (règles d'accès par rôle), comme pour le web.
class Api {
  Api._();
  static final Api instance = Api._();
  static const _storageKey = 'mandis.session';

  Session? session;
  VoidCallback? onSessionExpired;
  Future<bool>? _refreshing;

  String get _auth => '$apiOrigin/api/v1/auth';
  String get _rest => '$apiOrigin/rest/v1';

  // ------------------------------------------------------------ session

  Future<void> restore() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_storageKey);
    if (raw == null) return;
    try {
      session = Session.fromJson(jsonDecode(raw));
    } catch (_) {
      await prefs.remove(_storageKey);
    }
  }

  Future<void> _save() async {
    final prefs = await SharedPreferences.getInstance();
    if (session == null) {
      await prefs.remove(_storageKey);
    } else {
      await prefs.setString(_storageKey, jsonEncode(session!.toJson()));
    }
  }

  Future<Session> signIn(String email, String password) async {
    final res = await http.post(
      Uri.parse('$_auth/token/'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email.trim(), 'password': password}),
    );
    final body = _decode(res);
    if (res.statusCode == 401) throw ApiException('Email ou mot de passe incorrect.', 401);
    if (res.statusCode >= 400) throw ApiException(_message(body, 'Connexion impossible.'), res.statusCode);
    session = Session(access: body['access'], refresh: body['refresh'], user: Map<String, dynamic>.from(body['user']));
    await _save();
    return session!;
  }

  Future<void> signOut() async {
    final refresh = session?.refresh;
    if (refresh != null) {
      try {
        await _send('POST', Uri.parse('$_auth/logout/'), body: {'refresh': refresh});
      } catch (_) {}
    }
    session = null;
    await _save();
  }

  Future<void> requestPasswordReset(String email) async {
    final res = await http.post(
      Uri.parse('$_auth/password/reset/'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email.trim()}),
    );
    if (res.statusCode >= 400) throw ApiException(_message(_decode(res), 'Envoi impossible.'), res.statusCode);
  }

  Future<void> changePassword(String password) async {
    await _send('POST', Uri.parse('$_auth/me/password/'), body: {'password': password});
  }

  Future<void> updateStoredUser(Map<String, dynamic> changes) async {
    if (session == null) return;
    session!.user = {...session!.user, ...changes};
    await _save();
  }

  Future<bool> _refresh() {
    final current = session;
    if (current == null) return Future.value(false);
    return _refreshing ??= () async {
      try {
        final res = await http.post(
          Uri.parse('$_auth/token/refresh/'),
          headers: {'Content-Type': 'application/json'},
          body: jsonEncode({'refresh': current.refresh}),
        );
        if (res.statusCode >= 400) {
          session = null;
          await _save();
          onSessionExpired?.call();
          return false;
        }
        final body = jsonDecode(res.body);
        current.access = body['access'];
        if (body['refresh'] != null) current.refresh = body['refresh'];
        await _save();
        return true;
      } catch (_) {
        return false;
      } finally {
        _refreshing = null;
      }
    }();
  }

  // ------------------------------------------------------------ requêtes

  Future<dynamic> _send(String method, Uri uri, {Object? body, Map<String, String>? headers}) async {
    Future<http.Response> go() {
      final h = <String, String>{
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (session != null) 'Authorization': 'Bearer ${session!.access}',
        ...?headers,
      };
      final encoded = body == null ? null : jsonEncode(body);
      switch (method) {
        case 'GET':
          return http.get(uri, headers: h);
        case 'PATCH':
          return http.patch(uri, headers: h, body: encoded);
        case 'DELETE':
          return http.delete(uri, headers: h);
        default:
          return http.post(uri, headers: h, body: encoded);
      }
    }

    var res = await go().timeout(const Duration(seconds: 25));
    if (res.statusCode == 401 && session != null && await _refresh()) {
      res = await go().timeout(const Duration(seconds: 25));
    }
    final decoded = _decode(res);
    if (res.statusCode >= 400) {
      throw ApiException(
        res.statusCode == 403 ? 'Action non autorisée pour votre profil.' : _message(decoded, 'Erreur ${res.statusCode}'),
        res.statusCode,
      );
    }
    return decoded;
  }

  /// Lecture d'une table : `select('orders', select: '*,order_items(*)', filters: {'status': 'eq.livree'})`.
  Future<List<Map<String, dynamic>>> select(
    String table, {
    String select = '*',
    Map<String, String> filters = const {},
    String? order,
    int? limit,
  }) async {
    final params = <String, String>{'select': select, ...filters};
    if (order != null) params['order'] = order;
    if (limit != null) params['limit'] = '$limit';
    final data = await _send('GET', Uri.parse('$_rest/$table').replace(queryParameters: params));
    return (data as List? ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  Future<List<Map<String, dynamic>>> insert(String table, Object rows) async {
    final data = await _send('POST', Uri.parse('$_rest/$table').replace(queryParameters: {'select': '*'}),
        body: rows, headers: {'Prefer': 'return=representation'});
    if (data is List) return data.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    if (data is Map) return [Map<String, dynamic>.from(data)];
    return [];
  }

  Future<List<Map<String, dynamic>>> update(String table, Map<String, dynamic> values, Map<String, String> filters) async {
    final data = await _send('PATCH', Uri.parse('$_rest/$table').replace(queryParameters: {'select': '*', ...filters}),
        body: values, headers: {'Prefer': 'return=representation'});
    if (data is List) return data.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    return [];
  }

  Future<dynamic> rpc(String fn, [Map<String, dynamic> args = const {}]) =>
      _send('POST', Uri.parse('$_rest/rpc/$fn'), body: args);

  // ------------------------------------------------------------ utilitaires

  dynamic _decode(http.Response res) {
    if (res.body.isEmpty) return null;
    try {
      return jsonDecode(utf8.decode(res.bodyBytes));
    } catch (_) {
      return {'message': res.body};
    }
  }

  String _message(dynamic body, String fallback) {
    if (body == null) return fallback;
    if (body is String) return body;
    if (body is Map) {
      for (final k in ['error', 'message', 'detail']) {
        if (body[k] != null) return body[k].toString();
      }
      if (body.isNotEmpty) {
        final first = body.values.first;
        return first is List && first.isNotEmpty ? first.first.toString() : first.toString();
      }
    }
    return fallback;
  }
}
