from django.db import migrations


def normalize_legacy_roles(apps, schema_editor):
    User = apps.get_model('accounts', 'User')
    User.objects.filter(role__in=('super_admin', 'admin')).update(role='administrateur')
    User.objects.filter(role='agent').update(role='commercial_terrain')
    User.objects.filter(role='client').update(role='client_direct')


class Migration(migrations.Migration):
    dependencies = [('accounts', '0002_alter_user_role')]

    operations = [migrations.RunPython(normalize_legacy_roles, migrations.RunPython.noop)]
