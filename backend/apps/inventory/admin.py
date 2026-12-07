from django.contrib import admin

from .models import Decoder, Stock, StockMovement


@admin.register(Stock)
class StockAdmin(admin.ModelAdmin):
    list_display = ('product', 'pays', 'entrepot', 'quantite', 'seuil_min', 'updated_at')
    list_filter = ('pays', 'product')


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ('product', 'type', 'quantite', 'unite', 'pays', 'user_name', 'created_at')
    list_filter = ('type', 'pays')


@admin.register(Decoder)
class DecoderAdmin(admin.ModelAdmin):
    list_display = ('serial_number', 'carton_no', 'product', 'pays', 'status', 'assigned_order', 'created_at')
    list_filter = ('status', 'pays')
    search_fields = ('serial_number', 'carton_no')
