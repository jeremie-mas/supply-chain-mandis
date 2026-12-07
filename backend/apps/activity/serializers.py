from apps.common.serializers import SupabaseModelSerializer

from .models import ActivityLog, Notification


class ActivityLogSerializer(SupabaseModelSerializer):
    class Meta:
        model = ActivityLog
        fields = '__all__'
        read_only_fields = ('user_id', 'user_name', 'user_role', 'created_at')


class NotificationSerializer(SupabaseModelSerializer):
    class Meta:
        model = Notification
        fields = '__all__'
