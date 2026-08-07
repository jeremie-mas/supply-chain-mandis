from django.contrib import admin
from .models import Inventory, Decoder, StockMovement


@admin.register(Inventory)
class InventoryAdmin(admin.ModelAdmin):
    list_display = ('product', 'pays', 'localite', 'quantity', 'reorder_level', 'updated_at')
    list_filter = ('pays', 'product')


@admin.register(Decoder)
class DecoderAdmin(admin.ModelAdmin):
    list_display = ('serial_number', 'product', 'pays', 'status', 'assigned_user', 'created_at')
    list_filter = ('status', 'pays')
    search_fields = ('serial_number', 'mac_address')


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ('product', 'movement_type', 'quantity', 'pays', 'user', 'created_at')
    list_filter = ('movement_type', 'pays')
