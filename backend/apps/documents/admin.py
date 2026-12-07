from django.contrib import admin

from .models import Document


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ('name', 'category', 'pays_id', 'uploaded_by_name', 'file_size', 'created_at')
    list_filter = ('category', 'pays_id')
    search_fields = ('name',)
