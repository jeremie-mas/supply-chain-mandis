import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/filtered_orders_page.dart';

class PaymentsScreen extends StatelessWidget {
  const PaymentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final user = context.read<AppState>().user!;
    final self = isSelfOrderer(user.role);
    num sum(Iterable<Map<String, dynamic>> l) => l.fold<num>(0, (s, o) => s + (o['total'] ?? 0));
    return FilteredOrdersPage(
      title: 'Paiements',
      subtitle: self ? 'Payez et suivez vos règlements' : 'Validation comptable et suivi',
      showPayment: true,
      emptyIcon: LucideIcons.creditCard,
      scope: (o) => o['status'] != 'annulee',
      tabs: {
        if (self) 'todo': OrderTab('À payer', (o) => OrderActions(user.role, user.id, o).pay),
        'validation': OrderTab('À valider', (o) => o['payment_status'] == 'en_attente_validation'),
        'paid': OrderTab('Payés', (o) => o['payment_status'] == 'paye'),
        if (!self) 'unpaid': OrderTab('Non payés', (o) => ['en_attente', 'refuse'].contains(o['payment_status'])),
        'all': OrderTab('Tous', (_) => true),
      },
      stats: [
        OrderStat('Encaissé', LucideIcons.wallet, Palette.success,
            (l) => formatCFA(sum(l.where((o) => o['payment_status'] == 'paye')))),
        OrderStat('En validation', LucideIcons.hourglass, Palette.newWorld,
            (l) => formatCFA(sum(l.where((o) => o['payment_status'] == 'en_attente_validation')))),
      ],
    );
  }
}
