import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/theme.dart';
import 'common.dart';

/// Ligne de commande : icône du statut, numéro, client, montant et statut.
class OrderTile extends StatelessWidget {
  const OrderTile({super.key, required this.order, this.onTap, this.showPayment = false});
  final Map<String, dynamic> order;
  final VoidCallback? onTap;
  final bool showPayment;

  @override
  Widget build(BuildContext context) {
    final st = orderStatus(order['status']);
    final pay = paymentStatus(order['payment_status']);
    final n = context.n;
    final items = (order['order_items'] as List?) ?? const [];
    return AppCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          IconBadge(st.icon, color: st.color, size: 44),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(order['order_number']?.toString() ?? '—',
                    maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5)),
                const SizedBox(height: 2),
                Text(
                  '${order['client'] ?? ''}${items.isNotEmpty ? ' · ${items.length} article${items.length > 1 ? 's' : ''}' : ''}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: n.mutedForeground, fontSize: 12.5),
                ),
                const SizedBox(height: 2),
                Text(timeAgo(order['created_at']), style: TextStyle(color: n.mutedForeground, fontSize: 11.5)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(formatCFA(order['total']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
              const SizedBox(height: 6),
              StatusPill(showPayment ? pay : st, dense: true),
            ],
          ),
        ],
      ),
    );
  }
}
