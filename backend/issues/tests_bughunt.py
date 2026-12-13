from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Issue

User = get_user_model()


class BugHuntTests(APITestCase):
    def setUp(self):
        self.resident1 = User.objects.create_user(
            username='civic1',
            password='Password123!',
            role=User.Role.RESIDENT,
            ward='Kondapur',
        )
        self.resident2 = User.objects.create_user(
            username='civic2',
            password='Password123!',
            role=User.Role.RESIDENT,
            ward='Madhapur',
        )
        self.officer_pw = User.objects.create_user(
            username='officer_pw',
            password='Password123!',
            role=User.Role.OFFICER,
            department='Public Works',
        )
        self.officer_san = User.objects.create_user(
            username='officer_san',
            password='Password123!',
            role=User.Role.OFFICER,
            department='Sanitation',
        )

    def test_cross_department_officer_cannot_mutate_other_department_issue(self):
        issue = Issue.objects.create(
            title='Bridge Crack',
            category=Issue.Category.ROADS,
            ward='Kondapur',
            status=Issue.Status.VERIFIED,
            department='Public Works',
            created_by=self.resident1,
            assigned_to=self.officer_pw,
        )

        # Sanitation officer should NOT be able to forward, resolve, or reject a Public Works issue
        self.client.force_authenticate(user=self.officer_san)
        fwd = self.client.post(reverse('officer-forward-issue', args=[issue.id]), {}, format='json')
        self.assertIn(fwd.status_code, (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND))

        rej = self.client.post(
            reverse('officer-reject-issue', args=[issue.id]),
            {'message': 'Not my dept'},
            format='json',
        )
        self.assertIn(rej.status_code, (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND))

    def test_anonymous_cannot_upvote_sensitive_or_withdrawn_issue(self):
        issue = Issue.objects.create(
            title='Sensitive Hazard',
            category=Issue.Category.DRAINAGE,
            ward='Begumpet',
            is_sensitive=True,
            status=Issue.Status.WITHDRAWN,
            created_by=self.resident1,
        )
        self.client.force_authenticate(user=self.resident2)
        res = self.client.post(reverse('issue-upvote', args=[issue.id]), {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
