from rest_framework import serializers
from .models import Expedition, Delivery, DeliveryIssue


class DeliveryIssueSerializer(serializers.ModelSerializer):
    reported_by_name = serializers.ReadOnlyField(source='reported_by.full_name')
    resolved_by_name = serializers.ReadOnlyField(source='resolved_by.full_name')

    class Meta:
        model = DeliveryIssue
        fields = '__all__'


class DeliverySerializer(serializers.ModelSerializer):
    issues = DeliveryIssueSerializer(many=True, read_only=True)
    confirmed_by_name = serializers.ReadOnlyField(source='confirmed_by.full_name')
    order_number = serializers.ReadOnlyField(source='expedition.order.order_number')
    order_id = serializers.ReadOnlyField(source='expedition.order.id')
    tracking_number = serializers.ReadOnlyField(source='expedition.tracking_number')
    transporter = serializers.ReadOnlyField(source='expedition.transporter')

    class Meta:
        model = Delivery
        fields = '__all__'


class ExpeditionSerializer(serializers.ModelSerializer):
    deliveries = DeliverySerializer(many=True, read_only=True)
    order_number = serializers.ReadOnlyField(source='order.order_number')
    driver_user_name = serializers.ReadOnlyField(source='driver.full_name')

    class Meta:
        model = Expedition
        fields = '__all__'


class ConfirmDeliverySerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=['conforme', 'litige'])
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    photo_url = serializers.CharField(required=False, allow_blank=True, default='')
    signature_url = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if attrs.get('status') == 'litige' and not attrs.get('notes', '').strip():
            raise serializers.ValidationError({"notes": "Une note explicative est requise en cas de litige."})
        return attrs


class ReportDeliveryIssueSerializer(serializers.Serializer):
    issue_type = serializers.ChoiceField(choices=DeliveryIssue.ISSUE_TYPE_CHOICES)
    description = serializers.CharField(required=True)
    photo_url = serializers.CharField(required=False, allow_blank=True, default='')
