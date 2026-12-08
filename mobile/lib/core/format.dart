import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'theme.dart';

final _amount = NumberFormat.decimalPattern('fr_FR');

String formatCFA(num? value) => '${_amount.format(value ?? 0).replaceAll(' ', ' ')} F CFA';
String formatNumber(num? value) => _amount.format(value ?? 0).replaceAll(' ', ' ');

DateTime? parseDate(dynamic v) => v == null ? null : DateTime.tryParse(v.toString())?.toLocal();

String formatDate(dynamic v) {
  final d = parseDate(v);
  return d == null ? '—' : DateFormat('d MMM yyyy', 'fr_FR').format(d);
}

String formatDateTime(dynamic v) {
  final d = parseDate(v);
  return d == null ? '—' : DateFormat("d MMM yyyy 'à' HH:mm", 'fr_FR').format(d);
}

String timeAgo(dynamic v) {
  final d = parseDate(v);
  if (d == null) return '';
  final diff = DateTime.now().difference(d);
  if (diff.inMinutes < 1) return "à l'instant";
  if (diff.inMinutes < 60) return 'il y a ${diff.inMinutes} min';
  if (diff.inHours < 24) return 'il y a ${diff.inHours} h';
  if (diff.inDays < 7) return 'il y a ${diff.inDays} j';
  return formatDate(v);
}

/// Libellé, couleur et icône d'un statut (mêmes libellés que le web).
class StatusInfo {
  const StatusInfo(this.label, this.color, this.icon);
  final String label;
  final Color color;
  final IconData icon;
}

const _indigo = Color(0xFF4F46E5);
const _blue = Color(0xFF2563EB);
const _purple = Color(0xFF9333EA);
const _cyan = Color(0xFF0891B2);

const orderStatuses = <String, StatusInfo>{
  'en_attente': StatusInfo('En attente', Palette.warning, LucideIcons.clock),
  'validee_do': StatusInfo('Validée DO', _indigo, LucideIcons.shieldCheck),
  'validee_ventes': StatusInfo('Validée Ventes', _blue, LucideIcons.circleCheck),
  'en_preparation': StatusInfo('En préparation', _purple, LucideIcons.package),
  'en_livraison': StatusInfo('En livraison', _cyan, LucideIcons.truck),
  'livree': StatusInfo('Livrée', Palette.success, LucideIcons.packageCheck),
  'annulee': StatusInfo('Annulée', Palette.danger, LucideIcons.circleX),
};

StatusInfo orderStatus(String? s) => orderStatuses[s] ?? orderStatuses['en_attente']!;

const paymentStatuses = <String, StatusInfo>{
  'en_attente': StatusInfo('Non payé', Palette.warning, LucideIcons.clock),
  'en_attente_validation': StatusInfo('À valider', _blue, LucideIcons.hourglass),
  'paye': StatusInfo('Payé', Palette.success, LucideIcons.circleCheck),
  'partiel': StatusInfo('Partiel', Color(0xFFEA580C), LucideIcons.circleDashed),
  'refuse': StatusInfo('Refusé', Palette.danger, LucideIcons.circleX),
  'rembourse': StatusInfo('Remboursé', Color(0xFF64748B), LucideIcons.undo2),
};

StatusInfo paymentStatus(String? s) => paymentStatuses[s] ?? paymentStatuses['en_attente']!;

const subscriptionStatuses = <String, StatusInfo>{
  'en_attente': StatusInfo('En attente', Palette.warning, LucideIcons.clock),
  'validee_do': StatusInfo('Validée DO', _indigo, LucideIcons.shieldCheck),
  'validee': StatusInfo('Validé', Palette.success, LucideIcons.circleCheck),
  'validee_ventes': StatusInfo('Validé', Palette.success, LucideIcons.circleCheck),
  'active': StatusInfo('Actif', Palette.success, LucideIcons.circleCheck),
  'refusee': StatusInfo('Refusé', Palette.danger, LucideIcons.circleX),
  'refuse': StatusInfo('Refusé', Palette.danger, LucideIcons.circleX),
};

StatusInfo subscriptionStatus(String? s) =>
    subscriptionStatuses[s] ?? StatusInfo(s ?? '—', const Color(0xFF64748B), LucideIcons.circleDot);

const mobileMoneyOperators = <String, String>{
  'orange': 'Orange Money',
  'mtn': 'MTN MoMo',
  'moov': 'Moov Money',
  'wave': 'Wave',
};

String initials(String first, String last, String email) {
  final a = first.trim().isNotEmpty ? first.trim()[0] : '';
  final b = last.trim().isNotEmpty ? last.trim()[0] : '';
  final s = '$a$b'.toUpperCase();
  return s.isNotEmpty ? s : (email.isNotEmpty ? email[0].toUpperCase() : '?');
}
