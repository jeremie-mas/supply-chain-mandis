import 'api.dart';
import 'app_state.dart';
import 'roles.dart';

/// Accès aux données métier, avec les mêmes requêtes et les mêmes écritures que le web.
class Data {
  Data(this.state);
  final AppState state;

  Api get api => state.api;
  AppUser get user => state.user!;

  String _now() => DateTime.now().toUtc().toIso8601String();

  /// Filtre pays : les rôles non globaux ne voient que leur pays (comme le sélecteur du web).
  Map<String, String> get _countryFilter =>
      (!isGlobal(user.role) && user.paysId != null) ? {'pays_id': 'eq.${user.paysId}'} : {};

  // ------------------------------------------------------------ commandes

  static const orderSelect =
      '*,order_items(id,product_name,quantity,unit_price,product_id,voucher_formule)';

  Future<List<Map<String, dynamic>>> orders({int? limit}) {
    final filters = <String, String>{..._countryFilter};
    if (isSelfOrderer(user.role)) filters['created_by'] = 'eq.${user.id}';
    return api.select('orders', select: orderSelect, filters: filters, order: 'created_at.desc', limit: limit);
  }

  Future<Map<String, dynamic>?> order(String id) async {
    final rows = await api.select('orders', select: orderSelect, filters: {'id': 'eq.$id'});
    return rows.isEmpty ? null : rows.first;
  }

  Future<void> log(String module, String action, Map<String, dynamic> order, String label,
      [Map<String, dynamic> details = const {}]) async {
    try {
      await api.insert('activity_logs', {
        'user_id': user.id,
        'user_name': user.fullName,
        'user_role': user.role,
        'module': module,
        'action': action,
        'entity_id': order['id']?.toString(),
        'entity_label': label,
        'pays_id': order['pays_id'] ?? user.paysId,
        'details': details,
      });
    } catch (_) {
      // Le journal ne doit jamais bloquer l'action
    }
  }

  Future<void> _updateOrder(Map<String, dynamic> order, Map<String, dynamic> values) async {
    final rows = await api.update('orders', values, {'id': 'eq.${order['id']}'});
    if (rows.isEmpty) throw ApiException('La commande n\'a pas pu être modifiée.');
  }

  Future<void> validateDO(Map<String, dynamic> o) async {
    await _updateOrder(o, {
      'status': 'validee_do',
      'validation_do_at': _now(),
      'validation_do_by': user.id,
      'validation_do_by_name': user.fullName,
    });
    await log('orders', 'validate', o, 'Commande ${o['order_number']} (Validation DO)');
  }

  Future<void> validateVentes(Map<String, dynamic> o) async {
    await _updateOrder(o, {
      'status': 'validee_ventes',
      'validation_ventes_at': _now(),
      'validation_ventes_by': user.id,
      'validation_ventes_by_name': user.fullName,
    });
    await log('orders', 'validate', o, 'Commande ${o['order_number']} (Validation Ventes)');
  }

  Future<void> validatePayment(Map<String, dynamic> o, {String? reference, String? note}) async {
    final notes = [o['notes'], if (note != null && note.isNotEmpty) 'Validation: $note']
        .where((e) => e != null && e.toString().isNotEmpty)
        .join('\n');
    await _updateOrder(o, {
      'payment_status': 'paye',
      'payment_reference': (reference != null && reference.isNotEmpty) ? reference : o['payment_reference'],
      'payment_validated_at': _now(),
      'payment_validated_by': user.fullName,
      'notes': notes.isEmpty ? null : notes,
    });
    await log('payments', 'validate', o, 'Paiement validé ${o['order_number']}');
  }

  Future<void> rejectPayment(Map<String, dynamic> o) async {
    await _updateOrder(o, {'payment_status': 'refuse'});
    await log('payments', 'cancel', o, 'Paiement rejeté ${o['order_number']}');
  }

  Future<void> submitMobileMoney(Map<String, dynamic> o, {required String operator, required String phone, required String reference}) async {
    await _updateOrder(o, {
      'payment_method': 'mobile_money',
      'payment_operator': operator,
      'payment_phone': phone,
      'payment_reference': reference,
      'payment_submitted_at': _now(),
      'payment_status': 'en_attente_validation',
    });
    await log('payments', 'create', o, 'Soumission paiement ${o['order_number']}',
        {'method': 'mobile_money', 'operator': operator, 'reference': reference});
  }

