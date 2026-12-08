import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../screens/order_detail_screen.dart';
import 'common.dart';
import 'order_tile.dart';

typedef OrderTest = bool Function(Map<String, dynamic> order);

class OrderTab {
  const OrderTab(this.label, this.test);
  final String label;
  final OrderTest test;
}

class OrderStat {
  const OrderStat(this.label, this.icon, this.color, this.value);
  final String label;
  final IconData icon;
  final Color color;
  final String Function(List<Map<String, dynamic>> orders) value;
}

/// Liste de commandes avec onglets et chiffres clés (Paiements, Livraisons).
class FilteredOrdersPage extends StatefulWidget {
  const FilteredOrdersPage({
    super.key,
    required this.title,
    required this.subtitle,
    required this.tabs,
    this.stats = const [],
    this.showPayment = false,
    this.emptyIcon = LucideIcons.inbox,
    this.scope,
  });

  final String title;
  final String subtitle;
  final Map<String, OrderTab> tabs;
  final List<OrderStat> stats;
  final bool showPayment;
  final IconData emptyIcon;

  /// Restreint les commandes prises en compte (ex. livraisons : commandes validées).
  final OrderTest? scope;

  @override
  State<FilteredOrdersPage> createState() => _FilteredOrdersPageState();
}

class _FilteredOrdersPageState extends State<FilteredOrdersPage> {
  late Future<List<Map<String, dynamic>>> _future;
  late String _tab = widget.tabs.keys.first;

  @override
  void initState() {
    super.initState();
    _future = Data(context.read<AppState>()).orders();
  }

  Future<void> _refresh() async {
    final f = Data(context.read<AppState>()).orders();
    setState(() => _future = f);
    await f;
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        final all = (snap.data ?? const []).where(widget.scope ?? (_) => true).toList();
        final tab = widget.tabs[_tab]!;
        final list = all.where(tab.test).toList();
        return PageScaffold(
          title: widget.title,
          subtitle: widget.subtitle,
          onRefresh: _refresh,
          header: Column(
            children: [
              FilterTabs(
                tabs: {for (final e in widget.tabs.entries) e.key: '${e.value.label} (${all.where(e.value.test).length})'},
                selected: _tab,
                onSelected: (t) => setState(() => _tab = t),
              ),
              const SizedBox(height: 12),
            ],
          ),
          children: [
            if (widget.stats.isNotEmpty && snap.hasData) ...[
              Row(
                children: [
                  for (var i = 0; i < widget.stats.length; i++) ...[
                    if (i > 0) const SizedBox(width: 10),
                    Expanded(child: _statCard(context, widget.stats[i], all)),
                  ],
                ],
              ),
              const SizedBox(height: 16),
            ],
            if (snap.connectionState == ConnectionState.waiting && !snap.hasData)
              const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
            else if (snap.hasError)
              ErrorState(error: snap.error!, onRetry: _refresh)
            else if (list.isEmpty)
              EmptyState(icon: widget.emptyIcon, title: 'Rien ici pour le moment')
            else
              for (final o in list)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: OrderTile(
                    order: o,
                    showPayment: widget.showPayment,
                    onTap: () async {
                      await Navigator.of(context)
                          .push(MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: o['id'].toString())));
                      if (mounted) _refresh();
                    },
                  ),
                ),
          ],
        );
      },
    );
  }

  Widget _statCard(BuildContext context, OrderStat s, List<Map<String, dynamic>> orders) {
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          IconBadge(s.icon, color: s.color, size: 34),
          const SizedBox(height: 10),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(s.value(orders), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
          ),
          Text(s.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: Theme.of(context).hintColor, fontSize: 12)),
        ],
      ),
    );
  }
}
