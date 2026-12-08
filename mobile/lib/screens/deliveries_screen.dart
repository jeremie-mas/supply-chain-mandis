import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/filtered_orders_page.dart';

class DeliveriesScreen extends StatelessWidget {
  const DeliveriesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.read<AppState>().user!;
    final self = isSelfOrderer(user.role);
    const ready = ['validee_ventes', 'en_preparation'];
    return FilteredOrdersPage(
      title: self ? 'Mes livraisons' : 'Expédition des commandes',
      subtitle: self ? 'Suivez et confirmez vos réceptions' : 'Commandes prêtes à être expédiées',
      emptyIcon: LucideIcons.truck,
      scope: (o) => [...ready, 'en_livraison', 'livree'].contains(o['status']),
      tabs: {
        if (self) ...{
          'transit': OrderTab('À recevoir', (o) => o['status'] == 'en_livraison'),
          'coming': OrderTab('En préparation', (o) => ready.contains(o['status'])),
        } else ...{
          'ship': OrderTab('À expédier', (o) => OrderActions(user.role, user.id, o).ship),
          'waiting': OrderTab('Paiement attendu', (o) => ready.contains(o['status']) && !OrderActions(user.role, user.id, o).ship),
          'transit': OrderTab('En transit', (o) => o['status'] == 'en_livraison'),
        },
        'done': OrderTab('Livrées', (o) => o['status'] == 'livree'),
      },
      stats: [
        OrderStat(self ? 'À recevoir' : 'À expédier', LucideIcons.package, Palette.warning,
            (l) => '${l.where((o) => self ? o['status'] == 'en_livraison' : OrderActions(user.role, user.id, o).ship).length}'),
        OrderStat('En transit', LucideIcons.truck, const Color(0xFF0891B2), (l) => '${l.where((o) => o['status'] == 'en_livraison').length}'),
        OrderStat('Livrées', LucideIcons.packageCheck, Palette.success, (l) => '${l.where((o) => o['status'] == 'livree').length}'),
      ],
    );
  }
}
