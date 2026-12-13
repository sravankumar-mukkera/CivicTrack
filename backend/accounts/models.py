from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):

    class Role(models.TextChoices):
        RESIDENT = 'resident', 'Resident'
        OFFICER = 'officer', 'Officer'

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.RESIDENT,
    )

    country = models.CharField(
        max_length=100,
        blank=True,
        null=True,
    )

    state = models.CharField(
        max_length=100,
        blank=True,
        null=True,
    )

    city = models.CharField(
        max_length=100,
        blank=True,
        null=True,
    )

    ward = models.CharField(
        max_length=100,
        blank=True,
        null=True,
    )

    department = models.CharField(
        max_length=100,
        blank=True,
        null=True,
    )

    @property
    def user_type(self):
        return self.role

    @property
    def is_officer(self):
        return self.role == self.Role.OFFICER

    def __str__(self):
        return self.username
