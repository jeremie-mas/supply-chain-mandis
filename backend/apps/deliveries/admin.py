from django.contrib import admin
from .models import Expedition, Delivery, DeliveryIssue


class DeliveryIssueInline(admin.TabularInline):
    model = DeliveryIssue
    extra = 0


class DeliveryInline(admin.TabularInline):
    model = Delivery
    extra = 0


@admin.register(Expedition)
class ExpeditionAdmin(admin.ModelAdmin):
    list_display = ('tracking_number', 'order', 'transporter', 'driver_name', 'driver', 'origin', 'destination', 'shipping_cost', 'status', 'shipped_at')
    list_filter = ('status', 'transporter')
    search_fields = ('tracking_number', 'driver_name', 'driver_phone')
    inlines = [DeliveryInline]


@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    list_display = ('recipient_name', 'recipient_phone', 'status', 'confirmation_status', 'confirmed_by', 'delivered_at')
    list_filter = ('status', 'confirmation_status')
    search_fields = ('recipient_name', 'recipient_phone', 'confirmation_note')
    inlines = [DeliveryIssueInline]


@admin.register(DeliveryIssue)
class DeliveryIssueAdmin(admin.ModelAdmin):
    list_display = ('id', 'delivery', 'issue_type', 'reported_by', 'resolved', 'created_at')
    list_filter = ('issue_type', 'resolved')
    search_fields = ('description', 'resolution_note')
