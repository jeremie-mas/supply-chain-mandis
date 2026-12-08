import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/platform_info.dart';
import '../core/theme.dart';
import 'deliveries_screen.dart';
import 'home_screen.dart';
import 'modules_screen.dart';
import 'notifications_screen.dart';
import 'orders_screen.dart';
import 'profile_screen.dart';
import 'stock_screen.dart';

class _Tab {
  const _Tab(this.label, this.icon, this.builder);
  final String label;
  final IconData icon;
  final WidgetBuilder builder;
}

/// Navigation principale : barre d'onglets en bas, adaptée aux modules du rôle.
class Shell extends StatefulWidget {
  const Shell({super.key});

  static void goTo(BuildContext context, int index) => context.findAncestorStateOfType<_ShellState>()?._select(index);

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int _index = 0;

  void _select(int i) => setState(() => _index = i);

  List<_Tab> _tabs(AppState s) {
    // Deuxième onglet : le module principal du rôle
    final main = s.can('orders')
        ? _Tab('Commandes', LucideIcons.shoppingCart, (_) => const OrdersScreen())
        : s.can('deliveries')
            ? _Tab('Livraisons', LucideIcons.truck, (_) => const DeliveriesScreen())
            : _Tab('Stocks', LucideIcons.boxes, (_) => const StockScreen());
    return [
      _Tab('Accueil', LucideIcons.house, (_) => const HomeScreen()),
      main,
      _Tab('Modules', LucideIcons.layoutGrid, (_) => const ModulesScreen()),
      _Tab('Alertes', LucideIcons.bell, (_) => const NotificationsScreen()),
      _Tab('Profil', LucideIcons.user, (_) => const ProfileScreen()),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final tabs = _tabs(state);
    final n = context.n;
    return Scaffold(
      body: IndexedStack(
        index: _index,
        children: [for (final t in tabs) Builder(builder: t.builder)],
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: n.card,
          border: Border(top: BorderSide(color: n.border)),
        ),
        child: SafeArea(
          top: false,
          // Flutter web ne reçoit pas la marge de sécurité d'iOS : sur iPhone, en app installée
          // depuis Safari, on réserve la place de la barre d'accueil.
          minimum: EdgeInsets.only(bottom: _iosHomeIndicator),
          child: SizedBox(
            height: 66,
            child: Row(
              children: [
                for (var i = 0; i < tabs.length; i++)
                  Expanded(
                    child: _NavItem(
                      tab: tabs[i],
                      selected: i == _index,
                      badge: i == 3 ? state.unreadNotifications : 0,
                      onTap: () {
                        _select(i);
                        if (i == 3) state.refreshUnread();
                      },
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

final double _iosHomeIndicator = PlatformInfo.isIosBrowser && PlatformInfo.isInstalledWebApp ? 22 : 0;

class _NavItem extends StatelessWidget {
  const _NavItem({required this.tab, required this.selected, required this.onTap, this.badge = 0});
  final _Tab tab;
  final bool selected;
  final VoidCallback onTap;
  final int badge;

  @override
  Widget build(BuildContext context) {
    final color = selected ? context.primary : context.n.mutedForeground;
    return InkWell(
      onTap: onTap,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Stack(
            clipBehavior: Clip.none,
            children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                decoration: BoxDecoration(
                  color: selected ? context.primary.withValues(alpha: .1) : Colors.transparent,
                  borderRadius: BorderRadius.circular(99),
                ),
                child: Icon(tab.icon, size: 22, color: color),
              ),
              if (badge > 0)
                Positioned(
                  right: 6,
                  top: -2,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                    constraints: const BoxConstraints(minWidth: 17),
                    decoration: BoxDecoration(
                      color: Palette.danger,
                      borderRadius: BorderRadius.circular(99),
                      border: Border.all(color: context.n.card, width: 1.5),
                    ),
                    child: Text(badge > 99 ? '99+' : '$badge',
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(tab.label,
              style: TextStyle(fontSize: 11.5, color: color, fontWeight: selected ? FontWeight.w700 : FontWeight.w500)),
        ],
      ),
    );
  }
}
