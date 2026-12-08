import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/brand_panel.dart';
import '../widgets/common.dart';
import '../widgets/order_tile.dart';
import 'deliveries_screen.dart';
import 'new_order_screen.dart';
import 'order_detail_screen.dart';
import 'orders_screen.dart';
import 'payments_screen.dart';
import 'shell.dart';
import 'stock_screen.dart';
import 'subscriptions_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late Future<List<Map<String, dynamic>>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<Map<String, dynamic>>> _load() {
    final s = context.read<AppState>();
    if (!s.can('orders') && !s.can('deliveries') && !s.can('payments')) return Future.value([]);
    return Data(s).orders();
  }

  Future<void> _refresh() async {
    final f = _load();
    setState(() => _future = f);
    await f;
    if (mounted) context.read<AppState>().refreshUnread();
  }

  String _greeting() {
    final h = DateTime.now().hour;
    if (h < 12) return 'Bonjour';
    if (h < 18) return 'Bon après-midi';
    return 'Bonsoir';
  }

  void _open(Widget page) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
    if (mounted) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final user = s.user!;
    return Scaffold(
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _future,
          builder: (context, snap) {
            final orders = snap.data ?? const [];
            final todo = orders.where((o) => OrderActions(user.role, user.id, o).any).toList();
            return ListView(
              padding: EdgeInsets.zero,
              physics: const AlwaysScrollableScrollPhysics(),
              children: [
                _Header(
                  greeting: _greeting(),
                  user: user,
                  unread: s.unreadNotifications,
                  metric: _metric(user, orders, todo, snap.connectionState == ConnectionState.waiting),
                  onBell: () => Shell.goTo(context, 3),
                ),
                Transform.translate(
                  offset: const Offset(0, -26),
                  child: Container(
                    decoration: BoxDecoration(
                      color: context.n.background,
                      borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                    ),
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 40),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Center(
                          child: Container(
                            width: 40,
                            height: 4,
                            decoration: BoxDecoration(color: context.primary.withValues(alpha: .35), borderRadius: BorderRadius.circular(9)),
                          ),
                        ),
                        const SizedBox(height: 18),
                        _QuickActions(actions: _actions(s, todo.length)),
                        if (todo.isNotEmpty) ...[
                          const SizedBox(height: 16),
                          _TodoBanner(
                            count: todo.length,
                            hint: _todoHint(user.role),
                            onTap: () {
                              OrdersScreen.requestFilter('todo');
                              Shell.goTo(context, 1);
                            },
                          ),
                        ],
                        if (snap.hasError) ...[
                          const SizedBox(height: 16),
                          ErrorState(error: snap.error!, onRetry: _refresh),
                        ] else if (s.can('orders')) ...[
                          const SizedBox(height: 22),
                          SectionTitle('Dernières commandes', action: orders.isEmpty ? null : 'Tout voir', onAction: () => Shell.goTo(context, 1)),
                          if (snap.connectionState == ConnectionState.waiting && orders.isEmpty)
                            const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))
                          else if (orders.isEmpty)
                            const AppCard(
                              child: EmptyState(
                                icon: LucideIcons.inbox,
                                title: 'Aucune commande',
                                message: 'Vos commandes apparaîtront ici.',
                              ),
                            )
                          else
                            for (final o in orders.take(5))
                              Padding(
                                padding: const EdgeInsets.only(bottom: 10),
                                child: OrderTile(order: o, onTap: () => _open(OrderDetailScreen(orderId: o['id'].toString()))),
                              ),
                        ],
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  _Metric _metric(AppUser user, List<Map<String, dynamic>> orders, List<Map<String, dynamic>> todo, bool loading) {
    final active = orders.where((o) => o['status'] != 'annulee');
    if (user.role == 'comptable') {
      final pending = orders.where((o) => o['payment_status'] == 'en_attente_validation');
      return _Metric('Paiements à valider', formatCFA(pending.fold<num>(0, (s, o) => s + (o['total'] ?? 0))),
          '${pending.length} paiement${pending.length > 1 ? 's' : ''} en attente', loading);
    }
    if (user.role == 'responsable_logistique') {
      final toShip = todo.length;
      final transit = orders.where((o) => o['status'] == 'en_livraison').length;
      return _Metric('Commandes à expédier', '$toShip', '$transit en cours de livraison', loading);
    }
    final total = active.fold<num>(0, (s, o) => s + (o['total'] ?? 0));
    final inProgress = active.where((o) => o['status'] != 'livree').length;
    return _Metric(
      isSelfOrderer(user.role) ? 'Total de vos commandes' : "Chiffre d'affaires",
      formatCFA(total),
      '$inProgress commande${inProgress > 1 ? 's' : ''} en cours',
      loading,
    );
  }

  String _todoHint(String role) {
    if (canValidatePayment(role)) return 'Paiements soumis à valider';
    if (canValidateDO(role) || canValidateVentes(role)) return 'Commandes en attente de votre validation';
    if (canShip(role)) return 'Commandes prêtes à expédier';
    return 'Paiements à faire ou réceptions à confirmer';
  }

  List<_Action> _actions(AppState s, int todo) {
    final role = s.role;
    final list = <_Action>[
      if (s.can('orders') && canCreateOrder(role))
        _Action(LucideIcons.plus, 'Commander', 'Nouvelle commande', Palette.success, () => _open(const NewOrderScreen())),
      if (s.can('orders') && (canValidateDO(role) || canValidateVentes(role)))
        _Action(LucideIcons.shieldCheck, 'Valider', 'Commandes', const Color(0xFF4F46E5), () {
          OrdersScreen.requestFilter('todo');
          Shell.goTo(context, 1);
        }, badge: todo),
      if (s.can('payments'))
        _Action(LucideIcons.creditCard, 'Paiements', canValidatePayment(role) ? 'À valider' : 'Payer, suivre',
            const Color(0xFF7C3AED), () => _open(const PaymentsScreen()),
            badge: canValidatePayment(role) ? todo : null),
      if (s.can('deliveries'))
        _Action(LucideIcons.truck, 'Livraisons', canShip(role) ? 'À expédier' : 'Suivi des envois', const Color(0xFF0891B2),
            () => _open(const DeliveriesScreen()), badge: canShip(role) ? todo : null),
      if (s.can('inventory'))
        _Action(LucideIcons.boxes, 'Stocks', 'Niveaux par produit', Palette.warning, () => _open(const StockScreen())),
      if (s.can('subscriptions'))
        _Action(LucideIcons.tv, 'Abonnements', 'Clients abonnés', Palette.danger, () => _open(const SubscriptionsScreen())),
      if (s.can('orders'))
        _Action(LucideIcons.shoppingCart, 'Commandes', 'Toutes les commandes', context.primary, () => Shell.goTo(context, 1)),
    ];
    return list.take(4).toList();
  }
}

class _Metric {
  const _Metric(this.label, this.value, this.hint, this.loading);
  final String label, value, hint;
  final bool loading;
}

class _Header extends StatelessWidget {
  const _Header({required this.greeting, required this.user, required this.unread, required this.metric, required this.onBell});
  final String greeting;
  final AppUser user;
  final int unread;
  final _Metric metric;
  final VoidCallback onBell;

  @override
  Widget build(BuildContext context) {
    return BrandPanel(
      bottomRadius: 0,
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 58),
          child: Column(
            children: [
              Row(
                children: [
                  InitialsAvatar(initials(user.firstName, user.lastName, user.email), size: 50, inverted: true),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('$greeting 👋',
                            style: TextStyle(color: Colors.white.withValues(alpha: .85), fontSize: 13, fontWeight: FontWeight.w500)),
                        Text(user.displayFirstName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w700)),
                      ],
                    ),
                  ),
                  _GlassButton(icon: LucideIcons.bell, badge: unread, onTap: onBell),
                ],
              ),
              const SizedBox(height: 26),
              Text(metric.label, style: TextStyle(color: Colors.white.withValues(alpha: .85), fontSize: 14)),
              const SizedBox(height: 6),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(metric.loading ? '…' : metric.value,
                    style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w800, letterSpacing: -.8)),
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: .14),
                  borderRadius: BorderRadius.circular(99),
                  border: Border.all(color: Colors.white.withValues(alpha: .28)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(LucideIcons.activity, size: 15, color: Colors.white),
                    const SizedBox(width: 8),
                    Text('${roleLabel(user.role)} · ${metric.hint}',
                        style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GlassButton extends StatelessWidget {
  const _GlassButton({required this.icon, required this.onTap, this.badge = 0});
  final IconData icon;
  final VoidCallback onTap;
  final int badge;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: .16),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.white.withValues(alpha: .28)),
            ),
            child: Icon(icon, color: Colors.white, size: 22),
          ),
          if (badge > 0)
            Positioned(
              right: -3,
              top: -3,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(color: Palette.danger, borderRadius: BorderRadius.circular(99), border: Border.all(color: Colors.white, width: 1.5)),
                child: Text('$badge', style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700)),
              ),
            ),
        ],
      ),
    );
  }
}

