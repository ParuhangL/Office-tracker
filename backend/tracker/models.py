from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver

# Module-level cache for Settings values accessed on every TimeLog property call.
# Cleared whenever Settings is saved.
_cached_break_minutes = None
_cached_office_start  = None
_cached_office_end    = None

WEEKDAY_CHOICES = [
    (0, "Monday"),
    (1, "Tuesday"),
    (2, "Wednesday"),
    (3, "Thursday"),
    (4, "Friday"),
    (5, "Saturday"),
    (6, "Sunday"),
]


class Settings(models.Model):
    """Singleton model for org-wide settings."""

    weekend_day_1 = models.IntegerField(choices=WEEKDAY_CHOICES, default=5)  # Saturday
    weekend_day_2 = models.IntegerField(choices=WEEKDAY_CHOICES, default=6)  # Sunday

    # Work-hour settings — change these when switching between regular and winter schedule.
    # Regular:  office_start=09:00, office_end=18:00, break=60 min, required_hours=8.0
    # Winter:   office_start=09:00, office_end=17:30, break=45 min, required_hours=7.75
    # Note: required_hours here is the ORG DEFAULT; individual users can still
    # override via their UserProfile.required_hours.
    office_start = models.TimeField(
        default="09:00",
        help_text="Official office start time (e.g. 09:00). Sign-in is capped to 15 min before this.",
    )
    office_end = models.TimeField(
        default="18:00",
        help_text="Official office end time (e.g. 18:00 regular, 17:30 winter). Sign-out is capped to 15 min after this.",
    )
    break_duration_minutes = models.IntegerField(
        default=60,
        help_text="Scheduled break length in minutes (60 = regular, 45 = winter).",
    )
    default_required_hours = models.DecimalField(
        max_digits=4,
        decimal_places=2,
        default=8.00,
        help_text=(
            "Net working hours per day (excluding the break). "
            "Regular schedule: 9–6 with 1 h break = 8.0 h. "
            "Winter schedule: 9–5:30 with 45 min break = 7.75 h. "
            "Adjust if your policy counts hours differently."
        ),
    )

    class Meta:
        verbose_name = "Settings"
        verbose_name_plural = "Settings"

    def __str__(self):
        return "Org Settings"

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
        # Bust the module-level cache so new values are picked up immediately.
        global _cached_break_minutes, _cached_office_start, _cached_office_end
        _cached_break_minutes = None
        _cached_office_start = None
        _cached_office_end = None


class UserProfile(models.Model):
    GENDER_CHOICES = [("M", "Male"), ("F", "Female"), ("O", "Other")]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    required_hours = models.DecimalField(max_digits=4, decimal_places=2, default=8.0)
    is_active = models.BooleanField(default=True)
    gender = models.CharField(max_length=1, choices=GENDER_CHOICES, default="M")

    # Per-user weekend override — both null means "use global default"
    weekend_day_1 = models.IntegerField(choices=WEEKDAY_CHOICES, null=True, blank=True)
    weekend_day_2 = models.IntegerField(choices=WEEKDAY_CHOICES, null=True, blank=True)

    def get_weekend_days(self):
        """Return the effective weekend day set for this user."""
        if self.weekend_day_1 is not None and self.weekend_day_2 is not None:
            return {self.weekend_day_1, self.weekend_day_2}
        settings = Settings.get_solo()
        return {settings.weekend_day_1, settings.weekend_day_2}

    def __str__(self):
        return f"{self.user.username} — {self.required_hours}h"


@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        default_hours = Settings.get_solo().default_required_hours
        UserProfile.objects.create(user=instance, required_hours=default_hours)


@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    instance.profile.save()


class Holiday(models.Model):
    date = models.DateField()
    name = models.CharField(max_length=200)
    women_only = models.BooleanField(default=False)
    is_manual = models.BooleanField(
        default=False
    )  # admin-added, won't be overwritten by API
    source = models.CharField(max_length=50, default="api")  # 'api' or 'manual'

    class Meta:
        ordering = ["date"]
        unique_together = ("date", "name")

    def __str__(self):
        return f"{self.date} — {self.name}"