  Future<void> ship(Map<String, dynamic> o, {String? transporter}) async {
    final values = <String, dynamic>{'status': 'en_livraison'};
    if (transporter != null && transporter.trim().isNotEmpty) {
      values['shipment_transporter'] = transporter.trim();
      values['shipped_at'] = _now();
      values['shipped_by'] = user.id;
    }
    await _updateOrder(o, values);
    await log('orders', 'status_change', o, 'Commande ${o['order_number']} (Expédiée)');
  }

  /// Confirmation de réception par le client. Les sorties de stock sont faites par Django
  /// (triggers à la validation Ventes et à l'expédition), pas ici.
  Future<void> confirmDelivery(Map<String, dynamic> o, {required bool conforme, String? note}) async {
    await _updateOrder(o, {
      'delivery_confirmation_status': conforme ? 'conforme' : 'litige',
      'delivery_confirmation_note': (note == null || note.trim().isEmpty) ? null : note.trim(),
      'delivery_confirmed_at': _now(),
      if (conforme) 'status': 'livree',
    });
    await log('deliveries', conforme ? 'update' : 'cancel', o,
        'Livraison ${o['order_number']} (${conforme ? 'conforme' : 'litige'})');
  }

  Future<void> cancelOrder(Map<String, dynamic> o, String reason) async {
    final notes = [o['notes'], 'Annulation: $reason'].where((e) => e != null && e.toString().isNotEmpty).join('\n');
    await _updateOrder(o, {'status': 'annulee', 'notes': notes});
    await log('orders', 'cancel', o, 'Annulation commande ${o['order_number']}', {'reason': reason});
  }

  // ------------------------------------------------------------ création de commande

  Future<List<Map<String, dynamic>>> products() =>
      api.select('products', filters: {'is_active': 'eq.true'}, order: 'name.asc');

  Future<Map<String, int>> voucherPrices() async {
    final rows = await api.select('voucher_formule_prices', select: 'formule,prix_vente');
    return {for (final r in rows) r['formule'].toString(): (r['prix_vente'] as num).toInt()};
  }

  Future<int?> decoderCartonPrice() async {
    final rows = await api.select('decoder_role_prices', select: 'prix_carton', filters: {'role': 'eq.${user.role}'});
    return rows.isEmpty ? null : (rows.first['prix_carton'] as num?)?.toInt();
  }

  /// Vérifie les autorisations et quotas des profils client (même fonction que le web).
  Future<List<String>> checkClientOrder(List<Map<String, dynamic>> items) async {
    final res = await api.rpc('check_client_order_allowed', {
      '_items': [
        for (final i in items) {'product_id': i['product_id'], 'product_name': i['product_name'], 'quantity': i['quantity']}
      ],
    });
    if (res is! Map || res['allowed'] != false) return [];
    return [
      for (final e in (res['errors'] as List? ?? []))
        switch (e['reason']) {
          'not_allowed' => '${e['product_name'] ?? 'Produit'} : non autorisé pour votre compte',
          'quota_exceeded' =>
            '${e['product_name'] ?? 'Produit'} : quota mensuel dépassé (${e['used']}/${e['quota']}, demande ${e['requested']})',
          _ => '${e['product_name'] ?? 'Produit'} : ${e['reason']}',
        }
    ];
  }

  Future<List<Map<String, dynamic>>> localities() => api.select('localities',
      select: 'region,prefecture,commune,canton,localite', filters: {'pays_id': 'eq.${user.paysId ?? 'tg'}'});

