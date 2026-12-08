import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/format.dart';
import '../core/theme.dart';

/// Carte blanche bordée, comme les cartes du web.
class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(16), this.color});
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry padding;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    return Material(
      color: color ?? n.card,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius), side: BorderSide(color: n.border)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
    );
  }
}

/// Icône dans une pastille teintée.
class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, this.color, this.size = 40});
  final IconData icon;
  final Color? color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = color ?? context.primary;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.withValues(alpha: context.isDark ? .18 : .10),
        borderRadius: BorderRadius.circular(size * .3),
      ),
      child: Icon(icon, size: size * .48, color: c),
    );
  }
}

/// Pastille de statut (libellé coloré sur fond teinté).
class StatusPill extends StatelessWidget {
  const StatusPill(this.info, {super.key, this.dense = false});
  final StatusInfo info;
  final bool dense;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: dense ? 8 : 10, vertical: dense ? 3 : 5),
      decoration: BoxDecoration(
        color: info.color.withValues(alpha: context.isDark ? .2 : .1),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(info.label,
          style: TextStyle(color: info.color, fontSize: dense ? 11 : 12, fontWeight: FontWeight.w600)),
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {super.key, this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8, bottom: 12),
      child: Row(
        children: [
          Expanded(child: Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
          if (action != null)
            GestureDetector(
              onTap: onAction,
              child: Text(action!, style: TextStyle(color: context.primary, fontWeight: FontWeight.w600, fontSize: 13)),
            ),
        ],
      ),
    );
  }
}

/// Carte d'action rapide : icône, titre, sous-titre et chevron.
class ActionCard extends StatelessWidget {
  const ActionCard({super.key, required this.icon, required this.title, required this.subtitle, this.color, this.onTap, this.badge});
  final IconData icon;
  final String title;
  final String subtitle;
  final Color? color;
  final VoidCallback? onTap;
  final int? badge;

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    return AppCard(
      onTap: onTap,
      padding: const EdgeInsets.fromLTRB(16, 16, 10, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              IconBadge(icon, color: color, size: 38),
              const Spacer(),
              if (badge != null && badge! > 0)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(color: Palette.danger, borderRadius: BorderRadius.circular(99)),
                  child: Text('$badge', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)),
                ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                    const SizedBox(height: 2),
                    Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: n.mutedForeground, fontSize: 12)),
                  ],
                ),
              ),
              Icon(LucideIcons.chevronRight, size: 18, color: n.mutedForeground),
            ],
          ),
        ],
      ),
    );
  }
}

/// Groupe de lignes de menu dans une carte (écran Profil).
class MenuGroup extends StatelessWidget {
  const MenuGroup({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final items = <Widget>[];
    for (var i = 0; i < children.length; i++) {
      if (i > 0) items.add(Divider(height: 1, indent: 16, endIndent: 16, color: context.n.border));
      items.add(children[i]);
    }
    return AppCard(padding: EdgeInsets.zero, child: Column(children: items));
  }
}

class MenuTile extends StatelessWidget {
  const MenuTile({super.key, required this.icon, required this.label, this.onTap, this.trailing, this.color});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final Widget? trailing;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: n.border), color: n.muted),
              child: Icon(icon, size: 17, color: color ?? n.foreground),
            ),
            const SizedBox(width: 14),
            Expanded(child: Text(label, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: color))),
            trailing ?? Icon(LucideIcons.chevronRight, size: 18, color: n.mutedForeground),
          ],
        ),
      ),
    );
  }
}

/// Rangée d'onglets-filtres (Tous / En cours / …).
class FilterTabs extends StatelessWidget {
  const FilterTabs({super.key, required this.tabs, required this.selected, required this.onSelected});
  final Map<String, String> tabs;
  final String selected;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    return SizedBox(
      height: 42,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        children: [
          for (final e in tabs.entries)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: GestureDetector(
                onTap: () => onSelected(e.key),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: selected == e.key ? context.primary : n.card,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: selected == e.key ? context.primary : n.border),
                  ),
                  child: Text(e.value,
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 14,
                        color: selected == e.key ? Colors.white : n.foreground,
                      )),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, this.message});
  final IconData icon;
  final String title;
  final String? message;

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
      child: Column(
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(color: n.card, shape: BoxShape.circle, border: Border.all(color: n.border)),
            child: Icon(icon, color: n.mutedForeground, size: 28),
          ),
          const SizedBox(height: 16),
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
          if (message != null) ...[
            const SizedBox(height: 6),
            Text(message!, textAlign: TextAlign.center, style: TextStyle(color: n.mutedForeground, fontSize: 13)),
          ],
        ],
      ),
    );
  }
}

class ErrorState extends StatelessWidget {
  const ErrorState({super.key, required this.error, required this.onRetry});
  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        EmptyState(icon: LucideIcons.wifiOff, title: 'Chargement impossible', message: error.toString()),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(minimumSize: const Size(160, 44)),
          onPressed: onRetry,
          icon: const Icon(LucideIcons.refreshCw, size: 16),
          label: const Text('Réessayer'),
        ),
      ],
    );
  }
}

/// Avatar à initiales, couleur de marque.
class InitialsAvatar extends StatelessWidget {
  const InitialsAvatar(this.text, {super.key, this.size = 48, this.inverted = false});
  final String text;
  final double size;
  final bool inverted;

  @override
  Widget build(BuildContext context) {
    final p = context.primary;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: inverted ? Colors.white.withValues(alpha: .18) : p,
        borderRadius: BorderRadius.circular(size * .32),
        border: inverted ? Border.all(color: Colors.white.withValues(alpha: .3)) : null,
      ),
      child: Text(text, style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: size * .36)),
    );
  }
}

/// Ligne libellé / valeur (fiches détail).
class InfoRow extends StatelessWidget {
  const InfoRow(this.label, this.value, {super.key, this.bold = false});
  final String label;
  final String value;
  final bool bold;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 120, child: Text(label, style: TextStyle(color: context.n.mutedForeground, fontSize: 13))),
          Expanded(
            child: Text(value,
                textAlign: TextAlign.right,
                style: TextStyle(fontSize: 14, fontWeight: bold ? FontWeight.w700 : FontWeight.w500)),
          ),
        ],
      ),
    );
  }
}

void showMessage(BuildContext context, String message, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      content: Text(message),
      backgroundColor: error ? Palette.danger : null,
    ));
}

/// Page standard : titre en haut, contenu défilant avec « tirer pour actualiser ».
class PageScaffold extends StatelessWidget {
  const PageScaffold({super.key, required this.title, required this.children, this.onRefresh, this.actions, this.subtitle, this.floating, this.header});
  final String title;
  final String? subtitle;
  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final List<Widget>? actions;
  final Widget? floating;
  final Widget? header;

  @override
  Widget build(BuildContext context) {
    final canPop = Navigator.of(context).canPop();
    final list = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 120),
      children: children,
    );
    return Scaffold(
      floatingActionButton: floating,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(canPop ? 8 : 20, 12, 12, 12),
              child: Row(
                children: [
                  if (canPop)
                    IconButton(onPressed: () => Navigator.of(context).pop(), icon: const Icon(LucideIcons.arrowLeft)),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -.3)),
                        if (subtitle != null)
                          Text(subtitle!, style: TextStyle(color: context.n.mutedForeground, fontSize: 13)),
                      ],
                    ),
                  ),
                  ...?actions,
                ],
              ),
            ),
            if (header != null) header!,
            Expanded(child: onRefresh == null ? list : RefreshIndicator(onRefresh: onRefresh!, child: list)),
          ],
        ),
      ),
    );
  }
}
