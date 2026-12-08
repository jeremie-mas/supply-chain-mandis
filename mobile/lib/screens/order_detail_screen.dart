import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/common.dart';

class OrderDetailScreen extends StatefulWidget {
  const OrderDetailScreen({super.key, required this.orderId});
  final String orderId;

  @override
  State<OrderDetailScreen> createState() => _OrderDetailScreenState();
}

class _OrderDetailScreenState extends State<OrderDetailScreen> {
  late Future<Map<String, dynamic>?> _future;
  bool _busy = false;

  Data get _data => Data(context.read<AppState>());

  @override
  void initState() {
    super.initState();
    _future = _data.order(widget.orderId);
  }

  Future<void> _reload() async {
    final f = _data.order(widget.orderId);
    setState(() => _future = f);
    await f;
  }

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      showMessage(context, success);
      await _reload();
    } catch (e) {
      if (mounted) showMessage(context, e.toString(), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<bool> _confirm(String title, String message, String cta) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        content: Text(message),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler')),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(110, 44)),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(cta),
          ),
        ],
      ),
    );
    return ok == true;
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AppState>().user!;
    return FutureBuilder<Map<String, dynamic>?>(
      future: _future,
      builder: (context, snap) {
        final o = snap.data;
        final actions = o == null ? null : OrderActions(user.role, user.id, o);
        return Scaffold(
          bottomNavigationBar: (actions != null && (actions.any || actions.cancel)) ? _actionBar(o!, actions) : null,
          body: PageScaffold(
            title: o?['order_number']?.toString() ?? 'Commande',
            subtitle: o == null ? null : 'Créée le ${formatDateTime(o['created_at'])}',
            onRefresh: _reload,
            children: [
              if (snap.connectionState == ConnectionState.waiting && o == null)
                const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
              else if (snap.hasError)
                ErrorState(error: snap.error!, onRetry: _reload)
              else if (o == null)
                const EmptyState(icon: LucideIcons.searchX, title: 'Commande introuvable')
              else ...[
                _summary(o),
                const SizedBox(height: 14),
                _flowHint(user.role),
                const SectionTitle('Avancement'),
                AppCard(child: _Timeline(order: o)),
                const SizedBox(height: 8),
                const SectionTitle('Articles'),
                _items(o),
                const SizedBox(height: 8),
                const SectionTitle('Paiement'),
                _payment(o),
                if (o['shipment_transporter'] != null || o['delivery_confirmation_status'] != null || o['locality_canton'] != null) ...[
                  const SizedBox(height: 8),
                  const SectionTitle('Livraison'),
                  _delivery(o),
                ],
                if ((o['notes'] ?? '').toString().isNotEmpty) ...[
                  const SizedBox(height: 8),
                  const SectionTitle('Notes'),
                  AppCard(child: Text(o['notes'].toString(), style: TextStyle(color: context.n.mutedForeground, height: 1.5))),
                ],
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _summary(Map<String, dynamic> o) {
    final st = orderStatus(o['status']);
    return AppCard(
      child: Column(
        children: [
          Row(
            children: [
              IconBadge(st.icon, color: st.color, size: 48),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(o['client']?.toString() ?? '—', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    const SizedBox(height: 2),
                    Text(
                      '${o['client_type'] == 'grossiste' ? 'Grossiste' : 'Boutique'} · ${(o['pays_id'] ?? '').toString().toUpperCase()}${o['created_by_role'] != null ? ' · ${roleLabel(o['created_by_role'])}' : ''}',
                      style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Divider(color: context.n.border),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Montant total', style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
                    const SizedBox(height: 2),
                    Text(formatCFA(o['total']), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -.4)),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  StatusPill(st),
                  const SizedBox(height: 6),
                  StatusPill(paymentStatus(o['payment_status'])),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _flowHint(String role) {
    final text = isPayBeforeDelivery(role)
        ? 'Votre parcours : commande → paiement → livraison → confirmation de réception.'
        : isDeliverBeforePay(role)
            ? 'Votre parcours : commande → livraison → confirmation de réception → paiement.'
            : null;
    if (text == null) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: context.primary.withValues(alpha: .07),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: context.primary.withValues(alpha: .2)),
      ),
      child: Row(
        children: [
          Icon(LucideIcons.info, size: 16, color: context.primary),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: TextStyle(fontSize: 12.5, color: context.primary, fontWeight: FontWeight.w500))),
        ],
      ),
    );
  }

  Widget _items(Map<String, dynamic> o) {
    final items = (o['order_items'] as List?) ?? const [];
    if (items.isEmpty) return const AppCard(child: Text('Aucun article'));
    return AppCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) Divider(height: 1, color: context.n.border),
            Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  const IconBadge(LucideIcons.package, size: 36),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(items[i]['product_name'].toString(), style: const TextStyle(fontWeight: FontWeight.w600)),
                        Text('${items[i]['quantity']} × ${formatCFA(items[i]['unit_price'])}',
                            style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
                      ],
                    ),
                  ),
                  Text(formatCFA((items[i]['quantity'] as num) * (items[i]['unit_price'] as num)),
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _payment(Map<String, dynamic> o) {
    final method = o['payment_method'];
    return AppCard(
      child: Column(
        children: [
          InfoRow('Statut', paymentStatus(o['payment_status']).label, bold: true),
          if (method != null) InfoRow('Moyen', method == 'mobile_money' ? 'Mobile Money' : method == 'bordereau' ? 'Bordereau bancaire' : method.toString()),
          if (o['payment_operator'] != null) InfoRow('Opérateur', mobileMoneyOperators[o['payment_operator']] ?? o['payment_operator'].toString()),
          if (o['payment_phone'] != null) InfoRow('Téléphone', o['payment_phone'].toString()),
          if (o['payment_reference'] != null && method != 'bordereau') InfoRow('Référence', o['payment_reference'].toString()),
          if (o['payment_submitted_at'] != null) InfoRow('Soumis le', formatDateTime(o['payment_submitted_at'])),
          if (o['payment_validated_at'] != null) InfoRow('Validé le', formatDateTime(o['payment_validated_at'])),
          if (o['payment_validated_by'] != null) InfoRow('Validé par', o['payment_validated_by'].toString()),
          if (method == null) InfoRow('Moyen', 'Aucun paiement soumis'),
        ],
      ),
    );
  }

  Widget _delivery(Map<String, dynamic> o) {
    final place = [o['locality_name'], o['locality_canton'], o['locality_commune'], o['locality_prefecture']]
        .where((e) => e != null && e.toString().isNotEmpty)
        .join(', ');
    return AppCard(
      child: Column(
        children: [
          if (place.isNotEmpty) InfoRow('Lieu', place),
          if (o['shipment_transporter'] != null) InfoRow('Transporteur', o['shipment_transporter'].toString()),
          if (o['shipped_at'] != null) InfoRow('Expédiée le', formatDateTime(o['shipped_at'])),
          if (o['delivery_confirmation_status'] != null)
            InfoRow('Réception', o['delivery_confirmation_status'] == 'conforme' ? 'Conforme' : 'Litige signalé', bold: true),
          if (o['delivery_confirmation_note'] != null) InfoRow('Remarque', o['delivery_confirmation_note'].toString()),
          if (o['delivery_confirmed_at'] != null) InfoRow('Confirmée le', formatDateTime(o['delivery_confirmed_at'])),
        ],
      ),
    );
  }

  // ------------------------------------------------------------ actions

  Widget _actionBar(Map<String, dynamic> o, OrderActions a) {
    final buttons = <Widget>[
      if (a.validateDO)
        FilledButton.icon(
          onPressed: _busy ? null : () => _run(() => _data.validateDO(o), 'Validée par le DO — le Responsable Ventes est notifié.'),
          icon: const Icon(LucideIcons.shieldCheck, size: 18),
          label: const Text('Valider (DO)'),
        ),
      if (a.validateVentes)
        FilledButton.icon(
          onPressed: _busy
              ? null
              : () async {
                  if (await _confirm('Valider la commande', 'La validation Ventes débloque le paiement et réserve le stock.', 'Valider')) {
                    _run(() => _data.validateVentes(o), 'Commande validée — le client peut payer.');
                  }
                },
          icon: const Icon(LucideIcons.circleCheck, size: 18),
          label: const Text('Valider (Ventes)'),
        ),
      if (a.validatePayment) ...[
        FilledButton.icon(
          onPressed: _busy ? null : () => _validatePaymentSheet(o),
          icon: const Icon(LucideIcons.shieldCheck, size: 18),
          label: const Text('Valider le paiement'),
        ),
        OutlinedButton(
          onPressed: _busy
              ? null
              : () async {
                  if (await _confirm('Rejeter le paiement', 'Le client devra soumettre un nouveau paiement.', 'Rejeter')) {
                    _run(() => _data.rejectPayment(o), 'Paiement rejeté.');
                  }
                },
          child: const Text('Rejeter', style: TextStyle(color: Palette.danger)),
        ),
      ],
      if (a.ship)
        FilledButton.icon(
          onPressed: _busy ? null : () => _shipSheet(o),
          icon: const Icon(LucideIcons.send, size: 18),
          label: const Text('Marquer comme expédiée'),
        ),
      if (a.pay)
        FilledButton.icon(
          onPressed: _busy ? null : () => _paySheet(o),
          icon: const Icon(LucideIcons.creditCard, size: 18),
          label: const Text('Payer maintenant'),
        ),
      if (a.confirmReception)
        FilledButton.icon(
          onPressed: _busy ? null : () => _receptionSheet(o),
          icon: const Icon(LucideIcons.packageCheck, size: 18),
          label: const Text('Confirmer la réception'),
        ),
      if (a.cancel && !a.any)
        OutlinedButton.icon(
          onPressed: _busy ? null : () => _cancelSheet(o),
          icon: const Icon(LucideIcons.circleX, size: 18, color: Palette.danger),
          label: const Text('Annuler la commande', style: TextStyle(color: Palette.danger)),
        ),
    ];
    return Container(
      decoration: BoxDecoration(color: context.n.card, border: Border(top: BorderSide(color: context.n.border))),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < buttons.length; i++) ...[if (i > 0) const SizedBox(height: 8), buttons[i]],
            if (a.cancel && a.any)
              TextButton(
                onPressed: _busy ? null : () => _cancelSheet(o),
                child: const Text('Annuler la commande', style: TextStyle(color: Palette.danger)),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _sheet(Widget Function(BuildContext) builder) => showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        builder: (ctx) => Padding(
          padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.of(ctx).viewInsets.bottom),
          child: SingleChildScrollView(child: builder(ctx)),
        ),
      );

  Widget _sheetTitle(String title, String subtitle) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text(subtitle, style: TextStyle(color: context.n.mutedForeground)),
          const SizedBox(height: 18),
        ],
      );

  void _paySheet(Map<String, dynamic> o) {
    String operator = 'orange';
    final phone = TextEditingController(text: context.read<AppState>().user!.phone ?? '');
    final ref = TextEditingController();
    _sheet((ctx) => StatefulBuilder(
          builder: (ctx, setSheet) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              _sheetTitle('Paiement Mobile Money', '${o['order_number']} · ${formatCFA(o['total'])}'),
              const Text('Opérateur', style: TextStyle(fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final e in mobileMoneyOperators.entries)
                    ChoiceChip(
                      label: Text(e.value),
                      selected: operator == e.key,
                      labelStyle: TextStyle(color: operator == e.key ? Colors.white : null, fontWeight: FontWeight.w600),
                      onSelected: (_) => setSheet(() => operator = e.key),
                    ),
                ],
              ),
              const SizedBox(height: 16),
              TextField(
                controller: phone,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Numéro utilisé', prefixIcon: Icon(LucideIcons.phone, size: 18)),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: ref,
                decoration: const InputDecoration(labelText: 'Référence de la transaction', prefixIcon: Icon(LucideIcons.receipt, size: 18)),
              ),
              const SizedBox(height: 8),
              Text('Le comptable vérifiera la transaction avant de valider le paiement.',
                  style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: () {
                  if (phone.text.trim().isEmpty || ref.text.trim().isEmpty) {
                    showMessage(ctx, 'Numéro et référence requis.', error: true);
                    return;
                  }
                  Navigator.pop(ctx);
                  _run(() => _data.submitMobileMoney(o, operator: operator, phone: phone.text.trim(), reference: ref.text.trim()),
                      'Paiement soumis — le comptable a été notifié.');
                },
                child: const Text('Soumettre le paiement'),
              ),
            ],
          ),
        ));
  }

  void _validatePaymentSheet(Map<String, dynamic> o) {
    final ref = TextEditingController(text: o['payment_reference']?.toString() ?? '');
    final note = TextEditingController();
    _sheet((ctx) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            _sheetTitle('Valider le paiement', '${o['order_number']} · ${formatCFA(o['total'])} · ${o['client']}'),
            TextField(controller: ref, decoration: const InputDecoration(labelText: 'Référence comptable / transaction')),
            const SizedBox(height: 12),
            TextField(controller: note, maxLines: 3, decoration: const InputDecoration(labelText: 'Observations (facultatif)')),
            const SizedBox(height: 18),
            FilledButton(
              onPressed: () {
                Navigator.pop(ctx);
                _run(() => _data.validatePayment(o, reference: ref.text.trim(), note: note.text.trim()),
                    'Paiement validé — la logistique est notifiée.');
              },
              child: const Text('Confirmer la validation'),
            ),
          ],
        ));
  }

  void _shipSheet(Map<String, dynamic> o) {
    final transporter = TextEditingController();
    _sheet((ctx) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            _sheetTitle('Expédier la commande', '${o['order_number']} · ${o['client']}'),
            TextField(
              controller: transporter,
              decoration: const InputDecoration(labelText: 'Transporteur (facultatif)', prefixIcon: Icon(LucideIcons.truck, size: 18)),
            ),
            const SizedBox(height: 18),
            FilledButton(
              onPressed: () {
                Navigator.pop(ctx);
                _run(() => _data.ship(o, transporter: transporter.text), 'Commande expédiée — le client peut suivre la livraison.');
              },
              child: const Text('Confirmer l\'expédition'),
            ),
          ],
        ));
  }

  void _receptionSheet(Map<String, dynamic> o) {
    bool conforme = true;
    final note = TextEditingController();
    _sheet((ctx) => StatefulBuilder(
          builder: (ctx, setSheet) => Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              _sheetTitle('Confirmer la réception', o['order_number'].toString()),
              Row(
                children: [
                  Expanded(child: _choice(ctx, 'Conforme', LucideIcons.circleCheck, Palette.success, conforme, () => setSheet(() => conforme = true))),
                  const SizedBox(width: 10),
                  Expanded(child: _choice(ctx, 'Problème', LucideIcons.triangleAlert, Palette.danger, !conforme, () => setSheet(() => conforme = false))),
                ],
              ),
              const SizedBox(height: 14),
              TextField(
                controller: note,
                maxLines: 3,
                decoration: InputDecoration(labelText: conforme ? 'Remarque (facultatif)' : 'Décrivez le problème rencontré'),
              ),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: () {
                  if (!conforme && note.text.trim().isEmpty) {
                    showMessage(ctx, 'Décrivez le problème rencontré.', error: true);
                    return;
                  }
                  Navigator.pop(ctx);
                  _run(() => _data.confirmDelivery(o, conforme: conforme, note: note.text),
                      conforme ? 'Livraison confirmée, merci !' : 'Litige enregistré — notre équipe va vous recontacter.');
                },
                child: const Text('Envoyer'),
              ),
            ],
          ),
        ));
  }

  Widget _choice(BuildContext ctx, String label, IconData icon, Color color, bool selected, VoidCallback onTap) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          color: selected ? color.withValues(alpha: .1) : context.n.card,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? color : context.n.border, width: selected ? 1.6 : 1),
        ),
        child: Column(
          children: [
            Icon(icon, color: color),
            const SizedBox(height: 6),
            Text(label, style: TextStyle(fontWeight: FontWeight.w600, color: selected ? color : null)),
          ],
        ),
      ),
    );
  }

  void _cancelSheet(Map<String, dynamic> o) {
    final reason = TextEditingController();
    _sheet((ctx) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            _sheetTitle('Annuler la commande', o['order_number'].toString()),
            TextField(controller: reason, maxLines: 3, decoration: const InputDecoration(labelText: 'Motif de l\'annulation')),
            const SizedBox(height: 18),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: Palette.danger),
              onPressed: () {
                if (reason.text.trim().isEmpty) {
                  showMessage(ctx, 'Indiquez le motif.', error: true);
                  return;
                }
                Navigator.pop(ctx);
                _run(() => _data.cancelOrder(o, reason.text.trim()), 'Commande annulée.');
              },
              child: const Text('Annuler la commande'),
            ),
          ],
        ));
  }
}

