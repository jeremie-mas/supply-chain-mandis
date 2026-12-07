from apps.common.serializers import SupabaseModelSerializer

from .models import Subscription


class SubscriptionSerializer(SupabaseModelSerializer):
    class Meta:
        model = Subscription
        fields = '__all__'
