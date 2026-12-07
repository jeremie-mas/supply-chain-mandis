from django.contrib import admin

from .models import Order, OrderItem, Voucher


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ('order_number', 'client', 'client_type', 'pays', 'status', 'payment_status', 'total', 'created_at')
    list_filter = ('status', 'payment_status', 'client_type', 'pays')
    search_fields = ('order_number', 'client')
    inlines = [OrderItemInline]


@admin.register(Voucher)
class VoucherAdmin(admin.ModelAdmin):
    list_display = ('voucher_number', 'formule', 'value', 'status', 'pays', 'assigned_to_user', 'expiration_date')
    list_filter = ('status', 'formule', 'pays')
    search_fields = ('voucher_number',)
