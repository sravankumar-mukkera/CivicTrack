from datetime import timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import NotAuthenticated, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Issue, IssueUpdate, Upvote
from .pagination import IssuePagination
from .permissions import IsOfficer
from .serializers import (
    IssueSerializer,
    IssueUpdateSerializer,
    OfficerIssueSerializer,
    UpvoteSerializer,
)

User = get_user_model()

DEFAULT_COUNTRIES = ['India', 'United States', 'United Kingdom', 'Canada', 'Australia']
DEFAULT_STATES = ['Telangana', 'Karnataka', 'Maharashtra', 'Tamil Nadu', 'Delhi']
DEFAULT_CITIES = ['Hyderabad', 'Bengaluru', 'Mumbai', 'Chennai', 'New Delhi']

DEFAULT_WARDS = [
    'Begumpet',
    'Gachibowli',
    'Kondapur',
    'Kukatpally',
    'Madhapur',
    'Miyapur',
]

CATEGORY_DEPARTMENT_HINTS = {
    'roads': ('roads', 'public works', 'highways'),
    'sanitation': ('sanitation', 'waste', 'solid waste', 'public works'),
    'street lighting': ('street lighting', 'electrical', 'lighting', 'public works'),
    'drainage': ('drainage', 'stormwater', 'water', 'public works'),
    'water supply': ('water supply', 'water', 'public works'),
    'other': ('public works', 'general', 'administration'),
}

ALLOWED_ORDERING_MAP = {
    'upvotes': 'upvotes_total',
    '-upvotes': '-upvotes_total',
    'reported_at': 'created_at',
    '-reported_at': '-created_at',
    'created_at': 'created_at',
    '-created_at': '-created_at',
    'severity': 'severity',
    '-severity': '-severity',
    'distance_km': 'distance_km',
    '-distance_km': '-distance_km',
}


def _get_accessible_issue(user, pk):
    """Return an issue visible to the given user, returning 404 for hidden sensitive ones."""
    queryset = Issue.objects.all()
    if not user or not user.is_authenticated:
        queryset = queryset.filter(is_sensitive=False)
    return get_object_or_404(queryset, pk=pk)


def _filter_by_officer_department(queryset, user):
    """Scope queryset to the officer's assigned area and department."""
    department = (user.department or '').strip()
    if department:
        queryset = queryset.filter(
            Q(department__isnull=True)
            | Q(department='')
            | Q(department__iexact=department)
        )

    for field in ('country', 'state', 'city', 'ward'):
        user_val = (getattr(user, field, None) or '').strip()
        if user_val:
            queryset = queryset.filter(**{f'{field}__iexact': user_val})

    return queryset


def _assert_officer_department_access(user, issue):
    """Prevent an officer from mutating an issue outside their department or area."""
    officer_dept = (user.department or '').strip()
    issue_dept = (issue.department or '').strip()
    if officer_dept and issue_dept and officer_dept.lower() != issue_dept.lower():
        raise PermissionDenied('This issue is assigned to another department.')

    for field in ('country', 'state', 'city', 'ward'):
        officer_val = (getattr(user, field, None) or '').strip()
        issue_val = (getattr(issue, field, None) or '').strip()
        if officer_val and officer_val.lower() != issue_val.lower():
            raise PermissionDenied(
                'This issue belongs to a different geographic jurisdiction.'
            )


def _find_local_officer(issue):
    """Find the most specific active officer covering the issue's area and category."""
    officers = User.objects.filter(role=User.Role.OFFICER, is_active=True)
    hints = CATEGORY_DEPARTMENT_HINTS.get((issue.category or '').strip().lower(), ())

    best_officer = None
    best_score = (-1, -1, -1, -1, -1)

    for officer in officers:
        matches = True
        area_specificity = []
        for field in ('ward', 'city', 'state', 'country'):
            off_val = (getattr(officer, field, None) or '').strip()
            iss_val = (getattr(issue, field, None) or '').strip()
            if off_val:
                if off_val.lower() != iss_val.lower():
                    matches = False
                    break
                area_specificity.append(1)
            else:
                area_specificity.append(0)

        if not matches or not any(area_specificity):
            continue

        off_dept = (officer.department or '').strip().lower()
        dept_score = 1 if (off_dept and off_dept in hints) else 0
        # Score prioritizes department match, then ward > city > state > country specificity
        score = (dept_score, *area_specificity)
        if score > best_score:
            best_score = score
            best_officer = officer

    return best_officer


