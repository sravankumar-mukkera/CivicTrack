from io import BytesIO
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.urls import reverse
from PIL import Image, ImageDraw
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Issue, IssueUpdate


def make_test_image_file(name='IMG_20261214.jpg', size=(320, 240), fmt='JPEG', solid=False):
    img = Image.new('RGB', size, color=(60, 70, 80))
    if not solid:
        draw = ImageDraw.Draw(img)
        w, h = size
        draw.rectangle([w // 10, h // 10, (w * 9) // 10, (h * 9) // 10], fill=(180, 140, 110))
        draw.ellipse([w // 4, h // 4, (w * 3) // 4, (h * 3) // 4], fill=(40, 45, 55))
    buf = BytesIO()
    img.save(buf, format=fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=f'image/{fmt.lower()}')

User = get_user_model()


class IssuesWorkflowTests(APITestCase):
    def setUp(self):
        self.resident = User.objects.create_user(
            username='resident_a',
            email='resident_a@example.com',
            password='Password123!',
            role=User.Role.RESIDENT,
            ward='Kondapur',
        )
        self.other_resident = User.objects.create_user(
            username='resident_b',
            email='resident_b@example.com',
            password='Password123!',
            role=User.Role.RESIDENT,
        )
        self.officer = User.objects.create_user(
            username='officer_pw',
            email='officer@example.com',
            password='Password123!',
            role=User.Role.OFFICER,
            department='Public Works',
        )

    def test_seed_command_counts_pagination_filters_and_flagged_access(self):
        call_command('seed_issues', '--with-history')

        # Visitor sees 48 non-sensitive issues, default page size = 5
        vis_res = self.client.get(reverse('issue-list-create'))
        self.assertEqual(vis_res.status_code, status.HTTP_200_OK)
        self.assertEqual(vis_res.data['count'], 48)
        self.assertEqual(len(vis_res.data['results']), 5)
        self.assertIn('imageUrl', vis_res.data['results'][0])
        self.assertIsInstance(vis_res.data['results'][0]['distance_km'], str)

        # Visitor asking for is_sensitive=true gets 401
        sens_vis = self.client.get(reverse('issue-list-create'), {'is_sensitive': 'true'})
        self.assertEqual(sens_vis.status_code, status.HTTP_401_UNAUTHORIZED)

        # Water Supply has 0 issues and returns empty paginated result
        water_res = self.client.get(reverse('issue-list-create'), {'category': 'Water Supply'})
        self.assertEqual(water_res.status_code, status.HTTP_200_OK)
        self.assertEqual(water_res.data['count'], 0)
        self.assertEqual(water_res.data['results'], [])

        # Unknown query param is silently ignored
        nonsense_res = self.client.get(reverse('issue-list-create'), {'nonsense': 'xyz'})
        self.assertEqual(nonsense_res.status_code, status.HTTP_200_OK)
        self.assertEqual(nonsense_res.data['count'], 48)

        # search=Kondapur matches both title and ward; severity=4 includes 4.6
        search_res = self.client.get(reverse('issue-list-create'), {'search': 'Kondapur', 'page_size': 50})
        self.assertGreaterEqual(search_res.data['count'], 8)
        sev_res = self.client.get(reverse('issue-list-create'), {'severity': '4', 'page_size': 50})
        severities = [item['severity'] for item in sev_res.data['results']]
        self.assertTrue(any(s > 4.0 for s in severities))
        self.assertTrue(all(s >= 4.0 for s in severities))

        # Wards endpoint returns a plain JSON array
        wards_res = self.client.get(reverse('ward-list'))
        self.assertEqual(wards_res.status_code, status.HTTP_200_OK)
        self.assertIsInstance(wards_res.data, list)
        self.assertIn('Kondapur', wards_res.data)

        # Flagged issue detail returns 404 for visitor, 200 for logged-in user
        flagged = Issue.objects.filter(is_sensitive=True).first()
        self.assertEqual(
            self.client.get(reverse('issue-detail', args=[flagged.id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        self.client.force_authenticate(user=self.resident)
        all_member_res = self.client.get(reverse('issue-list-create'))
        self.assertEqual(all_member_res.data['count'], 54)

        sens_member = self.client.get(
            reverse('issue-list-create'),
            {'is_sensitive': 'true', 'page_size': 6},
        )
        self.assertEqual(sens_member.status_code, status.HTTP_200_OK)
        self.assertEqual(sens_member.data['count'], 6)
        self.assertEqual(len(sens_member.data['results']), 6)

    def test_status_is_read_only_on_create_and_timeline_copies_author(self):
        self.client.force_authenticate(user=self.resident)
        create_res = self.client.post(
            reverse('issue-list-create'),
            {
                'title': 'Broken Curb',
                'category': 'Roads',
                'ward': 'Kondapur',
                'status': 'resolved',
                'severity': 4.1,
                'distance_km': '1.25',
                'image': make_test_image_file(),
            },
            format='multipart',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data['status'], Issue.Status.REPORTED)

        issue_id = create_res.data['id']
        timeline_res = self.client.get(reverse('issue-timeline', args=[issue_id]))
        self.assertIsInstance(timeline_res.data, list)
        self.assertEqual(timeline_res.data[0]['author_name'], 'resident_a')
        self.assertEqual(timeline_res.data[0]['author_role'], 'resident')

    def test_officer_strict_forward_transitions_and_dashboard_7_bars(self):
        issue = Issue.objects.create(
            title='Water Pipe Leak',
            category=Issue.Category.WATER_SUPPLY,
            ward='Madhapur',
            location='Elm Street',
            description='Continuous leak near sidewalk.',
            image_url='https://example.com/pipe.jpg',
            created_by=self.resident,
        )

        # Resident gets 403 on officer endpoints
        self.client.force_authenticate(user=self.resident)
        self.assertEqual(
            self.client.get(reverse('officer-queue')).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Officer queue uses snake_case image_url and includes next_status
        self.client.force_authenticate(user=self.officer)
        queue_res = self.client.get(reverse('officer-queue'))
        self.assertEqual(queue_res.status_code, status.HTTP_200_OK)
        self.assertIn('image_url', queue_res.data[0])
        self.assertEqual(queue_res.data[0]['next_status'], 'verified')

        # Verify
        verify_res = self.client.post(
            reverse('officer-verify-issue', args=[issue.id]),
            {'priority': 'high', 'department': 'Public Works'},
            format='json',
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertEqual(verify_res.data['next_status'], 'in_progress')

        # Skipping verified -> resolved directly is refused (400)
        skip_res = self.client.post(
            reverse('officer-resolve-issue', args=[issue.id]),
            {},
            format='json',
        )
        self.assertEqual(skip_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Reject without message is refused (400 keyed on message)
        bad_reject = self.client.post(
            reverse('officer-reject-issue', args=[issue.id]),
            {'message': ''},
            format='json',
        )
        self.assertEqual(bad_reject.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('message', bad_reject.data)

        # Forward verified -> in_progress, then resolve -> resolved (stamps resolved_at)
        fwd_res = self.client.post(
            reverse('officer-forward-issue', args=[issue.id]),
            {},
            format='json',
        )
        self.assertEqual(fwd_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fwd_res.data['status'], Issue.Status.IN_PROGRESS)

        res_res = self.client.post(
            reverse('officer-resolve-issue', args=[issue.id]),
            {},
            format='json',
        )
        self.assertEqual(res_res.status_code, status.HTTP_200_OK)
        self.assertEqual(res_res.data['status'], Issue.Status.RESOLVED)
        self.assertIsNotNone(res_res.data['resolved_at'])

        # Dashboard returns all 6 statuses + 7-day trend + avg_days_to_resolve text
        dash_res = self.client.get(reverse('officer-dashboard'))
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(dash_res.data['status_breakdown']), 6)
        self.assertEqual(len(dash_res.data['daily_trend']), 7)
        self.assertIsInstance(dash_res.data['avg_days_to_resolve'], str)
