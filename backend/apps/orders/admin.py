from django.contrib import admin
from .models import Order, OrderItem, Voucher


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ('order_number', 'user', 'pays', 'status', 'total_amount', 'created_at')
    list_filter = ('status', 'pays')
    search_fields = ('order_number', 'user__email')
    inlines = [OrderItemInline]


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    list_display = ('code', 'formule', 'duree_mois', 'pays', 'status', 'used_by', 'created_at')
    list_filter = ('status', 'formule', 'pays')
    search_fields = ('code',)
