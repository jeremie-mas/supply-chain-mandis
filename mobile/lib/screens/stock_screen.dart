import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/theme.dart';
import '../widgets/common.dart';

class StockScreen extends StatefulWidget {
  const StockScreen({super.key});

  @override
  State<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends State<StockScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  String _tab = 'all';
  String _q = '';

  @override
  void initState() {
    super.initState();
    _future = Data(context.read<AppState>()).stock();
  }

  Future<void> _refresh() async {
    final f = Data(context.read<AppState>()).stock();
    setState(() => _future = f);
    await f;
  }

  bool _low(Map<String, dynamic> s) => (s['quantite'] as num? ?? 0) <= (s['seuil_min'] as num? ?? 0);

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        final all = snap.data ?? const [];
        final low = all.where(_low).length;
        final list = all.where((s) {
          if (_tab == 'low' && !_low(s)) return false;
          if (_tab == 'ok' && _low(s)) return false;
          final p = s['product'] as Map?;
          return _q.isEmpty || '${p?['name']} ${p?['reference']} ${s['entrepot']}'.toLowerCase().contains(_q.toLowerCase());
        }).toList();
        return PageScaffold(
          title: 'Stocks',
          subtitle: 'Niveaux par produit et entrepôt',
          onRefresh: _refresh,
          header: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                child: TextField(
                  onChanged: (v) => setState(() => _q = v),
                  decoration: const InputDecoration(hintText: 'Produit, référence, entrepôt…', prefixIcon: Icon(LucideIcons.search, size: 18)),
                ),
              ),
              FilterTabs(
                tabs: {'all': 'Tous (${all.length})', 'low': 'En alerte ($low)', 'ok': 'Suffisants (${all.length - low})'},
                selected: _tab,
                onSelected: (t) => setState(() => _tab = t),
              ),
              const SizedBox(height: 12),
            ],
          ),
          children: [
            if (snap.connectionState == ConnectionState.waiting && !snap.hasData)
              const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
            else if (snap.hasError)
              ErrorState(error: snap.error!, onRetry: _refresh)
            else if (list.isEmpty)
              const EmptyState(icon: LucideIcons.boxes, title: 'Aucun stock')
            else
              for (final s in list) Padding(padding: const EdgeInsets.only(bottom: 10), child: _tile(s)),
          ],
        );
      },
    );
  }

  Widget _tile(Map<String, dynamic> s) {
    final p = s['product'] as Map? ?? {};
    final qty = (s['quantite'] as num? ?? 0);
    final min = (s['seuil_min'] as num? ?? 0);
    final low = _low(s);
    final color = qty == 0 ? Palette.danger : low ? Palette.warning : Palette.success;
    final ratio = min <= 0 ? 1.0 : (qty / (min * 3)).clamp(0.0, 1.0).toDouble();
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        children: [
          Row(
            children: [
              IconBadge(low ? LucideIcons.triangleAlert : LucideIcons.package, color: color, size: 42),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${p['name'] ?? 'Produit'}${(p['sous_type'] ?? '').toString().isNotEmpty ? ' ${p['sous_type']}' : ''}',
                        style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text('${s['entrepot'] ?? ''} · ${(s['pays_id'] ?? '').toString().toUpperCase()}',
                        style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(formatNumber(qty), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: color)),
                  Text(p['unite']?.toString() ?? 'unités', style: TextStyle(color: context.n.mutedForeground, fontSize: 11.5)),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(9),
            child: LinearProgressIndicator(value: ratio, minHeight: 6, color: color, backgroundColor: context.n.muted),
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Text('Seuil d\'alerte : ${formatNumber(min)}', style: TextStyle(color: context.n.mutedForeground, fontSize: 11.5)),
              const Spacer(),
              if (low) Text(qty == 0 ? 'Rupture' : 'Stock bas', style: TextStyle(color: color, fontSize: 11.5, fontWeight: FontWeight.w700)),
            ],
          ),
        ],
      ),
    );
  }
}
