import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/theme.dart';
import '../widgets/common.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  String _tab = 'all';

  Data get _data => Data(context.read<AppState>());

  @override
  void initState() {
    super.initState();
    _future = _data.notifications();
  }

  Future<void> _refresh() async {
    final f = _data.notifications();
    setState(() => _future = f);
    await f;
    if (mounted) context.read<AppState>().refreshUnread();
  }

  (IconData, Color) _style(String? type) => switch (type) {
        'success' => (LucideIcons.circleCheck, Palette.success),
        'warning' => (LucideIcons.triangleAlert, Palette.warning),
        'error' => (LucideIcons.circleX, Palette.danger),
        'order' => (LucideIcons.shoppingCart, Palette.newWorld),
        'payment' => (LucideIcons.creditCard, Palette.violet),
        'delivery' => (LucideIcons.truck, const Color(0xFF0891B2)),
        _ => (LucideIcons.bell, Palette.info),
      };

  @override
  Widget build(BuildContext context) {
    final unread = context.watch<AppState>().unreadNotifications;
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snap) {
        final all = snap.data ?? const [];
        final list = _tab == 'unread' ? all.where((n) => n['is_read'] != true).toList() : all;
        return PageScaffold(
          title: 'Alertes',
          subtitle: unread > 0 ? '$unread non lue${unread > 1 ? 's' : ''}' : 'Vous êtes à jour',
          onRefresh: _refresh,
          actions: [
            if (unread > 0)
              TextButton(
                onPressed: () async {
                  await _data.markNotificationsRead();
                  _refresh();
                },
                child: const Text('Tout lire', style: TextStyle(fontWeight: FontWeight.w600)),
              ),
          ],
          header: Column(
            children: [
              FilterTabs(
                tabs: {'all': 'Toutes', 'unread': 'Non lues ($unread)'},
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
              const EmptyState(icon: LucideIcons.bellOff, title: 'Aucune alerte', message: 'Les validations, paiements et livraisons vous seront signalés ici.')
            else
              for (final n in list)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Builder(builder: (context) {
                    final (icon, color) = _style(n['type']?.toString());
                    final isUnread = n['is_read'] != true;
                    return AppCard(
                      padding: const EdgeInsets.all(14),
                      onTap: isUnread
                          ? () async {
                              await _data.markNotificationRead(n['id'].toString());
                              _refresh();
                            }
                          : null,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          IconBadge(icon, color: color, size: 40),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(n['title']?.toString() ?? '',
                                    style: TextStyle(fontWeight: isUnread ? FontWeight.w700 : FontWeight.w600)),
                                const SizedBox(height: 2),
                                Text(n['message']?.toString() ?? '',
                                    style: TextStyle(color: context.n.mutedForeground, fontSize: 13, height: 1.35)),
                                const SizedBox(height: 6),
                                Text(timeAgo(n['created_at']), style: TextStyle(color: context.n.mutedForeground, fontSize: 11.5)),
                              ],
                            ),
                          ),
                          if (isUnread)
                            Container(
                              width: 9,
                              height: 9,
                              margin: const EdgeInsets.only(top: 6, left: 8),
                              decoration: BoxDecoration(color: context.primary, shape: BoxShape.circle),
                            ),
                        ],
                      ),
                    );
                  }),
                ),
          ],
        );
      },
    );
  }
}
