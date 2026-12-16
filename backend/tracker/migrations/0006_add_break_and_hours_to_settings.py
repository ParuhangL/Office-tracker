from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tracker', '0005_timelog_backdated_note_timelog_is_backdated'),
    ]

    operations = [
        migrations.AddField(
            model_name='settings',
            name='break_duration_minutes',
            field=models.IntegerField(
                default=60,
                help_text='Scheduled break length in minutes (60 = regular, 45 = winter).',
            ),
        ),
        migrations.AddField(
            model_name='settings',
            name='default_required_hours',
            field=models.DecimalField(
                default=8.00,
                decimal_places=2,
                max_digits=4,
                help_text=(
                    'Default working hours per day, excluding the break. '
                    'Regular schedule (9–6, 1 h break) = 8.0 h. '
                    'Winter schedule (9–5:30, 45 min break) = 8.0 h net (8.5 h span minus 0.5 h break). '
                    'Adjust to match your policy.'
                ),
            ),
        ),
    ]
