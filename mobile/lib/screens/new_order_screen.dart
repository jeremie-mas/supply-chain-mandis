import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_state.dart';
import '../core/data.dart';
import '../core/format.dart';
import '../core/roles.dart';
import '../core/theme.dart';
import '../widgets/common.dart';
import 'order_detail_screen.dart';

class _Line {
  _Line(this.product);
  final Map<String, dynamic> product;
  int quantity = 1;
  String? formule;
}

/// Création d'une commande, avec les mêmes règles de prix et de contrôle que le web.
class NewOrderScreen extends StatefulWidget {
  const NewOrderScreen({super.key});

  @override
  State<NewOrderScreen> createState() => _NewOrderScreenState();
}

class _NewOrderScreenState extends State<NewOrderScreen> {
  late final Data _data = Data(context.read<AppState>());
  late Future<void> _loading;
  List<Map<String, dynamic>> _products = [];
  Map<String, int> _voucherPrices = {};
  int? _decoderPrice;
  List<Map<String, dynamic>> _localities = [];
  final _lines = <_Line>[];
  final _client = TextEditingController();
  String _clientType = 'boutique';
  final _locality = <String, String?>{};
  bool _submitting = false;

  String get _role => _data.user.role;
  bool get _self => isSelfOrderer(_role);
  bool get _needsLocality => _role == 'commercial_terrain' || _role == 'responsable_regional';

  @override
  void initState() {
    super.initState();
    _loading = _load();
  }

  Future<void> _load() async {
    final results = await Future.wait([
      _data.products(),
      _data.voucherPrices(),
      _data.decoderCartonPrice(),
      if (_needsLocality) _data.localities() else Future.value(<Map<String, dynamic>>[]),
    ]);
    _products = results[0] as List<Map<String, dynamic>>;
    _voucherPrices = results[1] as Map<String, int>;
    _decoderPrice = results[2] as int?;
    _localities = results[3] as List<Map<String, dynamic>>;
  }

  bool _isVoucher(Map<String, dynamic> p) => p['category'] == 'Voucher';

  int _unitPrice(_Line l) {
    final p = l.product;
    if (_isVoucher(p) && l.formule != null && _voucherPrices[l.formule] != null) return _voucherPrices[l.formule]!;
    if (p['category'] == 'Décodeur' && _decoderPrice != null) return _decoderPrice!;
    return (p['prix_vente'] as num? ?? 0).toInt();
  }

  String _productName(Map<String, dynamic> p) =>
      '${p['name']}${(p['sous_type'] ?? '').toString().isNotEmpty ? ' ${p['sous_type']}' : ''}';

  int get _total => _lines.fold(0, (s, l) => s + _unitPrice(l) * l.quantity);

  List<String> get _formules => _voucherPrices.isNotEmpty ? (_voucherPrices.keys.toList()..sort()) : ['friendly', 'king', 'queen'];

