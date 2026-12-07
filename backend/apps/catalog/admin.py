from django.contrib import admin

from .models import (
    ClientProductAccess, CommercialZone, DecoderRolePrice, Locality, Pays, Product, VoucherFormulePrice,
)


@admin.register(Pays)
class PaysAdmin(admin.ModelAdmin):
    list_display = ('id', 'nom', 'code', 'devise')


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('reference', 'name', 'category', 'prix_achat', 'prix_vente', 'pays', 'is_active')
    list_filter = ('category', 'is_active', 'pays')
    search_fields = ('reference', 'name')


@admin.register(VoucherFormulePrice)
class VoucherFormulePriceAdmin(admin.ModelAdmin):
    list_display = ('formule', 'prix_achat', 'prix_vente', 'updated_at')


@admin.register(DecoderRolePrice)
class DecoderRolePriceAdmin(admin.ModelAdmin):
    list_display = ('role', 'prix_unite', 'prix_carton', 'updated_at')


@admin.register(Locality)
class LocalityAdmin(admin.ModelAdmin):
    list_display = ('localite', 'canton', 'commune', 'prefecture', 'region', 'pays_id')
    list_filter = ('pays_id', 'region')
    search_fields = ('localite', 'canton', 'commune', 'prefecture')


@admin.register(CommercialZone)
class CommercialZoneAdmin(admin.ModelAdmin):
    list_display = ('user', 'scope_level', 'region', 'prefecture', 'commune', 'canton', 'pays_id')
    list_filter = ('pays_id', 'scope_level')


@admin.register(ClientProductAccess)
class ClientProductAccessAdmin(admin.ModelAdmin):
    list_display = ('user', 'product', 'is_allowed', 'monthly_quota')
    list_filter = ('is_allowed',)
