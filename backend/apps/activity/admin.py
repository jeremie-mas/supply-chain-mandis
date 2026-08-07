from django.contrib import admin
from .models import ActivityLog, Notification


@admin.register(ActivityLog)
class ActivityLogAdmin(admin.ModelAdmin):
    list_display = ('module', 'action', 'user_name', 'user_role', 'entity_label', 'created_at')
    list_filter = ('module', 'action')
    search_fields = ('module', 'action', 'user_name', 'entity_label')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('title', 'user', 'is_read', 'created_at')
    list_filter = ('is_read',)
    search_fields = ('title', 'message', 'user__email')
