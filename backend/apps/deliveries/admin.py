from django.contrib import admin
from .models import Expedition, Delivery


class DeliveryInline(admin.TabularInline):
    model = Delivery
    extra = 0


@admin.register(Expedition)
class ExpeditionAdmin(admin.ModelAdmin):
    list_display = ('tracking_number', 'order', 'transporter', 'origin', 'destination', 'status', 'shipped_at')
    list_filter = ('status', 'transporter')
    search_fields = ('tracking_number', 'driver_name', 'driver_phone')
    inlines = [DeliveryInline]


@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    list_display = ('recipient_name', 'recipient_phone', 'status', 'delivered_at')
    list_filter = ('status',)
    search_fields = ('recipient_name', 'recipient_phone')