  Future<void> _pickProduct() async {
    final picked = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => _ProductPicker(products: _products, nameOf: _productName),
    );
    if (picked == null) return;
    setState(() {
      final existing = _lines.where((l) => l.product['id'] == picked['id'] && !_isVoucher(picked));
      if (existing.isNotEmpty) {
        existing.first.quantity++;
      } else {
        _lines.add(_Line(picked));
      }
    });
  }

  Future<void> _submit() async {
    final client = _self ? _data.user.fullName : _client.text.trim();
    if (client.isEmpty) return showMessage(context, 'Indiquez le client.', error: true);
    if (_lines.isEmpty) return showMessage(context, 'Ajoutez au moins un produit.', error: true);
    if (_lines.any((l) => _isVoucher(l.product) && l.formule == null)) {
      return showMessage(context, 'Choisissez la formule (KING, QUEEN ou FRIENDLY) de chaque voucher.', error: true);
    }
    if (_needsLocality && (_locality['canton'] ?? '').isEmpty) {
      return showMessage(context, 'Sélectionnez le canton de votre zone d\'intervention.', error: true);
    }
    final items = [
      for (final l in _lines)
        {
          'product_id': l.product['id'],
          'product_name': _productName(l.product) + (l.formule != null ? ' ${l.formule!.toUpperCase()}' : ''),
          'quantity': l.quantity,
          'unit_price': _unitPrice(l),
          'voucher_formule': _isVoucher(l.product) ? l.formule : null,
        }
    ];
    setState(() => _submitting = true);
    try {
      if (_self) {
        final errors = await _data.checkClientOrder(items);
        if (errors.isNotEmpty) {
          if (mounted) showMessage(context, 'Commande refusée :\n${errors.join('\n')}', error: true);
          return;
        }
      }
      final order = await _data.createOrder(
        client: client,
        clientType: _self ? (_role == 'client_grossiste' ? 'grossiste' : 'boutique') : _clientType,
        items: items,
        locality: _locality,
      );
      if (!mounted) return;
      showMessage(
        context,
        isPayBeforeDelivery(_role)
            ? '${order['order_number']} créée — procédez au paiement.'
            : '${order['order_number']} créée — en attente de validation.',
      );
      Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: order['id'].toString())));
    } catch (e) {
      if (mounted) showMessage(context, e.toString(), error: true);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<void>(
      future: _loading,
      builder: (context, snap) {
        return Scaffold(
          bottomNavigationBar: _bottomBar(),
          body: PageScaffold(
            title: 'Nouvelle commande',
            subtitle: _self ? 'Pour ${_data.user.fullName}' : 'Pour un client',
            children: [
              if (snap.connectionState != ConnectionState.done)
                const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
              else if (snap.hasError)
                ErrorState(error: snap.error!, onRetry: () => setState(() => _loading = _load()))
              else ...[
                if (!_self) ...[
                  const SectionTitle('Client'),
                  TextField(
                    controller: _client,
                    decoration: const InputDecoration(labelText: 'Nom du client', prefixIcon: Icon(LucideIcons.store, size: 18)),
                  ),
                  const SizedBox(height: 10),
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'boutique', label: Text('Boutique')),
                      ButtonSegment(value: 'grossiste', label: Text('Grossiste')),
                    ],
                    selected: {_clientType},
                    onSelectionChanged: (v) => setState(() => _clientType = v.first),
                  ),
                  const SizedBox(height: 8),
                ],
                if (_needsLocality) ...[
                  const SectionTitle('Zone de livraison'),
                  _LocalityPicker(localities: _localities, value: _locality, onChanged: () => setState(() {})),
                  const SizedBox(height: 8),
                ],
                SectionTitle('Produits', action: _lines.isEmpty ? null : 'Ajouter', onAction: _pickProduct),
                if (_lines.isEmpty)
                  AppCard(
                    onTap: _pickProduct,
                    child: Column(
                      children: [
                        const IconBadge(LucideIcons.plus, size: 48),
                        const SizedBox(height: 10),
                        const Text('Ajouter un produit', style: TextStyle(fontWeight: FontWeight.w700)),
                        Text('${_products.length} produits disponibles', style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
                      ],
                    ),
                  )
                else
                  for (final l in _lines) Padding(padding: const EdgeInsets.only(bottom: 10), child: _lineCard(l)),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _lineCard(_Line l) {
    final n = context.n;
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const IconBadge(LucideIcons.package, size: 38),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_productName(l.product), style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text('${formatCFA(_unitPrice(l))} / ${l.product['unite'] ?? 'unité'}',
                        style: TextStyle(color: n.mutedForeground, fontSize: 12.5)),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => setState(() => _lines.remove(l)),
                icon: Icon(LucideIcons.trash2, size: 18, color: n.mutedForeground),
              ),
            ],
          ),
          if (_isVoucher(l.product)) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              children: [
                for (final f in _formules)
                  ChoiceChip(
                    label: Text(f.toUpperCase()),
                    selected: l.formule == f,
                    labelStyle: TextStyle(color: l.formule == f ? Colors.white : null, fontWeight: FontWeight.w600),
                    onSelected: (_) => setState(() => l.formule = f),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 10),
          Row(
            children: [
              _Stepper(value: l.quantity, onChanged: (v) => setState(() => l.quantity = v)),
              const Spacer(),
              Text(formatCFA(_unitPrice(l) * l.quantity), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            ],
          ),
        ],
      ),
    );
  }

  Widget _bottomBar() {
    return Container(
      decoration: BoxDecoration(color: context.n.card, border: Border(top: BorderSide(color: context.n.border))),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Total', style: TextStyle(color: context.n.mutedForeground, fontSize: 12.5)),
                  FittedBox(child: Text(formatCFA(_total), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
                ],
              ),
            ),
            SizedBox(
              width: 170,
              child: FilledButton(
                onPressed: _submitting || _lines.isEmpty ? null : _submit,
                child: _submitting
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Text('Commander'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.value, required this.onChanged});
  final int value;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget btn(IconData icon, VoidCallback? onTap) => InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(border: Border.all(color: context.n.border), borderRadius: BorderRadius.circular(10)),
            child: Icon(icon, size: 16, color: onTap == null ? context.n.border : null),
          ),
        );
    return Row(
      children: [
        btn(LucideIcons.minus, value > 1 ? () => onChanged(value - 1) : null),
        GestureDetector(
          onTap: () async {
            final c = TextEditingController(text: '$value');
            final v = await showDialog<int>(
              context: context,
              builder: (ctx) => AlertDialog(
                title: const Text('Quantité'),
                content: TextField(controller: c, keyboardType: TextInputType.number, autofocus: true),
                actions: [
                  TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Annuler')),
                  TextButton(onPressed: () => Navigator.pop(ctx, int.tryParse(c.text)), child: const Text('OK')),
                ],
              ),
            );
            if (v != null && v > 0) onChanged(v);
          },
          child: SizedBox(
            width: 48,
            child: Text('$value', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
          ),
        ),
        btn(LucideIcons.plus, () => onChanged(value + 1)),
      ],
    );
  }
}

