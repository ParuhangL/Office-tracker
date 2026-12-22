from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tracker', '0009_settings_office_start_office_end'),
    ]

    operations = [
        migrations.AddField(
            model_name='timelog',
            name='extra_break_minutes',
            field=models.IntegerField(default=0),
        ),
    ]
