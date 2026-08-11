from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('accounts', '0003_normalize_legacy_roles'),
        ('orders', '0002_order_client_name_order_client_type_order_locality_and_more'),
    ]

    operations = [
        migrations.AddField(model_name='order', name='shipment_transporter', field=models.CharField(blank=True, default='', max_length=150)),
        migrations.AddField(model_name='order', name='shipped_at', field=models.DateTimeField(blank=True, null=True)),
        migrations.AddField(model_name='order', name='shipped_by', field=models.ForeignKey(blank=True, null=True, on_delete=models.SET_NULL, related_name='shipped_orders', to=settings.AUTH_USER_MODEL)),
        migrations.AddField(model_name='order', name='delivery_confirmation_status', field=models.CharField(blank=True, default='', max_length=30)),
        migrations.AddField(model_name='order', name='delivery_confirmation_note', field=models.TextField(blank=True, default='')),
        migrations.AddField(model_name='order', name='delivery_photo_url', field=models.CharField(blank=True, default='', max_length=500)),
        migrations.AddField(model_name='order', name='delivery_confirmed_at', field=models.DateTimeField(blank=True, null=True)),
    ]
