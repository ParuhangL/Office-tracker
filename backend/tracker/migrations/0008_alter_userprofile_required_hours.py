from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tracker', '0007_alter_settings_default_required_hours'),
    ]

    operations = [
        migrations.AlterField(
            model_name='userprofile',
            name='required_hours',
            field=models.DecimalField(max_digits=4, decimal_places=2, default=8.0),
        ),
    ]
