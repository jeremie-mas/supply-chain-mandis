import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/theme.dart';
import '../widgets/common.dart';

const _kinds = {'pdv': 'Point de vente', 'boutique': 'Boutique', 'showroom': 'Showroom'};

class SubscriptionsScreen extends StatefulWidget {
  const SubscriptionsScreen({super.key});

  @override
  State<SubscriptionsScreen> createState() => _SubscriptionsScreenState();
}

class _SubscriptionsScreenState extends State<SubscriptionsScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  String _tab = 'all';

  @override
  void initState() {
    super.initState();
    _future = Data(context.read<AppState>()).subscriptions();
  }

  Future<void> _refresh() async {
    final f = Data(context.read<AppState>()).subscriptions();
    setState(() => _future = f);
    await f;
  }

  bool _test(String tab, Map<String, dynamic> r) => switch (tab) {
        'pending' => ['en_attente', 'validee_do'].contains(r['status']),
        'ok' => ['validee', 'validee_ventes'].contains(r['status']),
        'ko' => r['status'] == 'refusee',
        _ => true,
      };

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        final all = snap.data ?? const [];
        final list = all.where((r) => _test(_tab, r)).toList();
        const labels = {'all': 'Tous', 'pending': 'En attente', 'ok': 'Validés', 'ko': 'Refusés'};
        return PageScaffold(
          title: 'Abonnements',
          subtitle: 'Abonnements clients enregistrés',
          onRefresh: _refresh,
          header: Column(
            children: [
              FilterTabs(
                tabs: {for (final e in labels.entries) e.key: '${e.value} (${all.where((r) => _test(e.key, r)).length})'},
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
              const EmptyState(
                icon: LucideIcons.tv,
                title: 'Aucun abonnement',
                message: 'L\'enregistrement d\'un abonnement se fait pour l\'instant sur la plateforme web.',
              )
            else
              for (final r in list) Padding(padding: const EdgeInsets.only(bottom: 10), child: _tile(r)),
          ],
        );
      },
    );
  }

  Widget _tile(Map<String, dynamic> r) {
    final st = subscriptionStatus(r['status']);
    final details = [
      _kinds[r['kind']] ?? r['kind'],
      if (r['formula'] != null) r['formula'].toString().toUpperCase(),
      if (r['duration'] != null) r['duration'],
    ].whereType<String>().join(' · ');
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              IconBadge(LucideIcons.tv, color: st.color, size: 42),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(r['client_name']?.toString() ?? '—', style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text(details, style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
                  ],
                ),
              ),
              StatusPill(st, dense: true),
            ],
          ),
          const SizedBox(height: 10),
          Divider(color: context.n.border),
          const SizedBox(height: 6),
          Row(
            children: [
              if (r['decoder_number'] != null) ...[
                Icon(LucideIcons.hash, size: 13, color: context.n.mutedForeground),
                const SizedBox(width: 4),
                Text(r['decoder_number'].toString(), style: TextStyle(color: context.n.mutedForeground, fontSize: 12)),
                const SizedBox(width: 12),
              ],
              Icon(LucideIcons.calendar, size: 13, color: context.n.mutedForeground),
              const SizedBox(width: 4),
              Text(formatDate(r['created_at']), style: TextStyle(color: context.n.mutedForeground, fontSize: 12)),
              const Spacer(),
              if (r['created_by_name'] != null)
                Flexible(
                  child: Text(r['created_by_name'].toString(),
                      overflow: TextOverflow.ellipsis, style: TextStyle(color: context.n.mutedForeground, fontSize: 12)),
                ),
            ],
          ),
          if (r['status'] == 'refusee' && r['refusal_reason'] != null) ...[
            const SizedBox(height: 8),
            Text('Motif : ${r['refusal_reason']}', style: const TextStyle(color: Palette.danger, fontSize: 12.5)),
          ],
        ],
      ),
    );
  }
}
