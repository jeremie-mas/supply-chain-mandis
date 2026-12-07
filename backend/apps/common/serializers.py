"""
Serializer de base : expose les modèles avec les mêmes noms de champs que Supabase.

Par défaut, DRF publie une clé étrangère `pays` sous le nom `pays`. Supabase (et donc le
front) l'appelle `pays_id`. Ce serializer renomme chaque clé étrangère avec son nom de
colonne (`pays_id`, `product_id`, `user_id`, `uploaded_by`…), en lecture comme en écriture.
"""
from django.db import models
from rest_framework import serializers


class SupabaseModelSerializer(serializers.ModelSerializer):
    def get_fields(self):
        fields = super().get_fields()
        model = self.Meta.model
        for model_field in model._meta.concrete_fields:
            if not isinstance(model_field, models.ForeignKey):
                continue
            name, column = model_field.name, model_field.column
            if name == column or name not in fields or column in fields:
                continue
            field = fields.pop(name)
            field.source = name if field.source in (None, name) else field.source
            fields[column] = field
        return fields
