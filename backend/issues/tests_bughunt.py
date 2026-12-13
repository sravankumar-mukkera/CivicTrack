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
            country='India',
            state='Telangana',
            city='Hyderabad',
            ward='Kondapur',
        )
        self.resident2 = User.objects.create_user(
            username='civic2',
            password='Password123!',
            role=User.Role.RESIDENT,
            country='India',
            state='Karnataka',
            city='Bengaluru',
            ward='Indiranagar',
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
        self.officer_hyd_kondapur = User.objects.create_user(
            username='officer_kondapur',
            password='Password123!',
            role=User.Role.OFFICER,
            country='India',
            state='Telangana',
            city='Hyderabad',
            ward='Kondapur',
            department='Roads',
        )
        self.officer_blr = User.objects.create_user(
            username='officer_blr',
            password='Password123!',
            role=User.Role.OFFICER,
            country='India',
            state='Karnataka',
            city='Bengaluru',
            department='Roads',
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

    def test_local_officer_routing_and_cross_state_isolation(self):
        # Resident in Kondapur (Hyderabad, Telangana) files a Roads report (area defaults from profile)
        self.client.force_authenticate(user=self.resident1)
        hyd_res = self.client.post(
            reverse('issue-list-create'),
            {
                'title': 'Kondapur Main Road Pothole',
                'category': 'Roads',
            },
            format='json',
        )
        self.assertEqual(hyd_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(hyd_res.data['country'], 'India')
        self.assertEqual(hyd_res.data['state'], 'Telangana')
        self.assertEqual(hyd_res.data['city'], 'Hyderabad')
        self.assertEqual(hyd_res.data['ward'], 'Kondapur')
        self.assertEqual(hyd_res.data['assigned_to_username'], 'officer_kondapur')
        hyd_id = hyd_res.data['id']

        # Resident in Bengaluru (Karnataka) files a Roads report
        self.client.force_authenticate(user=self.resident2)
        blr_res = self.client.post(
            reverse('issue-list-create'),
            {
                'title': 'Indiranagar 100ft Road Crater',
                'category': 'Roads',
            },
            format='json',
        )
        self.assertEqual(blr_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(blr_res.data['assigned_to_username'], 'officer_blr')
        blr_id = blr_res.data['id']

        # Kondapur officer sees ONLY Kondapur issue, NOT Bengaluru issue
        self.client.force_authenticate(user=self.officer_hyd_kondapur)
        k_queue = self.client.get(reverse('officer-queue')).data
        k_ids = [item['id'] for item in k_queue]
        self.assertIn(hyd_id, k_ids)
        self.assertNotIn(blr_id, k_ids)

        # Kondapur officer gets 403 if attempting to verify Bengaluru issue
        cross_state = self.client.post(
            reverse('officer-verify-issue', args=[blr_id]),
            {'priority': 'high', 'department': 'Roads'},
            format='json',
        )
        self.assertEqual(cross_state.status_code, status.HTTP_403_FORBIDDEN)

        # Bengaluru officer sees ONLY Bengaluru issue
        self.client.force_authenticate(user=self.officer_blr)
        b_queue = self.client.get(reverse('officer-queue')).data
        b_ids = [item['id'] for item in b_queue]
        self.assertIn(blr_id, b_ids)
        self.assertNotIn(hyd_id, b_ids)

        # Locations endpoint lists both India states/cities
        loc_res = self.client.get(reverse('location-options'))
        self.assertEqual(loc_res.status_code, status.HTTP_200_OK)
        self.assertIn('Telangana', loc_res.data['states'])
        self.assertIn('Karnataka', loc_res.data['states'])
        self.assertIn('Indiranagar', loc_res.data['wards'])
