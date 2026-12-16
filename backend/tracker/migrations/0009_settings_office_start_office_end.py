from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tracker', '0008_alter_userprofile_required_hours'),
    ]

    operations = [
        migrations.AddField(
            model_name='settings',
            name='office_start',
            field=models.TimeField(
                default='09:00',
                help_text='Official office start time. Sign-in is capped to 15 min before this.',
            ),
        ),
        migrations.AddField(
            model_name='settings',
            name='office_end',
            field=models.TimeField(
                default='18:00',
                help_text='Official office end time. Sign-out is capped to 15 min after this.',
            ),
        ),
    ]
