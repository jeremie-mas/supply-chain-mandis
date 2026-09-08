from django.contrib import admin
from .models import Payment, Subscription


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('transaction_reference', 'user', 'amount', 'payment_method', 'status', 'created_at')
    list_filter = ('status', 'payment_method', 'pays')
    search_fields = ('transaction_reference', 'user__email')


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ('formule', 'user', 'decoder_serial_number', 'status', 'start_date', 'end_date')
    list_filter = ('status', 'formule')
    search_fields = ('user__email', 'decoder_serial_number')
