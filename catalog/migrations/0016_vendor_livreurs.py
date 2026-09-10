"""Move delivery ops to a per-vendor model.

- Driver now belongs to a vendor (+ full_name, vehicle_type).
- Delivery becomes one per (order, vendor) instead of one per order.
- New VendorQuartierDefault: default livreur per quartier, per vendor.

The handful of backfilled Delivery rows carry no real data (all UNASSIGNED,
no driver, no proof), so they're dropped and recreated per-vendor by
`manage.py backfill_deliveries` on deploy.
"""

from django.db import migrations, models
import django.db.models.deletion


def drop_deliveries(apps, schema_editor):
    apps.get_model("catalog", "Delivery").objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("vendors", "0012_vendor_last_reminded_at"),
        ("catalog", "0015_driver_order_cancel_reason_order_cancelled_at_and_more"),
    ]

    operations = [
        # 1. Clear the (empty) backfill rows so non-null FKs can be added.
        migrations.RunPython(drop_deliveries, migrations.RunPython.noop),

        # 2. Driver -> owned by a vendor, with vehicle info.
        migrations.AddField(
            model_name="driver",
            name="vendor",
            field=models.ForeignKey(
                default=None, null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="drivers", to="vendors.vendor",
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="driver",
            name="full_name",
            field=models.CharField(blank=True, help_text="Nom complet", max_length=200),
        ),
        migrations.AddField(
            model_name="driver",
            name="vehicle_type",
            field=models.CharField(
                choices=[
                    ("MOTO", "Moto (2 roues)"), ("TRICYCLE", "Tricycle (3 roues)"),
                    ("CAR", "Voiture"), ("VAN", "Camionnette"),
                    ("BICYCLE", "Vélo"), ("ON_FOOT", "À pied"),
                ],
                default="MOTO", max_length=12,
            ),
        ),
        migrations.AlterField(
            model_name="driver",
            name="name",
            field=models.CharField(help_text="Nom d'affichage", max_length=150),
        ),

        # 3. Delivery: one per (order, vendor).
        migrations.AlterUniqueTogether(name="delivery", unique_together=set()),
        migrations.AlterField(
            model_name="delivery",
            name="order",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="deliveries", to="catalog.order",
            ),
        ),
        migrations.AddField(
            model_name="delivery",
            name="vendor",
            field=models.ForeignKey(
                default=None, null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="deliveries", to="vendors.vendor",
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="delivery",
            name="quartier",
            field=models.CharField(blank=True, max_length=100),
        ),
        # Now backfilled empty — enforce NOT NULL on the new FKs.
        migrations.AlterField(
            model_name="driver",
            name="vendor",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="drivers", to="vendors.vendor",
            ),
        ),
        migrations.AlterField(
            model_name="delivery",
            name="vendor",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="deliveries", to="vendors.vendor",
            ),
        ),
        migrations.AlterUniqueTogether(
            name="delivery", unique_together={("order", "vendor")},
        ),

        # 4. Quartier default livreur.
        migrations.CreateModel(
            name="VendorQuartierDefault",
            fields=[
                ("id", models.UUIDField(default=__import__("uuid").uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("quartier", models.CharField(max_length=100)),
                ("driver", models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name="quartier_defaults", to="catalog.driver",
                )),
                ("vendor", models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name="quartier_defaults", to="vendors.vendor",
                )),
            ],
            options={
                "verbose_name": "Livreur par défaut (quartier)",
                "verbose_name_plural": "Livreurs par défaut (quartier)",
                "ordering": ["quartier"],
                "unique_together": {("vendor", "quartier")},
            },
        ),
    ]