class WardListView(APIView):
    """Return a plain JSON list of city wards."""

    permission_classes = [AllowAny]

    def get(self, request):
        db_wards = list(
            Issue.objects.exclude(ward__isnull=True)
            .exclude(ward='')
            .values_list('ward', flat=True)
            .distinct()
        )
        combined = sorted({*DEFAULT_WARDS, *db_wards})
        return Response(combined, status=status.HTTP_200_OK)


class LocationOptionsView(APIView):
    """Return distinct countries, states, cities, and wards for area selectors."""

    permission_classes = [AllowAny]

    def get(self, request):
        def collect(field, defaults):
            issue_vals = list(
                Issue.objects.exclude(**{f'{field}__isnull': True})
                .exclude(**{field: ''})
                .values_list(field, flat=True)
                .distinct()
            )
            user_vals = list(
                User.objects.exclude(**{f'{field}__isnull': True})
                .exclude(**{field: ''})
                .values_list(field, flat=True)
                .distinct()
            )
            return sorted({*defaults, *issue_vals, *user_vals})

        return Response(
            {
                'countries': collect('country', DEFAULT_COUNTRIES),
                'states': collect('state', DEFAULT_STATES),
                'cities': collect('city', DEFAULT_CITIES),
                'wards': collect('ward', DEFAULT_WARDS),
            },
            status=status.HTTP_200_OK,
        )


# 1. List all issues (paginated) and create a new issue
class IssueListCreateView(generics.ListCreateAPIView):
    serializer_class = IssueSerializer
    pagination_class = IssuePagination
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        queryset = (
            Issue.objects.select_related('created_by', 'assigned_to')
            .prefetch_related('upvotes')
            .annotate(upvotes_total=Count('upvotes', distinct=True))
        )

        raw_sensitive = (
            self.request.query_params.get('is_sensitive')
            or self.request.query_params.get('issensitive')
            or ''
        ).strip().lower()

        if raw_sensitive in ('true', '1', 'yes'):
            if not self.request.user.is_authenticated:
                raise NotAuthenticated('Authentication required to view flagged issues.')
            queryset = queryset.filter(is_sensitive=True)
        elif not self.request.user.is_authenticated:
            queryset = queryset.filter(is_sensitive=False)

        category_param = (self.request.query_params.get('category') or '').strip()
        if category_param:
            queryset = queryset.filter(category__iexact=category_param)

        ward_param = (self.request.query_params.get('ward') or '').strip()
        if ward_param:
            queryset = queryset.filter(ward__iexact=ward_param)

        city_param = (self.request.query_params.get('city') or '').strip()
        if city_param:
            queryset = queryset.filter(city__iexact=city_param)

        state_param = (self.request.query_params.get('state') or '').strip()
        if state_param:
            queryset = queryset.filter(state__iexact=state_param)

        country_param = (self.request.query_params.get('country') or '').strip()
        if country_param:
            queryset = queryset.filter(country__iexact=country_param)

        status_param = (self.request.query_params.get('status') or '').strip()
        if status_param:
            queryset = queryset.filter(status=status_param)

        priority_param = (self.request.query_params.get('priority') or '').strip()
        if priority_param:
            queryset = queryset.filter(priority=priority_param)

        severity_param = (self.request.query_params.get('severity') or '').strip()
        if severity_param:
            try:
                min_severity = float(severity_param)
                queryset = queryset.filter(severity__gte=min_severity)
            except ValueError:
                pass

        search_param = (self.request.query_params.get('search') or '').strip()
        if search_param:
            queryset = queryset.filter(
                Q(title__icontains=search_param)
                | Q(ward__icontains=search_param)
                | Q(city__icontains=search_param)
                | Q(state__icontains=search_param)
                | Q(country__icontains=search_param)
                | Q(location__icontains=search_param)
            )

        ordering_param = (self.request.query_params.get('ordering') or '').strip()
        order_field = ALLOWED_ORDERING_MAP.get(ordering_param, '-created_at')
        return queryset.order_by(order_field, '-id')

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        extra = {'created_by': self.request.user}
        for field in ('country', 'state', 'city', 'ward'):
            submitted = (serializer.validated_data.get(field) or '').strip()
            if not submitted:
                user_val = (getattr(self.request.user, field, None) or '').strip()
                if user_val:
                    extra[field] = user_val

        issue = serializer.save(**extra)
        local_officer = _find_local_officer(issue)
        if local_officer:
            issue.assigned_to = local_officer
            issue.save(update_fields=['assigned_to', 'updated_at'])
            area_parts = [p for p in (issue.ward, issue.city, issue.state, issue.country) if p]
            area_label = ', '.join(area_parts) or 'local area'
            timeline_msg = (
                f'Issue reported and routed to local officer '
                f'{local_officer.username} ({area_label}).'
            )
        else:
            timeline_msg = 'Issue reported.'

        IssueUpdate.objects.create(
            issue=issue,
            updated_by=self.request.user,
            author_name=self.request.user.username,
            author_role=self.request.user.role,
            message=timeline_msg,
            old_status=None,
            new_status=issue.status,
            status_after=issue.status,
        )


