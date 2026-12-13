from django.utils import timezone
from rest_framework import serializers
from .models import Issue, IssueUpdate, Upvote

LEGACY_CATEGORY_MAP = {
    'pothole': Issue.Category.ROADS,
    'roads': Issue.Category.ROADS,
    'garbage': Issue.Category.SANITATION,
    'sanitation': Issue.Category.SANITATION,
    'streetlight': Issue.Category.STREET_LIGHTING,
    'street lighting': Issue.Category.STREET_LIGHTING,
    'drainage': Issue.Category.DRAINAGE,
    'water': Issue.Category.WATER_SUPPLY,
    'water supply': Issue.Category.WATER_SUPPLY,
    'other': Issue.Category.OTHER,
}


class BaseIssueSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(
        source='created_by.username',
        read_only=True,
    )
    reported_by = serializers.IntegerField(source='created_by_id', read_only=True)
    reported_by_username = serializers.CharField(
        source='created_by.username',
        read_only=True,
    )
    assigned_to_username = serializers.SerializerMethodField()
    upvotes = serializers.SerializerMethodField()
    upvote_count = serializers.SerializerMethodField()
    has_upvoted = serializers.SerializerMethodField()
    next_status = serializers.SerializerMethodField()
    reported_at = serializers.DateTimeField(source='created_at', read_only=True)
    age_days = serializers.SerializerMethodField()

    def to_internal_value(self, data):
        mutable = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'imageUrl' in mutable and 'image_url' not in mutable:
            mutable['image_url'] = mutable['imageUrl']
        if 'category' in mutable and isinstance(mutable['category'], str):
            mapped = LEGACY_CATEGORY_MAP.get(mutable['category'].strip().lower())
            if mapped:
                mutable['category'] = mapped
        if not mutable.get('ward') and mutable.get('location'):
            mutable['ward'] = mutable['location']
        if not mutable.get('location') and mutable.get('ward'):
            mutable['location'] = mutable['ward']
        return super().to_internal_value(mutable)

    def get_assigned_to_username(self, obj):
        return obj.assigned_to.username if obj.assigned_to else None

    def get_upvotes(self, obj):
        if hasattr(obj, 'upvotes_total'):
            return obj.upvotes_total
        return obj.upvotes.count()

    def get_upvote_count(self, obj):
        return self.get_upvotes(obj)

    def get_has_upvoted(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return False
        return obj.upvotes.filter(user=request.user).exists()

    def get_next_status(self, obj):
        return Issue.NEXT_STATUS.get(obj.status)

    def get_age_days(self, obj):
        if not obj.created_at:
            return 0
        delta = timezone.now() - obj.created_at
        return max(0, delta.days)


class IssueSerializer(BaseIssueSerializer):
    imageUrl = serializers.URLField(source='image_url', required=False, allow_null=True, allow_blank=True)

    class Meta:
        model = Issue
        fields = [
            'id',
            'title',
            'description',
            'category',
            'country',
            'state',
            'city',
            'ward',
            'location',
            'imageUrl',
            'severity',
            'distance_km',
            'status',
            'priority',
            'department',
            'is_sensitive',
            'created_by',
            'created_by_username',
            'reported_by',
            'reported_by_username',
            'assigned_to',
            'assigned_to_username',
            'upvotes',
            'upvote_count',
            'has_upvoted',
            'next_status',
            'age_days',
            'created_at',
            'reported_at',
            'updated_at',
            'resolved_at',
        ]
        read_only_fields = [
            'created_by',
            'status',
            'priority',
            'department',
            'assigned_to',
            'created_at',
            'updated_at',
            'resolved_at',
        ]


class OfficerIssueSerializer(BaseIssueSerializer):
    """Officer queue exposes snake_case image_url."""

    class Meta:
        model = Issue
        fields = [
            'id',
            'title',
            'description',
            'category',
            'country',
            'state',
            'city',
            'ward',
            'location',
            'image_url',
            'severity',
            'distance_km',
            'status',
            'priority',
            'department',
            'is_sensitive',
            'created_by',
            'created_by_username',
            'reported_by',
            'reported_by_username',
            'assigned_to',
            'assigned_to_username',
            'upvotes',
            'upvote_count',
            'has_upvoted',
            'next_status',
            'age_days',
            'created_at',
            'reported_at',
            'updated_at',
            'resolved_at',
        ]


class IssueUpdateSerializer(serializers.ModelSerializer):
    updated_by_username = serializers.SerializerMethodField()
    author = serializers.IntegerField(source='updated_by_id', read_only=True)

    class Meta:
        model = IssueUpdate
        fields = [
            'id',
            'issue',
            'updated_by',
            'author',
            'author_name',
            'author_role',
            'updated_by_username',
            'message',
            'old_status',
            'new_status',
            'status_after',
            'created_at',
        ]
        read_only_fields = [
            'issue',
            'updated_by',
            'author_name',
            'author_role',
            'old_status',
            'new_status',
            'status_after',
            'created_at',
        ]

    def get_updated_by_username(self, obj):
        if obj.author_name:
            return obj.author_name
        return obj.updated_by.username if obj.updated_by else 'System'


class UpvoteSerializer(serializers.ModelSerializer):

    class Meta:
        model = Upvote
        fields = '__all__'
        read_only_fields = ['issue', 'user', 'created_at']
