import json
from unittest.mock import MagicMock, patch
import urllib.error

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Issue
from .tests import make_test_image_file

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
                'image': make_test_image_file('pothole_kondapur.jpg'),
            },
            format='multipart',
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
                'image': make_test_image_file('crater_indiranagar.jpg'),
            },
            format='multipart',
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

    def test_direct_image_upload_required_and_rejects_invalid_or_unrelated_files(self):
        self.client.force_authenticate(user=self.resident1)
        url = reverse('issue-list-create')

        # Missing photo is rejected
        no_photo = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads'},
            format='multipart',
        )
        self.assertEqual(no_photo.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', no_photo.data)

        # Fake non-image binary is rejected
        fake_file = SimpleUploadedFile('pothole.jpg', b'not-an-image', content_type='image/jpeg')
        bad_bytes = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads', 'image': fake_file},
            format='multipart',
        )
        self.assertEqual(bad_bytes.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', bad_bytes.data)

        # Too-small resolution (<200px) is rejected
        tiny = make_test_image_file('IMG_small.jpg', size=(80, 80))
        too_small = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads', 'image': tiny},
            format='multipart',
        )
        self.assertEqual(too_small.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', too_small.data)

        # Blank/solid-color image is rejected
        blank = make_test_image_file('IMG_blank.jpg', size=(320, 240), solid=True)
        blank_res = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads', 'image': blank},
            format='multipart',
        )
        self.assertEqual(blank_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', blank_res.data)

        # Explicitly unrelated or cross-category filename is rejected
        selfie = make_test_image_file('my_selfie.jpg', size=(320, 240))
        selfie_res = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads', 'image': selfie},
            format='multipart',
        )
        self.assertEqual(selfie_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', selfie_res.data)

        wrong_cat = make_test_image_file('garbage_bin.jpg', size=(320, 240))
        wrong_cat_res = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads', 'image': wrong_cat},
            format='multipart',
        )
        self.assertEqual(wrong_cat_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('image', wrong_cat_res.data)

        # Valid camera-named photo succeeds and stores compressed data URL
        valid = make_test_image_file('IMG_20261214.jpg', size=(320, 240))
        ok_res = self.client.post(
            url,
            {'title': 'Deep pothole near bus stop', 'category': 'Roads', 'image': valid},
            format='multipart',
        )
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(ok_res.data['imageUrl'].startswith('data:image/jpeg;base64,'))

    def test_gemini_vision_rejects_unrelated_photo_and_allows_matching_photo(self):
        self.client.force_authenticate(user=self.resident1)
        url = reverse('issue-list-create')

        def make_gemini_response(verdict_dict):
            resp = MagicMock()
            resp.read.return_value = json.dumps(
                {
                    'candidates': [
                        {
                            'content': {
                                'parts': [{'text': json.dumps(verdict_dict)}]
                            }
                        }
                    ]
                }
            ).encode('utf-8')
            cm = MagicMock()
            cm.__enter__.return_value = resp
            cm.__exit__.return_value = False
            return cm

        with override_settings(GEMINI_API_KEY='test-gemini-key'):
            # Unrelated object (e.g. Apple AirTag) is rejected by Gemini Vision
            with patch(
                'issues.image_utils.urllib.request.urlopen',
                return_value=make_gemini_response(
                    {
                        'matches': False,
                        'reason': 'Photo shows an Apple AirTag rather than a road pothole.',
                    }
                ),
            ):
                bad_res = self.client.post(
                    url,
                    {
                        'title': 'A large pothole in the KU main Center',
                        'category': 'Roads',
                        'image': make_test_image_file('download.jpg', size=(320, 240)),
                    },
                    format='multipart',
                )
            self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('image', bad_res.data)
            self.assertIn('AirTag', str(bad_res.data['image'][0]))

            # Matching pothole photo succeeds
            with patch(
                'issues.image_utils.urllib.request.urlopen',
                return_value=make_gemini_response(
                    {
                        'matches': True,
                        'reason': 'Photo shows a large pothole on an asphalt road.',
                    }
                ),
            ):
                good_res = self.client.post(
                    url,
                    {
                        'title': 'A large pothole in the KU main Center',
                        'category': 'Roads',
                        'image': make_test_image_file('IMG_20261215.jpg', size=(320, 240)),
                    },
                    format='multipart',
                )
            self.assertEqual(good_res.status_code, status.HTTP_201_CREATED)

            # Outage fail-safe vs strict mode
            with patch(
                'issues.image_utils.urllib.request.urlopen',
                side_effect=urllib.error.URLError('timeout'),
            ):
                with override_settings(GEMINI_VISION_STRICT=True):
                    strict_res = self.client.post(
                        url,
                        {
                            'title': 'Pothole',
                            'category': 'Roads',
                            'image': make_test_image_file('IMG_1.jpg', size=(320, 240)),
                        },
                        format='multipart',
                    )
                    self.assertEqual(strict_res.status_code, status.HTTP_400_BAD_REQUEST)

                with override_settings(GEMINI_VISION_STRICT=False):
                    fallback_res = self.client.post(
                        url,
                        {
                            'title': 'Pothole',
                            'category': 'Roads',
                            'image': make_test_image_file('IMG_2.jpg', size=(320, 240)),
                        },
                        format='multipart',
                    )
                    self.assertEqual(fallback_res.status_code, status.HTTP_201_CREATED)
