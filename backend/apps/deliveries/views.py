from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Expedition, Delivery, DeliveryIssue
from .serializers import (
    ExpeditionSerializer,
    DeliverySerializer,
    DeliveryIssueSerializer,
    ConfirmDeliverySerializer,
    ReportDeliveryIssueSerializer
)
from apps.orders.services import process_delivery_completion, process_delivery_confirmation
from apps.accounts.permissions import (
    IsAuthenticatedWithRole,
    IsCountryScopedOrAbove,
    IsGlobalRole,
    GLOBAL_ROLES,
    COUNTRY_SCOPED_ROLES,
)


class ExpeditionViewSet(viewsets.ModelViewSet):
    """
    Expéditions logistiques.
    """
    serializer_class = ExpeditionSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Expedition.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(order__pays_id=user.pays_id)
            return qs.none()
        # Les chauffeurs voient leurs expéditions assignées, ou les clients voient celles de leurs commandes
        return qs.filter(order__user=user) | qs.filter(driver=user)


class DeliveryViewSet(viewsets.ModelViewSet):
    """
    Livraisons avec synchronisation automatique sur la commande et l'expédition.
    - Status 'livree' -> marque l'expédition 'recue', la commande 'livree', et notifie le client.
    - confirm-delivery : action pour valider la conformité ou déclarer un litige.
    """
    serializer_class = DeliverySerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = Delivery.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(expedition__order__pays_id=user.pays_id)
            return qs.none()
        return qs.filter(expedition__order__user=user) | qs.filter(expedition__driver=user)

    def perform_update(self, serializer):
        """Synchroniser le statut de la commande à la livraison."""
        old_delivery = self.get_object()
        old_status = old_delivery.status

        updated_delivery = serializer.save()
        if updated_delivery.status == 'livree' and old_status != 'livree':
            process_delivery_completion(updated_delivery, operator_user=self.request.user)

    @action(detail=True, methods=['post'], url_path='confirm-delivery')
    def confirm_delivery(self, request, pk=None):
        """
        Confirmation de la livraison par le destinataire ou livreur.
        Accepte : status ('conforme' ou 'litige'), notes, photo_url, signature_url.
        """
        delivery = self.get_object()
        serializer = ConfirmDeliverySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        conf_status = serializer.validated_data['status']
        notes = serializer.validated_data.get('notes', '')
        photo_url = serializer.validated_data.get('photo_url', '')
        signature_url = serializer.validated_data.get('signature_url', '')

        process_delivery_confirmation(
            delivery=delivery,
            status=conf_status,
            notes=notes,
            photo_url=photo_url,
            signature_url=signature_url,
            operator_user=request.user
        )

        refreshed_delivery = self.get_object()
        return Response(
            DeliverySerializer(refreshed_delivery).data,
            status=status.HTTP_200_OK
        )

    @action(detail=True, methods=['post'], url_path='report-issue')
    def report_issue(self, request, pk=None):
        """
        Déclarer une anomalie / litige sur une livraison.
        """
        delivery = self.get_object()
        serializer = ReportDeliveryIssueSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        issue = DeliveryIssue.objects.create(
            delivery=delivery,
            issue_type=serializer.validated_data['issue_type'],
            description=serializer.validated_data['description'],
            photo_url=serializer.validated_data.get('photo_url', ''),
            reported_by=request.user
        )

        delivery.status = 'litige'
        delivery.confirmation_status = 'litige'
        delivery.confirmation_note = serializer.validated_data['description']
        delivery.save(update_fields=['status', 'confirmation_status', 'confirmation_note'])

        if delivery.expedition:
            delivery.expedition.status = 'litige'
            delivery.expedition.save(update_fields=['status'])

            if delivery.expedition.order:
                order = delivery.expedition.order
                order.delivery_confirmation_status = 'litige'
                order.delivery_confirmation_note = serializer.validated_data['description']
                order.save(update_fields=['delivery_confirmation_status', 'delivery_confirmation_note', 'updated_at'])

        return Response(
            DeliveryIssueSerializer(issue).data,
            status=status.HTTP_201_CREATED
        )


class DeliveryIssueViewSet(viewsets.ModelViewSet):
    """
    Gestion et suivi des incidents et litiges de livraison.
    """
    serializer_class = DeliveryIssueSerializer
    permission_classes = [IsAuthenticatedWithRole]

    def get_queryset(self):
        user = self.request.user
        qs = DeliveryIssue.objects.all().order_by('-created_at')
        if user.role in GLOBAL_ROLES:
            return qs
        if user.role in COUNTRY_SCOPED_ROLES:
            if user.pays_id:
                return qs.filter(delivery__expedition__order__pays_id=user.pays_id)
            return qs.none()
        return qs.filter(delivery__expedition__order__user=user)

    @action(detail=True, methods=['post'], url_path='resolve')
    def resolve(self, request, pk=None):
        """
        Résoudre un incident de livraison (réservé aux gestionnaires pays et globaux).
        """
        issue = self.get_object()
        user = request.user
        if user.role not in GLOBAL_ROLES and user.role not in COUNTRY_SCOPED_ROLES:
            return Response(
                {"detail": "Seul un responsable peut résoudre un litige."},
                status=status.HTTP_403_FORBIDDEN
            )

        resolution_note = request.data.get('resolution_note', '').strip()
        if not resolution_note:
            return Response(
                {"resolution_note": "Une note de résolution est obligatoire."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from django.utils import timezone
        issue.resolved = True
        issue.resolution_note = resolution_note
        issue.resolved_at = timezone.now()
        issue.resolved_by = user
        issue.save()

        return Response(DeliveryIssueSerializer(issue).data, status=status.HTTP_200_OK)