  Future<Map<String, dynamic>> createOrder({
    required String client,
    required String clientType,
    required List<Map<String, dynamic>> items,
    Map<String, String?> locality = const {},
  }) async {
    final paysId = user.paysId ?? 'ci';
    final orderNumber = 'CMD-${paysId.toUpperCase()}-${DateTime.now().millisecondsSinceEpoch.toRadixString(36).toUpperCase()}';
    final total = items.fold<int>(0, (s, i) => s + (i['unit_price'] as int) * (i['quantity'] as int));
    final created = await api.insert('orders', {
      'order_number': orderNumber,
      'client': client,
      'client_type': clientType,
      'total': total,
      'pays_id': paysId,
      'created_by': user.id,
      'created_by_role': user.role,
      'locality_region': locality['region'],
      'locality_prefecture': locality['prefecture'],
      'locality_commune': locality['commune'],
      'locality_canton': locality['canton'],
      'locality_name': locality['localite'],
    });
    if (created.isEmpty) throw ApiException('Création impossible.');
    final order = created.first;
    await api.insert('order_items', [for (final i in items) {...i, 'order_id': order['id']}]);
    await log('orders', 'create', order, 'Commande $orderNumber', {'client': client, 'total': total});
    return order;
  }

  // ------------------------------------------------------------ autres modules

  Future<List<Map<String, dynamic>>> stock() async {
    final results = await Future.wait([
      api.select('stock', filters: _countryFilter),
      api.select('products', select: 'id,name,reference,category,sous_type,unite,prix_vente'),
    ]);
    final products = {for (final p in results[1]) p['id']: p};
    return [
      for (final s in results[0]) {...s, 'product': products[s['product_id']]}
    ]..sort((a, b) => ((a['quantite'] as num) - (b['quantite'] as num)).toInt());
  }

  Future<List<Map<String, dynamic>>> subscriptions() {
    final filters = <String, String>{..._countryFilter};
    if (isFieldPartner(user.role) || user.role == 'vendeur') filters['created_by'] = 'eq.${user.id}';
    return api.select('subscriptions', filters: filters, order: 'created_at.desc');
  }

  Future<List<Map<String, dynamic>>> notifications() => api.select('notifications',
      filters: {'user_id': 'eq.${user.id}'}, order: 'created_at.desc', limit: 100);

  Future<void> markNotificationsRead() async {
    await api.update('notifications', {'is_read': true}, {'user_id': 'eq.${user.id}', 'is_read': 'eq.false'});
    await state.refreshUnread();
  }

  Future<void> markNotificationRead(String id) async {
    await api.update('notifications', {'is_read': true}, {'id': 'eq.$id'});
    await state.refreshUnread();
  }
}

/// Ce que l'utilisateur peut faire sur une commande (mêmes conditions que les boutons du web).
class OrderActions {
  OrderActions(this.role, this.userId, this.o);
  final String role;
  final String userId;
  final Map<String, dynamic> o;

  String get status => (o['status'] ?? 'en_attente').toString();
  String get payment => (o['payment_status'] ?? 'en_attente').toString();
  bool get isMine => o['created_by']?.toString() == userId;

  bool get validateDO => canValidateDO(role) && status == 'en_attente';
  bool get validateVentes => canValidateVentes(role) && status == 'validee_do';
  bool get validatePayment => canValidatePayment(role) && payment == 'en_attente_validation';

  bool get ship {
    if (!canShip(role) || isSelfOrderer(role)) return false;
    if (status == 'validee_ventes') {
      // Point de vente et grossiste doivent avoir payé avant l'expédition
      return !payBeforeDeliveryRoles.contains(o['created_by_role']) || payment == 'paye';
    }
    return status == 'en_preparation' && payment == 'paye';
  }

  bool get pay {
    if (!isSelfOrderer(role) || !isMine) return false;
    if (!(payment == 'en_attente' || payment == 'refuse') || ['livree', 'annulee'].contains(status)) {
      // Boutique et commercial terrain paient après la livraison
      return isDeliverBeforePay(role) && status == 'livree' && (payment == 'en_attente' || payment == 'refuse');
    }
    if (isPayBeforeDelivery(role)) return true;
    return ['validee_ventes', 'en_preparation', 'en_livraison'].contains(status);
  }

  bool get confirmReception =>
      isSelfOrderer(role) && isMine && status == 'en_livraison' && o['delivery_confirmation_status'] == null;

  bool get cancel {
    if (['livree', 'annulee'].contains(status)) return false;
    if (canManageOrders(role)) return true;
    return isMine && ['en_attente', 'validee_do', 'validee_ventes', 'en_preparation'].contains(status);
  }

  bool get any => validateDO || validateVentes || validatePayment || ship || pay || confirmReception;
}
