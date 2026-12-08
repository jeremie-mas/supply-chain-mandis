import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/brand_panel.dart';
import '../widgets/common.dart';
import 'deliveries_screen.dart';
import 'notifications_screen.dart';
import 'orders_screen.dart';
import 'payments_screen.dart';
import 'stock_screen.dart';
import 'subscriptions_screen.dart';

const _roleDescriptions = {
  'administrateur': 'Administration technique de la plateforme.',
  'manager_general': 'Supervision globale du système, tous pays.',
  'directeur_operations': 'Coordination des activités opérationnelles multi-pays et première validation des commandes.',
  'responsable_operations_pays': 'Gestion des opérations pour votre pays.',
  'responsable_regional': 'Supervision des commerciaux terrain : validation des commandes et suivi.',
  'responsable_ventes': 'Validation des commandes et relation client.',
  'comptable': 'Validation des paiements et suivi financier.',
  'responsable_logistique': 'Gestion des stocks et expédition des commandes.',
  'audit_controle': 'Contrôle interne, audit des opérations et traçabilité.',
  'vendeur': 'Vente directe et gestion boutique.',
  'point_de_vente': 'Vous commandez et payez avant la livraison.',
  'commercial_terrain': 'Vous commandez, confirmez la livraison puis payez.',
  'boutique': 'Vous commandez, confirmez la livraison puis payez.',
  'client_grossiste': 'Vous commandez et payez avant la livraison.',
  'client_direct': 'Suivi de vos commandes.',
};

class _Module {
  const _Module(this.key, this.title, this.subtitle, this.icon, this.color, [this.page]);
  final String key, title, subtitle;
  final IconData icon;
  final Color color;
  final Widget Function()? page;
}

class ModulesScreen extends StatelessWidget {
  const ModulesScreen({super.key});

  static final _mobile = <_Module>[
    _Module('orders', 'Commandes', 'Suivi et validation', LucideIcons.shoppingCart, Palette.newWorld, () => const OrdersScreen()),
    _Module('payments', 'Paiements', 'Soumission, validation', LucideIcons.creditCard, Palette.violet, () => const PaymentsScreen()),
    _Module('deliveries', 'Livraisons', 'Expéditions et réceptions', LucideIcons.truck, const Color(0xFF0891B2), () => const DeliveriesScreen()),
    _Module('inventory', 'Stocks', 'Niveaux et alertes', LucideIcons.boxes, Palette.warning, () => const StockScreen()),
    _Module('subscriptions', 'Abonnements', 'Clients abonnés', LucideIcons.tv, Palette.danger, () => const SubscriptionsScreen()),
    _Module('dashboard', 'Alertes', 'Notifications', LucideIcons.bell, Palette.success, () => const NotificationsScreen()),
  ];

  static const _webOnly = <_Module>[
    _Module('products', 'Produits', 'Catalogue et prix', LucideIcons.package, Palette.newWorld),
    _Module('documents', 'Documents', 'Fichiers partagés', LucideIcons.fileText, Palette.violet),
    _Module('shops', 'Suivi boutiques', 'Activité des boutiques', LucideIcons.store, Palette.warning),
    _Module('reports', 'Rapports', 'Analyses et exports', LucideIcons.chartColumn, Palette.success),
    _Module('assistant', 'Assistant IA', 'Questions sur vos données', LucideIcons.sparkles, Palette.violet),
    _Module('users', 'Utilisateurs', 'Comptes et rôles', LucideIcons.users, Palette.newWorld),
    _Module('countries', 'Pays', 'Paramètres par pays', LucideIcons.globe, Palette.info),
    _Module('activity', 'Historique', "Journal d'activité", LucideIcons.history, Color(0xFF64748B)),
    _Module('settings', 'Paramètres', 'Accès et visibilité', LucideIcons.settings, Color(0xFF64748B)),
  ];

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final role = s.role;
    final mobile = _mobile.where((m) => s.can(m.key)).toList();
    final web = _webOnly.where((m) => s.can(m.key)).toList();
    return PageScaffold(
      title: 'Modules',
      subtitle: 'Vos outils selon votre profil',
      children: [
        BrandPanel(
          radiusAll: 20,
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(color: Colors.white.withValues(alpha: .16), borderRadius: BorderRadius.circular(99)),
                  child: const Text('Votre profil', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
                ),
                const SizedBox(height: 12),
                Text(roleLabel(role), style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text(_roleDescriptions[role] ?? '',
                    style: TextStyle(color: Colors.white.withValues(alpha: .85), fontSize: 13.5, height: 1.4)),
                const SizedBox(height: 16),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _chip(isGlobal(role) ? 'Tous les pays' : 'Pays : ${(s.user!.paysId ?? '—').toUpperCase()}', LucideIcons.globe),
                    _chip('${mobile.length + web.length} modules', LucideIcons.layoutGrid),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        const SectionTitle('Sur mobile'),
        _grid(context, mobile, available: true),
        if (web.isNotEmpty) ...[
          const SizedBox(height: 20),
          const SectionTitle('Sur la plateforme web'),
          _grid(context, web, available: false),
        ],
      ],
    );
  }

  Widget _chip(String label, IconData icon) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 14, color: const Color(0xFF0F172A)),
          const SizedBox(width: 6),
          Text(label, style: const TextStyle(color: Color(0xFF0F172A), fontWeight: FontWeight.w600, fontSize: 12.5)),
        ]),
      );

  Widget _grid(BuildContext context, List<_Module> modules, {required bool available}) {
    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childAspectRatio: 1.25,
      children: [
        for (final m in modules)
          AppCard(
            onTap: () {
              if (m.page != null) {
                Navigator.of(context).push(MaterialPageRoute(builder: (_) => m.page!()));
              } else {
                showMessage(context, '« ${m.title} » est disponible sur la plateforme web.');
              }
            },
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    IconBadge(m.icon, color: m.color, size: 42),
                    const Spacer(),
                    if (!available)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(color: context.n.muted, borderRadius: BorderRadius.circular(99)),
                        child: Text('Web', style: TextStyle(fontSize: 11, color: context.n.mutedForeground, fontWeight: FontWeight.w600)),
                      ),
                  ],
                ),
                const Spacer(),
                Text(m.title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15.5)),
                const SizedBox(height: 2),
                Text(m.subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
              ],
            ),
          ),
      ],
    );
  }
}