class _Action {
  const _Action(this.icon, this.title, this.subtitle, this.color, this.onTap, {this.badge});
  final IconData icon;
  final String title, subtitle;
  final Color color;
  final VoidCallback onTap;
  final int? badge;
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.actions});
  final List<_Action> actions;

  @override
  Widget build(BuildContext context) {
    if (actions.isEmpty) return const SizedBox.shrink();
    return GridView(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      // Hauteur fixe : la carte garde la taille de son contenu, quelle que soit la largeur de l'écran
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 12,
        crossAxisSpacing: 12,
        mainAxisExtent: 128,
      ),
      children: [
        for (final a in actions)
          ActionCard(icon: a.icon, title: a.title, subtitle: a.subtitle, color: a.color, onTap: a.onTap, badge: a.badge),
      ],
    );
  }
}

class _TodoBanner extends StatelessWidget {
  const _TodoBanner({required this.count, required this.hint, required this.onTap});
  final int count;
  final String hint;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: BrandPanel(
        radiusAll: 18,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                child: Center(
                  child: Text('$count', style: TextStyle(color: context.primary, fontSize: 18, fontWeight: FontWeight.w800)),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('À traiter', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 16)),
                    const SizedBox(height: 2),
                    Text(hint, style: TextStyle(color: Colors.white.withValues(alpha: .85), fontSize: 12.5)),
                  ],
                ),
              ),
              const Text('Voir', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
              const Icon(LucideIcons.chevronRight, color: Colors.white, size: 18),
            ],
          ),
        ),
      ),
    );
  }
}
