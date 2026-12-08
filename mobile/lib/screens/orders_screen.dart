import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/roles.dart';
import '../widgets/common.dart';
import '../widgets/order_tile.dart';
import 'new_order_screen.dart';
import 'order_detail_screen.dart';

class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key});

  /// Filtre demandé depuis un autre écran (ex. « À traiter » sur l'accueil).
  static final _requested = ValueNotifier<String?>(null);
  static void requestFilter(String filter) => _requested.value = filter;

  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  String _filter = 'all';
  String _search = '';
  bool _searching = false;

  static const _tabs = {
    'all': 'Toutes',
    'todo': 'À traiter',
    'progress': 'En cours',
    'livree': 'Livrées',
    'annulee': 'Annulées',
  };

  @override
  void initState() {
    super.initState();
    _future = Data(context.read<AppState>()).orders();
    OrdersScreen._requested.addListener(_onRequest);
    _onRequest();
  }

  @override
  void dispose() {
    OrdersScreen._requested.removeListener(_onRequest);
    super.dispose();
  }

  void _onRequest() {
    final f = OrdersScreen._requested.value;
    if (f == null) return;
    OrdersScreen._requested.value = null;
    setState(() => _filter = f);
    _refresh();
  }

  Future<void> _refresh() async {
    final f = Data(context.read<AppState>()).orders();
    setState(() => _future = f);
    await f;
  }

  bool _match(Map<String, dynamic> o, AppUser user) {
    final status = o['status'];
    final byTab = switch (_filter) {
      'todo' => OrderActions(user.role, user.id, o).any,
      'progress' => !['livree', 'annulee'].contains(status),
      'livree' => status == 'livree',
      'annulee' => status == 'annulee',
      _ => true,
    };
    if (!byTab) return false;
    if (_search.isEmpty) return true;
    final q = _search.toLowerCase();
    return '${o['order_number']} ${o['client']}'.toLowerCase().contains(q);
  }

  Future<void> _open(Widget page) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
    if (mounted) _refresh();
  }

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final user = s.user!;
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        final all = snap.data ?? const [];
        final list = all.where((o) => _match(o, user)).toList();
        return PageScaffold(
          title: 'Commandes',
          subtitle: isSelfOrderer(user.role) ? 'Vos commandes et leur avancement' : '${all.length} commande${all.length > 1 ? 's' : ''}',
          onRefresh: _refresh,
          actions: [
            IconButton(
              onPressed: () => setState(() {
                _searching = !_searching;
                if (!_searching) _search = '';
              }),
              icon: Icon(_searching ? LucideIcons.x : LucideIcons.search),
            ),
          ],
          floating: canCreateOrder(user.role)
              ? FloatingActionButton.extended(
                  onPressed: () => _open(const NewOrderScreen()),
                  icon: const Icon(LucideIcons.plus),
                  label: const Text('Commander', style: TextStyle(fontWeight: FontWeight.w700)),
                )
              : null,
          header: Column(
            children: [
              if (_searching)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                  child: TextField(
                    autofocus: true,
                    onChanged: (v) => setState(() => _search = v),
                    decoration: const InputDecoration(
                      hintText: 'N° de commande ou client…',
                      prefixIcon: Icon(LucideIcons.search, size: 18),
                    ),
                  ),
                ),
              FilterTabs(tabs: _tabs, selected: _filter, onSelected: (f) => setState(() => _filter = f)),
              const SizedBox(height: 12),
            ],
          ),
          children: [
            if (snap.connectionState == ConnectionState.waiting && all.isEmpty)
              const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
            else if (snap.hasError)
              ErrorState(error: snap.error!, onRetry: _refresh)
            else if (list.isEmpty)
              EmptyState(
                icon: LucideIcons.inbox,
                title: _filter == 'todo' ? 'Rien à traiter' : 'Aucune commande',
                message: _filter == 'todo' ? 'Vous êtes à jour 🎉' : null,
              )
            else
              for (final o in list)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: OrderTile(order: o, onTap: () => _open(OrderDetailScreen(orderId: o['id'].toString()))),
                ),
          ],
        );
      },
    );
  }
}
