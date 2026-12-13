from rest_framework.permissions import BasePermission


class IsOfficer(BasePermission):
    """Allow access only to authenticated users with the officer role."""

    message = 'Only officers can perform this action.'

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == 'officer'
        )
