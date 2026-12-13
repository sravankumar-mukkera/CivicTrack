from django.urls import path
from .views import (
    IssueListCreateView,
    IssueDetailView,
    MyReportsView,
    EditMyReportView,
    WithdrawMyReportView,
    IssueTimelineView,
    IssueUpvoteView,
    RemoveIssueUpvoteView,
    OfficerVerifyIssueView,
    OfficerIssueQueueView,
    OfficerForwardIssueView,
    OfficerResolveIssueView,
    OfficerRejectIssueView,
    OfficerDashboardStatsView
)

urlpatterns = [
    path('', IssueListCreateView.as_view(), name='issue-list-create'),
    path('mine/', MyReportsView.as_view(), name='my-reports'),
    path('<int:pk>/', IssueDetailView.as_view(), name='issue-detail'),
    path('<int:pk>/edit/', EditMyReportView.as_view(), name='edit-my-report'),
    path('<int:pk>/withdraw/', WithdrawMyReportView.as_view(), name='withdraw-my-report'),
    path('<int:pk>/updates/', IssueTimelineView.as_view(), name='issue-timeline'),
    path('<int:pk>/upvote/', IssueUpvoteView.as_view(), name='issue-upvote'),
    path('<int:pk>/upvote/remove/', RemoveIssueUpvoteView.as_view(), name='remove-issue-upvote'),
    path('<int:pk>/verify/', OfficerVerifyIssueView.as_view(), name='officer-verify-issue'),
    path('officer/queue/', OfficerIssueQueueView.as_view(), name='officer-queue'),
    path('<int:pk>/forward/', OfficerForwardIssueView.as_view(), name='officer-forward-issue'),
    path('<int:pk>/resolve/', OfficerResolveIssueView.as_view(), name='officer-resolve-issue'),
    path('<int:pk>/reject/', OfficerRejectIssueView.as_view(), name='officer-reject-issue'),
    path('officer/dashboard/', OfficerDashboardStatsView.as_view(), name='officer-dashboard'),
    path('officer/dashboard/stats/', OfficerDashboardStatsView.as_view(), name='officer-dashboard-stats'),
]
