from django.contrib import admin

from .models import Subscription


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ('client_name', 'kind', 'status', 'pays_id', 'formula', 'created_by_name', 'created_at')
    list_filter = ('status', 'kind', 'pays_id')
    search_fields = ('client_name', 'decoder_number', 'voucher_number')
