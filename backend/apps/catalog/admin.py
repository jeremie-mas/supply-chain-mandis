from django.contrib import admin
from .models import Country, CommercialZone, Product, VoucherFormulePrice


@admin.register(Country)
class CountryAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'currency', 'flag_emoji', 'is_active')
    search_fields = ('name', 'code')


@admin.register(CommercialZone)
class CommercialZoneAdmin(admin.ModelAdmin):
    list_display = ('region', 'pays', 'prefecture', 'commune', 'scope_level')
    list_filter = ('pays', 'scope_level')


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('reference', 'name', 'category', 'prix_achat', 'prix_vente', 'is_active')
    list_filter = ('category', 'is_active', 'pays')
    search_fields = ('reference', 'name')


@admin.register(VoucherFormulePrice)
class VoucherFormulePriceAdmin(admin.ModelAdmin):
    list_display = ('formule', 'duree_mois', 'pays', 'prix_standard', 'prix_partenaire')
    list_filter = ('pays', 'duree_mois')
