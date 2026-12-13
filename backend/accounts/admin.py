from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'role', 'department', 'city', 'state', 'country', 'ward', 'is_staff')
    list_filter = ('role', 'department', 'country', 'state', 'city', 'is_staff')
    fieldsets = UserAdmin.fieldsets + (
        ('CivicTrack Role & Area', {'fields': ('role', 'department', 'country', 'state', 'city', 'ward')}),
    )
