from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import ModuleAccess, User, ViewSetting


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('email', 'first_name', 'last_name', 'role', 'pays', 'phone', 'is_active')
    list_filter = ('role', 'pays', 'is_staff', 'is_active')
    search_fields = ('email', 'first_name', 'last_name', 'phone')
    ordering = ('email',)
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Profil', {'fields': ('first_name', 'last_name', 'phone', 'localite', 'pays', 'role', 'avatar_url')}),
        ('Permissions', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
    )
    add_fieldsets = (
        (None, {'classes': ('wide',), 'fields': ('email', 'role', 'pays', 'password1', 'password2')}),
    )

    # Pas de suppression depuis l'admin : désactivation uniquement
    def delete_queryset(self, request, queryset):
        queryset.update(is_active=False)


@admin.register(ModuleAccess)
class ModuleAccessAdmin(admin.ModelAdmin):
    list_display = ('role', 'module_key', 'is_enabled')
    list_filter = ('role', 'module_key', 'is_enabled')


@admin.register(ViewSetting)
class ViewSettingAdmin(admin.ModelAdmin):
    list_display = ('role', 'module_key', 'column_key', 'user', 'is_visible')
    list_filter = ('role', 'module_key', 'is_visible')
