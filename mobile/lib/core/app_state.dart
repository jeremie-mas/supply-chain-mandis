import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'roles.dart';
import 'theme.dart';

/// Utilisateur connecté, tel que renvoyé par Django avec le jeton.
class AppUser {
  AppUser(this.raw);
  final Map<String, dynamic> raw;

  String get id => raw['id'].toString();
  String get email => (raw['email'] ?? '').toString();
  String get firstName => (raw['first_name'] ?? '').toString();
  String get lastName => (raw['last_name'] ?? '').toString();
  String get role => (raw['role'] ?? 'client_direct').toString();
  String? get paysId => raw['pays_id']?.toString();
  String? get phone => raw['phone']?.toString();
  String? get localite => raw['localite']?.toString();

  String get fullName {
    final n = '$firstName $lastName'.trim();
    return n.isNotEmpty ? n : email;
  }

  String get displayFirstName => firstName.isNotEmpty ? firstName : fullName;
}

/// État global : session, droits sur les modules, marque et thème.
class AppState extends ChangeNotifier {
  final api = Api.instance;

  AppUser? user;
  bool ready = false;
  ThemeMode themeMode = ThemeMode.system;
  List<Map<String, dynamic>> _roleModules = [];
  List<Map<String, dynamic>> _userModules = [];
  int unreadNotifications = 0;

  bool get isAuthenticated => user != null;
  String? get role => user?.role;
  // Avant connexion : identité New World, comme les pages publiques du web
  Brand get brand => user == null || hasNewWorldBranding(role) ? Brand.newWorld : Brand.mandis;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    themeMode = switch (prefs.getString('theme')) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
    api.onSessionExpired = () {
      user = null;
      notifyListeners();
    };
    await api.restore();
    if (api.session != null) {
      user = AppUser(api.session!.user);
      await _loadAccess();
    }
    ready = true;
    notifyListeners();
  }

  Future<void> signIn(String email, String password) async {
    final s = await api.signIn(email, password);
    user = AppUser(s.user);
    await _loadAccess();
    notifyListeners();
  }

  Future<void> signOut() async {
    await api.signOut();
    user = null;
    _roleModules = [];
    _userModules = [];
    unreadNotifications = 0;
    notifyListeners();
  }

  Future<void> _loadAccess() async {
    try {
      final results = await Future.wait([
        api.select('module_access', select: 'role,module_key,is_enabled'),
        api.select('view_settings',
            select: 'column_key,is_visible', filters: {'module_key': 'eq.app_modules', 'user_id': 'eq.${user!.id}'}),
      ]);
      _roleModules = results[0];
      _userModules = results[1];
    } catch (_) {
      // Sans réseau : modules par défaut du rôle
    }
    await refreshUnread();
  }

  Future<void> refreshUnread() async {
    if (user == null) return;
    try {
      final rows = await api.select('notifications',
          select: 'id', filters: {'user_id': 'eq.${user!.id}', 'is_read': 'eq.false'});
      unreadNotifications = rows.length;
      notifyListeners();
    } catch (_) {}
  }

  bool can(String module) =>
      hasModuleAccess(role: role, module: module, roleRows: _roleModules, userRows: _userModules);

  Future<void> setThemeMode(ThemeMode mode) async {
    themeMode = mode;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('theme', switch (mode) { ThemeMode.light => 'light', ThemeMode.dark => 'dark', _ => 'system' });
  }

  Future<void> updateProfile(Map<String, dynamic> changes) async {
    await api.update('profiles', changes, {'user_id': 'eq.${user!.id}'});
    await api.updateStoredUser(changes);
    user = AppUser(api.session!.user);
    notifyListeners();
  }
}