# 2. View single issue (returns 404 for anonymous access to flagged issues)
class IssueDetailView(generics.RetrieveAPIView):
    serializer_class = IssueSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        queryset = (
            Issue.objects.select_related('created_by', 'assigned_to')
            .prefetch_related('upvotes')
            .annotate(upvotes_total=Count('upvotes', distinct=True))
        )
        if self.request.user.is_authenticated:
            return queryset
        return queryset.filter(is_sensitive=False)


# 3. View my reports
class MyReportsView(generics.ListAPIView):
    serializer_class = IssueSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Issue.objects.filter(created_by=self.request.user)
            .select_related('created_by', 'assigned_to')
            .prefetch_related('upvotes')
            .annotate(upvotes_total=Count('upvotes', distinct=True))
            .order_by('-created_at', '-id')
        )


# 4. Edit my report
class EditMyReportView(generics.UpdateAPIView):
    serializer_class = IssueSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        return Issue.objects.filter(created_by=self.request.user)

    def perform_update(self, serializer):
        if serializer.instance.status != Issue.Status.REPORTED:
            raise ValidationError(
                'You can only edit reports with reported status.'
            )
        serializer.save()


# 5. Withdraw my report
class WithdrawMyReportView(generics.DestroyAPIView):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Issue.objects.filter(created_by=self.request.user)

    def perform_destroy(self, instance):
        if instance.status != Issue.Status.REPORTED:
            raise ValidationError(
                'You can only withdraw reports with reported status.'
            )

        old_status = instance.status
        instance.status = Issue.Status.WITHDRAWN
        instance.save(update_fields=['status', 'updated_at'])

        IssueUpdate.objects.create(
            issue=instance,
            updated_by=self.request.user,
            author_name=self.request.user.username,
            author_role=self.request.user.role,
            message='Issue withdrawn by reporter.',
            old_status=old_status,
            new_status=instance.status,
            status_after=instance.status,
        )


