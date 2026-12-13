from django.contrib import admin
from .models import Issue, IssueUpdate, Upvote


@admin.register(Issue)
class IssueAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'category', 'status', 'priority', 'department', 'created_by', 'created_at')
    list_filter = ('status', 'category', 'priority', 'is_sensitive')
    search_fields = ('title', 'description', 'location')


@admin.register(IssueUpdate)
class IssueUpdateAdmin(admin.ModelAdmin):
    list_display = ('id', 'issue', 'updated_by', 'old_status', 'new_status', 'created_at')


@admin.register(Upvote)
class UpvoteAdmin(admin.ModelAdmin):
    list_display = ('id', 'issue', 'user', 'created_at')