/// Étapes de la commande avec leur date.
class _Timeline extends StatelessWidget {
  const _Timeline({required this.order});
  final Map<String, dynamic> order;

  @override
  Widget build(BuildContext context) {
    final o = order;
    final cancelled = o['status'] == 'annulee';
    final steps = <(String, String?, dynamic, bool)>[
      ('Commande créée', null, o['created_at'], true),
      ('Validée par le DO', o['validation_do_by_name']?.toString(), o['validation_do_at'], o['validation_do_at'] != null),
      ('Validée par les Ventes', o['validation_ventes_by_name']?.toString(), o['validation_ventes_at'], o['validation_ventes_at'] != null),
      ('Paiement validé', o['payment_validated_by']?.toString(), o['payment_validated_at'], o['payment_status'] == 'paye'),
      ('Expédiée', o['shipment_transporter']?.toString(), o['shipped_at'],
          ['en_livraison', 'livree'].contains(o['status'])),
      ('Livrée', o['delivery_confirmation_status'] == 'litige' ? 'Litige signalé' : null, o['delivery_confirmed_at'], o['status'] == 'livree'),
    ];
    return Column(
      children: [
        for (var i = 0; i < steps.length; i++)
          _step(context, steps[i], last: i == steps.length - 1 && !cancelled, nextDone: i + 1 < steps.length && steps[i + 1].$4),
        if (cancelled)
          _step(context, ('Commande annulée', null, null, true), last: true, nextDone: false, color: Palette.danger),
      ],
    );
  }

  Widget _step(BuildContext context, (String, String?, dynamic, bool) s, {required bool last, required bool nextDone, Color? color}) {
    final done = s.$4;
    final c = color ?? (done ? Palette.success : context.n.border);
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 24,
            child: Column(
              children: [
                Container(
                  width: 22,
                  height: 22,
                  decoration: BoxDecoration(
                    color: done ? c : context.n.card,
                    shape: BoxShape.circle,
                    border: Border.all(color: c, width: 2),
                  ),
                  child: done ? Icon(color != null ? LucideIcons.x : LucideIcons.check, size: 12, color: Colors.white) : null,
                ),
                if (!last)
                  Expanded(child: Container(width: 2, color: nextDone ? Palette.success : context.n.border)),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 0 : 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(s.$1,
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        color: done ? (color ?? context.n.foreground) : context.n.mutedForeground,
                      )),
                  if (done && (s.$2 != null || s.$3 != null))
                    Text([if (s.$2 != null) s.$2, if (s.$3 != null) formatDateTime(s.$3)].join(' · '),
                        style: TextStyle(color: context.n.mutedForeground, fontSize: 12)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