# 6. Issue timeline and comments (plain JSON array, oldest first)
class IssueTimelineView(generics.ListCreateAPIView):
    serializer_class = IssueUpdateSerializer

    def get_queryset(self):
        issue = _get_accessible_issue(self.request.user, self.kwargs['pk'])
        return IssueUpdate.objects.filter(issue=issue).select_related('updated_by')

    def get_permissions(self):
        if self.request.method == 'GET':
            return [AllowAny()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        issue = _get_accessible_issue(self.request.user, self.kwargs['pk'])
        serializer.save(
            issue=issue,
            updated_by=self.request.user,
            author_name=self.request.user.username,
            author_role=self.request.user.role,
            status_after=issue.status,
        )


# 7. Upvote an issue
class IssueUpvoteView(generics.CreateAPIView):
    serializer_class = UpvoteSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        issue = get_object_or_404(Issue, pk=self.kwargs['pk'])

        if issue.status in (Issue.Status.WITHDRAWN, Issue.Status.REJECTED):
            raise ValidationError(
                'You cannot upvote a withdrawn or rejected issue.'
            )

        already_voted = Upvote.objects.filter(
            issue=issue,
            user=self.request.user,
        ).exists()

        if already_voted:
            raise ValidationError('You have already upvoted this issue.')

        serializer.save(
            issue=issue,
            user=self.request.user,
        )


# 8. Remove my upvote
class RemoveIssueUpvoteView(generics.DestroyAPIView):
    permission_classes = [IsAuthenticated]

    def get_object(self):
        issue = get_object_or_404(Issue, pk=self.kwargs['pk'])
        return get_object_or_404(
            Upvote,
            issue=issue,
            user=self.request.user,
        )


class OfficerVerifyIssueView(APIView):
    permission_classes = [IsAuthenticated, IsOfficer]

    def post(self, request, pk):
        issue = get_object_or_404(Issue, pk=pk)
        _assert_officer_department_access(request.user, issue)

        if issue.status != Issue.Status.REPORTED:
            raise ValidationError('Only reported issues can be verified.')

        priority = request.data.get('priority')
        department = request.data.get('department')

        if priority not in Issue.Priority.values:
            raise ValidationError({'priority': 'Select a valid priority.'})

        if not department or not str(department).strip():
            raise ValidationError({'department': 'Department is required.'})

        old_status = issue.status
        issue.status = Issue.NEXT_STATUS[old_status]
        issue.priority = priority
        issue.department = str(department).strip()
        issue.assigned_to = request.user
        issue.save()

        note = str(request.data.get('message', '')).strip()
        IssueUpdate.objects.create(
            issue=issue,
            updated_by=request.user,
            author_name=request.user.username,
            author_role=request.user.role,
            message=note or 'Verified.',
            old_status=old_status,
            new_status=issue.status,
            status_after=issue.status,
        )

        return Response(
            {
                'message': 'Issue verified successfully.',
                'issue_id': issue.id,
                'status': issue.status,
                'next_status': Issue.NEXT_STATUS.get(issue.status),
                'priority': issue.priority,
                'department': issue.department,
            },
            status=status.HTTP_200_OK,
        )


class OfficerIssueQueueView(generics.ListAPIView):
    serializer_class = OfficerIssueSerializer
    permission_classes = [IsAuthenticated, IsOfficer]

    def get_queryset(self):
        queryset = _filter_by_officer_department(
            Issue.objects.select_related('created_by', 'assigned_to')
            .prefetch_related('upvotes')
            .annotate(upvotes_total=Count('upvotes', distinct=True)),
            self.request.user,
        )

        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'all':
            queryset = queryset.filter(status=status_param)
        elif not status_param:
            queryset = queryset.exclude(
                status__in=[Issue.Status.WITHDRAWN, Issue.Status.REJECTED]
            )

        return queryset.order_by('-created_at', '-id')


class OfficerForwardIssueView(APIView):
    permission_classes = [IsAuthenticated, IsOfficer]

    def post(self, request, pk):
        issue = get_object_or_404(Issue, pk=pk)
        _assert_officer_department_access(request.user, issue)

        if issue.status not in (Issue.Status.VERIFIED, Issue.Status.IN_PROGRESS):
            raise ValidationError(
                'Only verified or in-progress issues can be forwarded.'
            )

        old_status = issue.status
        next_status = Issue.NEXT_STATUS.get(old_status)
        if not next_status:
            raise ValidationError('This issue cannot move forward further.')

        issue.status = next_status
        if next_status == Issue.Status.RESOLVED:
            issue.resolved_at = timezone.now()
        if not issue.assigned_to:
            issue.assigned_to = request.user
        issue.save()

        default_msg = (
            'Issue marked as resolved.'
            if next_status == Issue.Status.RESOLVED
            else 'Issue forwarded for work.'
        )
        note = str(request.data.get('message', '')).strip()
        IssueUpdate.objects.create(
            issue=issue,
            updated_by=request.user,
            author_name=request.user.username,
            author_role=request.user.role,
            message=note or default_msg,
            old_status=old_status,
            new_status=issue.status,
            status_after=issue.status,
        )

        return Response(
            {
                'message': 'Issue updated successfully.',
                'issue_id': issue.id,
                'status': issue.status,
                'next_status': Issue.NEXT_STATUS.get(issue.status),
                'resolved_at': issue.resolved_at,
            },
            status=status.HTTP_200_OK,
        )


class OfficerResolveIssueView(APIView):
    permission_classes = [IsAuthenticated, IsOfficer]

    def post(self, request, pk):
        issue = get_object_or_404(Issue, pk=pk)
        _assert_officer_department_access(request.user, issue)

        if issue.status != Issue.Status.IN_PROGRESS:
            raise ValidationError(
                'Only in-progress issues can be marked resolved. Forward verified issues first.'
            )

        old_status = issue.status
        issue.status = Issue.NEXT_STATUS[old_status]
        issue.resolved_at = timezone.now()
        if not issue.assigned_to:
            issue.assigned_to = request.user
        issue.save()

        note = str(request.data.get('message', '')).strip()
        IssueUpdate.objects.create(
            issue=issue,
            updated_by=request.user,
            author_name=request.user.username,
            author_role=request.user.role,
            message=note or 'Issue marked as resolved by officer.',
            old_status=old_status,
            new_status=issue.status,
            status_after=issue.status,
        )

        return Response(
            {
                'message': 'Issue resolved successfully.',
                'issue_id': issue.id,
                'status': issue.status,
                'next_status': None,
                'resolved_at': issue.resolved_at,
            },
            status=status.HTTP_200_OK,
        )


class OfficerRejectIssueView(APIView):
    permission_classes = [IsAuthenticated, IsOfficer]

    def post(self, request, pk):
        issue = get_object_or_404(Issue, pk=pk)
        _assert_officer_department_access(request.user, issue)

        if issue.status not in [Issue.Status.REPORTED, Issue.Status.VERIFIED]:
            raise ValidationError(
                'Only reported or verified issues can be rejected.'
            )

        message = str(request.data.get('message', '')).strip()
        if not message:
            raise ValidationError({'message': 'Rejection reason is required.'})

        old_status = issue.status
        issue.status = Issue.Status.REJECTED
        issue.save()

        IssueUpdate.objects.create(
            issue=issue,
            updated_by=request.user,
            author_name=request.user.username,
            author_role=request.user.role,
            message=message,
            old_status=old_status,
            new_status=issue.status,
            status_after=issue.status,
        )

        return Response(
            {
                'message': 'Issue rejected successfully.',
                'issue_id': issue.id,
                'status': issue.status,
                'next_status': None,
            },
            status=status.HTTP_200_OK,
        )


class OfficerDashboardStatsView(APIView):
    permission_classes = [IsAuthenticated, IsOfficer]

    def get(self, request):
        issues = _filter_by_officer_department(Issue.objects.all(), request.user)

        stats = issues.aggregate(
            total=Count('id'),
            reported=Count('id', filter=Q(status=Issue.Status.REPORTED)),
            verified=Count('id', filter=Q(status=Issue.Status.VERIFIED)),
            in_progress=Count('id', filter=Q(status=Issue.Status.IN_PROGRESS)),
            resolved=Count('id', filter=Q(status=Issue.Status.RESOLVED)),
            rejected=Count('id', filter=Q(status=Issue.Status.REJECTED)),
            withdrawn=Count('id', filter=Q(status=Issue.Status.WITHDRAWN)),
        )

        resolved_qs = issues.filter(
            status=Issue.Status.RESOLVED,
            resolved_at__isnull=False,
        ).annotate(
            resolve_duration=ExpressionWrapper(
                F('resolved_at') - F('created_at'),
                output_field=DurationField(),
            )
        )
        avg_duration = resolved_qs.aggregate(avg=Avg('resolve_duration'))['avg']
        if avg_duration is not None:
            avg_days = Decimal(str(round(avg_duration.total_seconds() / 86400, 2)))
            avg_days_str = f'{avg_days:.2f}'
        else:
            avg_days_str = '0.00'

        top_wards = list(
            issues.exclude(ward__isnull=True)
            .exclude(ward='')
            .values('ward')
            .annotate(count=Count('id'))
            .order_by('-count', 'ward')[:6]
        )

        # Always emit 7 days for the daily bar chart (even when counts are zero)
        today = timezone.localdate()
        start_date = today - timedelta(days=6)
        daily_counts = dict(
            issues.filter(created_at__date__gte=start_date)
            .annotate(day=TruncDate('created_at'))
            .values('day')
            .annotate(count=Count('id'))
            .values_list('day', 'count')
        )
        daily_trend = []
        for offset in range(7):
            day = start_date + timedelta(days=offset)
            daily_trend.append({
                'date': day.isoformat(),
                'label': day.strftime('%a'),
                'count': daily_counts.get(day, 0),
            })

        status_breakdown = [
            {'status': s_val, 'label': s_label, 'count': stats.get(s_val, 0)}
            for s_val, s_label in Issue.Status.choices
        ]

        return Response(
            {
                **stats,
                'avg_days_to_resolve': avg_days_str,
                'status_breakdown': status_breakdown,
                'top_wards': top_wards,
                'daily_trend': daily_trend,
            },
            status=status.HTTP_200_OK,
        )