class Leave(models.Model):
    LEAVE_TYPES = [
        ("paid", "Paid Leave"),
        ("unpaid", "Unpaid Leave"),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="leaves")
    date = models.DateField()
    leave_type = models.CharField(max_length=10, choices=LEAVE_TYPES)
    hours = models.DecimalField(max_digits=4, decimal_places=1, default=8.0)
    note = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["-date"]
        unique_together = ("user", "date")

    def __str__(self):
        return f"{self.user.username} — {self.date} ({self.leave_type})"


class TimeLog(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="timelogs")
    date = models.DateField()
    sign_in = models.TimeField(null=True, blank=True)
    lunch_start = models.TimeField(null=True, blank=True)
    lunch_end = models.TimeField(null=True, blank=True)
    sign_out = models.TimeField(null=True, blank=True)
    extra_break_minutes = models.IntegerField(default=0)
    is_backdated = models.BooleanField(default=False)
    backdated_note = models.CharField(max_length=200, blank=True)

    class Meta:
        unique_together = ("user", "date")
        ordering = ["-date"]

    def __str__(self):
        return f"{self.user.username} — {self.date}"

    @property
    def required_hours(self):
        return float(self.user.profile.required_hours)

    @property
    def required_minutes(self):
        return self.required_hours * 60

    @property
    def lunch_duration_minutes(self):
        # Use a module-level cache so we only hit the DB once per process lifetime.
        # Settings rarely change; the server is restarted when they do.
        global _cached_break_minutes
        if _cached_break_minutes is None:
            _cached_break_minutes = Settings.get_solo().break_duration_minutes
        return _cached_break_minutes

    @property
    def actual_lunch_minutes(self):
        if self.lunch_start and self.lunch_end:
            from datetime import datetime, date

            ls = datetime.combine(date.today(), self.lunch_start)
            le = datetime.combine(date.today(), self.lunch_end)
            return max((le - ls).total_seconds() / 60, 0)
        return None

    @property
    def lunch_difference_minutes(self):
        if self.actual_lunch_minutes is None:
            return None
        return self.lunch_duration_minutes - self.actual_lunch_minutes

    @property
    def lunch_difference_formatted(self):
        mins = self.lunch_difference_minutes
        if mins is None:
            return None
        sign = "+" if mins >= 0 else "-"
        h = int(abs(mins) // 60)
        m = int(abs(mins) % 60)
        return f"{sign}{h}h {m:02d}m"

    @property
    def worked_minutes(self):
        if self.sign_in and self.sign_out:
            from datetime import datetime, date, timedelta

            global _cached_office_start, _cached_office_end
            if _cached_office_start is None or _cached_office_end is None:
                s = Settings.get_solo()
                _cached_office_start = s.office_start
                _cached_office_end   = s.office_end

            today = date.today()
            # Clamp sign-in: no earlier than office_start - 15 min
            earliest_start = (
                datetime.combine(today, _cached_office_start) - timedelta(minutes=15)
            ).time()
            # Clamp sign-out: no later than office_end + 15 min
            latest_end = (
                datetime.combine(today, _cached_office_end) + timedelta(minutes=15)
            ).time()

            effective_in  = max(self.sign_in,  earliest_start)
            effective_out = min(self.sign_out, latest_end)

            si = datetime.combine(today, effective_in)
            so = datetime.combine(today, effective_out)
            total = (so - si).total_seconds() / 60
            lunch = self.actual_lunch_minutes or self.lunch_duration_minutes
            return max(total - lunch - self.extra_break_minutes, 0)
        return None

    @property
    def difference_minutes(self):
        if self.worked_minutes is None:
            return None
        return self.worked_minutes - self.required_minutes

    @property
    def difference_formatted(self):
        mins = self.difference_minutes
        if mins is None:
            return None
        sign = "+" if mins >= 0 else "-"
        h = int(abs(mins) // 60)
        m = int(abs(mins) % 60)
        return f"{sign}{h}h {m:02d}m"

    @property
    def status(self):
        if not self.sign_in:
            return "not_started"
        if self.sign_out:
            return "complete"
        if self.lunch_start and not self.lunch_end:
            return "in_lunch"
        return "working"


class CorrectionRequest(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("resolved", "Resolved"),
        ("rejected", "Rejected"),
    ]

    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="correction_requests"
    )
    date = models.DateField()
    note = models.TextField()
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_corrections",
    )
    admin_note = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.username} — {self.date} ({self.status})"
