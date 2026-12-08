import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/app_state.dart';
import '../core/format.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/brand_panel.dart';
import '../widgets/common.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final user = s.user!;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 120),
          children: [
            BrandPanel(
              radiusAll: 24,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 24, 20, 22),
                child: Column(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(color: Colors.white.withValues(alpha: .25), borderRadius: BorderRadius.circular(26)),
                      child: Container(
                        width: 76,
                        height: 76,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22)),
                        child: Text(initials(user.firstName, user.lastName, user.email),
                            style: TextStyle(color: context.primary, fontSize: 28, fontWeight: FontWeight.w800)),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(user.fullName,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 2),
                    Text(user.email, style: TextStyle(color: Colors.white.withValues(alpha: .85))),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99)),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(width: 7, height: 7, decoration: const BoxDecoration(color: Palette.success, shape: BoxShape.circle)),
                          const SizedBox(width: 8),
                          Text(roleLabel(user.role),
                              style: const TextStyle(color: Color(0xFF0F172A), fontSize: 12.5, fontWeight: FontWeight.w600)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 22),
            const SectionTitle('Compte'),
            MenuGroup(children: [
              MenuTile(icon: LucideIcons.user, label: 'Informations personnelles', onTap: () => _editProfile(context)),
              MenuTile(icon: LucideIcons.shield, label: 'Sécurité et mot de passe', onTap: () => _changePassword(context)),
              MenuTile(
                icon: LucideIcons.globe,
                label: 'Pays',
                trailing: Text(isGlobal(user.role) ? 'Tous' : (user.paysId ?? '—').toUpperCase(),
                    style: TextStyle(color: context.n.mutedForeground, fontWeight: FontWeight.w600)),
              ),
            ]),
            const SizedBox(height: 22),
            const SectionTitle('Préférences'),
            MenuGroup(children: [
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(children: [
                      Icon(LucideIcons.sunMoon, size: 18),
                      SizedBox(width: 10),
                      Text('Apparence', style: TextStyle(fontWeight: FontWeight.w500, fontSize: 15)),
                    ]),
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: SegmentedButton<ThemeMode>(
                        segments: const [
                          ButtonSegment(value: ThemeMode.system, label: Text('Auto')),
                          ButtonSegment(value: ThemeMode.light, label: Text('Clair')),
                          ButtonSegment(value: ThemeMode.dark, label: Text('Sombre')),
                        ],
                        selected: {s.themeMode},
                        showSelectedIcon: false,
                        onSelectionChanged: (v) => s.setThemeMode(v.first),
                      ),
                    ),
                  ],
                ),
              ),
            ]),
            const SizedBox(height: 22),
            const SectionTitle('Application'),
            MenuGroup(children: [
              MenuTile(
                icon: LucideIcons.server,
                label: 'Serveur',
                trailing: Flexible(
                  child: Text(apiOrigin.replaceFirst(RegExp('^https?://'), ''),
                      overflow: TextOverflow.ellipsis, style: TextStyle(color: context.n.mutedForeground, fontSize: 13)),
                ),
              ),
              MenuTile(
                icon: LucideIcons.info,
                label: 'Version',
                trailing: Text('1.0.0', style: TextStyle(color: context.n.mutedForeground, fontWeight: FontWeight.w600)),
              ),
              MenuTile(
                icon: LucideIcons.logOut,
                label: 'Se déconnecter',
                color: Palette.danger,
                trailing: const SizedBox.shrink(),
                onTap: () async {
                  final ok = await showDialog<bool>(
                    context: context,
                    builder: (ctx) => AlertDialog(
                      title: const Text('Se déconnecter ?'),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Annuler')),
                        TextButton(
                          onPressed: () => Navigator.pop(ctx, true),
                          child: const Text('Déconnexion', style: TextStyle(color: Palette.danger)),
                        ),
                      ],
                    ),
                  );
                  if (ok == true && context.mounted) context.read<AppState>().signOut();
                },
              ),
            ]),
          ],
        ),
      ),
    );
  }

  void _editProfile(BuildContext context) {
    final s = context.read<AppState>();
    final u = s.user!;
    final first = TextEditingController(text: u.firstName);
    final last = TextEditingController(text: u.lastName);
    final phone = TextEditingController(text: u.phone ?? '');
    final place = TextEditingController(text: u.localite ?? '');
    bool saving = false;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.of(ctx).viewInsets.bottom),
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Informations personnelles', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                const SizedBox(height: 18),
                TextField(controller: first, decoration: const InputDecoration(labelText: 'Prénom')),
                const SizedBox(height: 12),
                TextField(controller: last, decoration: const InputDecoration(labelText: 'Nom')),
                const SizedBox(height: 12),
                TextField(
                  controller: phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Téléphone', prefixIcon: Icon(LucideIcons.phone, size: 18)),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: place,
                  decoration: const InputDecoration(labelText: 'Localité', prefixIcon: Icon(LucideIcons.mapPin, size: 18)),
                ),
                const SizedBox(height: 12),
                TextField(
                  enabled: false,
                  controller: TextEditingController(text: u.email),
                  decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(LucideIcons.mail, size: 18)),
                ),
                const SizedBox(height: 18),
                FilledButton(
                  onPressed: saving
                      ? null
                      : () async {
                          setSheet(() => saving = true);
                          try {
                            await s.updateProfile({
                              'first_name': first.text.trim(),
                              'last_name': last.text.trim(),
                              'phone': phone.text.trim().isEmpty ? null : phone.text.trim(),
                              'localite': place.text.trim().isEmpty ? null : place.text.trim(),
                            });
                            if (ctx.mounted) Navigator.pop(ctx);
                            if (context.mounted) showMessage(context, 'Profil mis à jour.');
                          } catch (e) {
                            setSheet(() => saving = false);
                            if (ctx.mounted) showMessage(ctx, e.toString(), error: true);
                          }
                        },
                  child: const Text('Enregistrer'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _changePassword(BuildContext context) {
    final pwd = TextEditingController();
    final confirm = TextEditingController();
    bool saving = false;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.of(ctx).viewInsets.bottom),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('Changer le mot de passe', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
              const SizedBox(height: 18),
              TextField(
                controller: pwd,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Nouveau mot de passe', hintText: 'Min. 8 caractères', prefixIcon: Icon(LucideIcons.lock, size: 18)),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: confirm,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Confirmer', prefixIcon: Icon(LucideIcons.lock, size: 18)),
              ),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: saving
                    ? null
                    : () async {
                        if (pwd.text.length < 8) return showMessage(ctx, 'Au moins 8 caractères.', error: true);
                        if (pwd.text != confirm.text) return showMessage(ctx, 'Les mots de passe ne correspondent pas.', error: true);
                        setSheet(() => saving = true);
                        try {
                          await context.read<AppState>().api.changePassword(pwd.text);
                          if (ctx.mounted) Navigator.pop(ctx);
                          if (context.mounted) showMessage(context, 'Mot de passe modifié.');
                        } catch (e) {
                          setSheet(() => saving = false);
                          if (ctx.mounted) showMessage(ctx, e.toString(), error: true);
                        }
                      },
                child: const Text('Modifier le mot de passe'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
