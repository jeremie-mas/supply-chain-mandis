import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/platform_info.dart';
import '../core/theme.dart';
import '../widgets/brand_panel.dart';
import '../widgets/common.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _hidden = true;
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await context.read<AppState>().signIn(_email.text, _password.text);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _forgot() {
    final email = TextEditingController(text: _email.text);
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => _ForgotSheet(controller: email),
    );
  }

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          children: [
            BrandPanel(
              bottomRadius: 32,
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(24, 20, 24, 36),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
                            child: Image.asset('assets/images/nw-logo.png', height: 26),
                          ),
                          const SizedBox(width: 10),
                          const Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('New World TV', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700)),
                              Text("by MANDI'S AFRICA", style: TextStyle(color: Colors.white70, fontSize: 10, letterSpacing: .6)),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: 40),
                      const Text('Bon retour 👋',
                          style: TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800, letterSpacing: -.5)),
                      const SizedBox(height: 8),
                      Text(
                        'Connectez-vous pour suivre vos commandes, livraisons et paiements.',
                        style: TextStyle(color: Colors.white.withValues(alpha: .85), fontSize: 15, height: 1.4),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
              child: Form(
                key: _form,
                child: AutofillGroup(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const _Label('Adresse email'),
                      TextFormField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        autofillHints: const [AutofillHints.email],
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          hintText: 'nom@entreprise.com',
                          prefixIcon: Icon(LucideIcons.mail, size: 18),
                        ),
                        validator: (v) => (v == null || !v.contains('@')) ? 'Adresse email invalide' : null,
                      ),
                      const SizedBox(height: 18),
                      Row(
                        children: [
                          const Expanded(child: _Label('Mot de passe')),
                          GestureDetector(
                            onTap: _forgot,
                            child: Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Text('Mot de passe oublié ?',
                                  style: TextStyle(color: context.primary, fontWeight: FontWeight.w600, fontSize: 13)),
                            ),
                          ),
                        ],
                      ),
                      TextFormField(
                        controller: _password,
                        obscureText: _hidden,
                        autofillHints: const [AutofillHints.password],
                        onFieldSubmitted: (_) => _submit(),
                        decoration: InputDecoration(
                          hintText: '••••••••',
                          prefixIcon: const Icon(LucideIcons.lock, size: 18),
                          suffixIcon: IconButton(
                            onPressed: () => setState(() => _hidden = !_hidden),
                            icon: Icon(_hidden ? LucideIcons.eye : LucideIcons.eyeOff, size: 18, color: n.mutedForeground),
                          ),
                        ),
                        validator: (v) => (v == null || v.isEmpty) ? 'Mot de passe requis' : null,
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 14),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Palette.danger.withValues(alpha: .08),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: Palette.danger.withValues(alpha: .25)),
                          ),
                          child: Row(
                            children: [
                              const Icon(LucideIcons.triangleAlert, size: 16, color: Palette.danger),
                              const SizedBox(width: 8),
                              Expanded(child: Text(_error!, style: const TextStyle(color: Palette.danger, fontSize: 13))),
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 24),
                      FilledButton(
                        onPressed: _loading ? null : _submit,
                        child: _loading
                            ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                            : const Text('Se connecter'),
                      ),
                      const SizedBox(height: 20),
                      AppCard(
                        padding: const EdgeInsets.all(14),
                        child: Row(
                          children: [
                            IconBadge(LucideIcons.shieldCheck, size: 34),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                'Votre accès est créé par votre administrateur. Contactez-le si vous n\'avez pas encore de compte.',
                                style: TextStyle(color: n.mutedForeground, fontSize: 12.5, height: 1.4),
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (PlatformInfo.isIosBrowser && !PlatformInfo.isInstalledWebApp) ...[
                        const SizedBox(height: 12),
                        const _InstallHint(),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Sur iPhone, dans Safari : explique comment installer l'app sur l'écran d'accueil.
class _InstallHint extends StatelessWidget {
  const _InstallHint();

  @override
  Widget build(BuildContext context) {
    final n = context.n;
    final style = TextStyle(color: n.mutedForeground, fontSize: 12.5, height: 1.45);
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          IconBadge(LucideIcons.smartphone, size: 34),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text("Installer l'app sur votre iPhone",
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                const SizedBox(height: 4),
                Text.rich(
                  TextSpan(style: style, children: const [
                    TextSpan(text: 'Dans Safari, touchez '),
                    WidgetSpan(alignment: PlaceholderAlignment.middle, child: Icon(LucideIcons.share, size: 15)),
                    TextSpan(text: " Partager, puis « Sur l'écran d'accueil »."),
                  ]),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text(text, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
      );
}

class _ForgotSheet extends StatefulWidget {
  const _ForgotSheet({required this.controller});
  final TextEditingController controller;

  @override
  State<_ForgotSheet> createState() => _ForgotSheetState();
}

class _ForgotSheetState extends State<_ForgotSheet> {
  bool _sending = false;
  bool _sent = false;

  Future<void> _send() async {
    if (!widget.controller.text.contains('@')) return;
    setState(() => _sending = true);
    try {
      await context.read<AppState>().api.requestPasswordReset(widget.controller.text);
      if (mounted) setState(() => _sent = true);
    } catch (e) {
      if (mounted) showMessage(context, e.toString(), error: true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + MediaQuery.of(context).viewInsets.bottom),
      child: _sent
          ? Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const IconBadge(LucideIcons.mailCheck, color: Palette.success, size: 56),
                const SizedBox(height: 16),
                const Text('Vérifiez vos emails', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Text(
                  'Si un compte existe pour ${widget.controller.text}, un lien de réinitialisation vient d\'être envoyé.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: context.n.mutedForeground),
                ),
                const SizedBox(height: 20),
                FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Retour à la connexion')),
              ],
            )
          : Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Mot de passe oublié', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Text('Entrez votre email : nous vous enverrons un lien pour choisir un nouveau mot de passe.',
                    style: TextStyle(color: context.n.mutedForeground)),
                const SizedBox(height: 18),
                TextField(
                  controller: widget.controller,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(hintText: 'nom@entreprise.com', prefixIcon: Icon(LucideIcons.mail, size: 18)),
                ),
                const SizedBox(height: 18),
                FilledButton(
                  onPressed: _sending ? null : _send,
                  child: _sending
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Text('Envoyer le lien'),
                ),
              ],
            ),
    );
  }
}