class _ProductPicker extends StatefulWidget {
  const _ProductPicker({required this.products, required this.nameOf});
  final List<Map<String, dynamic>> products;
  final String Function(Map<String, dynamic>) nameOf;

  @override
  State<_ProductPicker> createState() => _ProductPickerState();
}

class _ProductPickerState extends State<_ProductPicker> {
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final list = widget.products
        .where((p) => '${widget.nameOf(p)} ${p['reference']} ${p['category']}'.toLowerCase().contains(_q.toLowerCase()))
        .toList();
    return SizedBox(
      height: MediaQuery.of(context).size.height * .8,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: TextField(
              onChanged: (v) => setState(() => _q = v),
              decoration: const InputDecoration(hintText: 'Rechercher un produit…', prefixIcon: Icon(LucideIcons.search, size: 18)),
            ),
          ),
          Expanded(
            child: list.isEmpty
                ? const EmptyState(icon: LucideIcons.packageSearch, title: 'Aucun produit')
                : ListView.separated(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                    itemCount: list.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (_, i) {
                      final p = list[i];
                      return AppCard(
                        padding: const EdgeInsets.all(12),
                        onTap: () => Navigator.pop(context, p),
                        child: Row(
                          children: [
                            const IconBadge(LucideIcons.package, size: 38),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(widget.nameOf(p), style: const TextStyle(fontWeight: FontWeight.w600)),
                                  Text('${p['category']} · ${p['reference']}',
                                      style: TextStyle(color: context.n.mutedForeground, fontSize: 12)),
                                ],
                              ),
                            ),
                            Text(formatCFA(p['prix_vente']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                          ],
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

/// Sélection en cascade région → préfecture → commune → canton → localité.
class _LocalityPicker extends StatelessWidget {
  const _LocalityPicker({required this.localities, required this.value, required this.onChanged});
  final List<Map<String, dynamic>> localities;
  final Map<String, String?> value;
  final VoidCallback onChanged;

  static const _levels = ['region', 'prefecture', 'commune', 'canton', 'localite'];
  static const _labels = {
    'region': 'Région',
    'prefecture': 'Préfecture',
    'commune': 'Commune',
    'canton': 'Canton',
    'localite': 'Localité',
  };

  List<String> _options(String level) {
    final idx = _levels.indexOf(level);
    final rows = localities.where((r) {
      for (var i = 0; i < idx; i++) {
        final k = _levels[i];
        if (value[k] != null && (r[k] ?? '').toString() != value[k]) return false;
      }
      return true;
    });
    return rows.map((r) => (r[level] ?? '').toString()).where((s) => s.isNotEmpty).toSet().toList()..sort();
  }

  @override
  Widget build(BuildContext context) {
    if (localities.isEmpty) {
      return const AppCard(child: Text('Aucune localité disponible pour votre pays.'));
    }
    return Column(
      children: [
        for (final level in _levels)
          Builder(builder: (context) {
            final idx = _levels.indexOf(level);
            // Un niveau s'ouvre quand tous les niveaux précédents sont choisis (ou n'ont aucune valeur, ex. commune)
            var enabled = true;
            for (var i = 0; i < idx; i++) {
              if (value[_levels[i]] == null && _options(_levels[i]).isNotEmpty) enabled = false;
            }
            final opts = enabled ? _options(level) : <String>[];
            if (enabled && opts.isEmpty) return const SizedBox.shrink();
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: DropdownButtonFormField<String>(
                key: ValueKey('$level-${value[level]}-${opts.length}'),
                initialValue: opts.contains(value[level]) ? value[level] : null,
                isExpanded: true,
                decoration: InputDecoration(labelText: _labels[level]),
                items: [for (final o in opts) DropdownMenuItem(value: o, child: Text(o, overflow: TextOverflow.ellipsis))],
                onChanged: enabled
                    ? (v) {
                        value[level] = v;
                        for (var i = idx + 1; i < _levels.length; i++) {
                          value[_levels[i]] = null;
                        }
                        onChanged();
                      }
                    : null,
              ),
            );
          }),
      ],
    );
  }
}
