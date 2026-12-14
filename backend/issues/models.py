from django.conf import settings
from django.db import models


class Issue(models.Model):

    class Category(models.TextChoices):
        ROADS = 'Roads', 'Roads'
        SANITATION = 'Sanitation', 'Sanitation'
        STREET_LIGHTING = 'Street Lighting', 'Street Lighting'
        DRAINAGE = 'Drainage', 'Drainage'
        WATER_SUPPLY = 'Water Supply', 'Water Supply'
        OTHER = 'Other', 'Other'

    class Status(models.TextChoices):
        REPORTED = 'reported', 'Reported'
        VERIFIED = 'verified', 'Verified'
        IN_PROGRESS = 'in_progress', 'In Progress'
        RESOLVED = 'resolved', 'Resolved'
        REJECTED = 'rejected', 'Rejected'
        WITHDRAWN = 'withdrawn', 'Withdrawn'

    class Priority(models.TextChoices):
        LOW = 'low', 'Low'
        MEDIUM = 'medium', 'Medium'
        HIGH = 'high', 'High'
        CRITICAL = 'critical', 'Critical'

    NEXT_STATUS = {
        Status.REPORTED: Status.VERIFIED,
        Status.VERIFIED: Status.IN_PROGRESS,
        Status.IN_PROGRESS: Status.RESOLVED,
    }

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')

    category = models.CharField(
        max_length=50,
        choices=Category.choices,
        default=Category.OTHER,
    )

    country = models.CharField(max_length=100, blank=True, default='')
    state = models.CharField(max_length=100, blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='')
    ward = models.CharField(max_length=100, blank=True, default='')
    location = models.CharField(max_length=255, blank=True, default='')
    image_url = models.TextField(blank=True, null=True)
    severity = models.FloatField(default=3.0)
    distance_km = models.DecimalField(max_digits=6, decimal_places=2, default=0)

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.REPORTED,
    )

    priority = models.CharField(
        max_length=10,
        choices=Priority.choices,
        default=Priority.MEDIUM,
    )
    department = models.CharField(
        max_length=100,
        blank=True,
        null=True,
    )
    is_sensitive = models.BooleanField(default=False)
    is_seeded = models.BooleanField(default=False)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reported_issues',
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='assigned_issues',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.title


class IssueUpdate(models.Model):

    issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='updates',
    )

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )

    author_name = models.CharField(max_length=150, blank=True, default='')
    author_role = models.CharField(max_length=20, blank=True, default='')

    message = models.TextField()

    old_status = models.CharField(
        max_length=20,
        blank=True,
        null=True,
    )

    new_status = models.CharField(
        max_length=20,
        blank=True,
        null=True,
    )

    status_after = models.CharField(
        max_length=20,
        blank=True,
        null=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']

    def save(self, *args, **kwargs):
        if self.updated_by:
            if not self.author_name:
                self.author_name = self.updated_by.username
            if not self.author_role:
                self.author_role = self.updated_by.role
        if not self.status_after and self.new_status:
            self.status_after = self.new_status
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Update for {self.issue.title}"


class Upvote(models.Model):

    issue = models.ForeignKey(
        Issue,
        on_delete=models.CASCADE,
        related_name='upvotes',
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='issue_upvotes',
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['issue', 'user'],
                name='unique_issue_upvote',
            )
        ]

    def __str__(self):
        return f"{self.user.username} upvoted {self.issue.title}"
