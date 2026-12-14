import os
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


class AccountsAuthTests(APITestCase):
    def setUp(self):
        self.register_url = reverse('register')
        self.login_url = reverse('login')
        self.logout_url = reverse('logout')
        self.refresh_url = reverse('token-refresh')
        self.profile_url = reverse('profile')

    def test_register_returns_message_without_tokens_and_rejects_duplicate_username(self):
        payload = {
            'username': 'nikhil',
            'password': 'StrongPassword123',
            'ward': 'Madhapur',
        }
        response = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['message'], 'Account created!')
        self.assertNotIn('access', response.data)
        self.assertNotIn('refresh', response.data)

        user = User.objects.get(username='nikhil')
        self.assertEqual(user.role, User.Role.RESIDENT)
        self.assertEqual(user.ward, 'Madhapur')

        dup_res = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('username', dup_res.data)

    @override_settings(OFFICER_INVITE_CODE='SECRET-CIVIC-99')
    def test_officer_registration_requires_valid_secret_code_and_department(self):
        # Wrong invite code is rejected
        bad_code_res = self.client.post(
            self.register_url,
            {
                'username': 'fake_officer',
                'password': 'StrongPassword123',
                'register_as_officer': True,
                'officer_code': 'WRONG-CODE',
                'department': 'Roads',
            },
            format='json',
        )
        self.assertEqual(bad_code_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('officer_code', bad_code_res.data)
        self.assertFalse(User.objects.filter(username='fake_officer').exists())

        # Valid code without department is rejected
        no_dept_res = self.client.post(
            self.register_url,
            {
                'username': 'missing_dept',
                'password': 'StrongPassword123',
                'register_as_officer': True,
                'officer_code': 'SECRET-CIVIC-99',
            },
            format='json',
        )
        self.assertEqual(no_dept_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('department', no_dept_res.data)

        # Valid code + department + area creates an Officer
        ok_res = self.client.post(
            self.register_url,
            {
                'username': 'real_officer',
                'password': 'StrongPassword123',
                'register_as_officer': True,
                'officer_code': 'SECRET-CIVIC-99',
                'department': 'Roads',
                'country': 'India',
                'state': 'Telangana',
                'city': 'Hyderabad',
            },
            format='json',
        )
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)
        officer = User.objects.get(username='real_officer')
        self.assertEqual(officer.role, User.Role.OFFICER)
        self.assertEqual(officer.department, 'Roads')
        self.assertEqual(officer.city, 'Hyderabad')

        # Attempting to inject role='officer' without invite code creates a Resident
        inject_res = self.client.post(
            self.register_url,
            {
                'username': 'sneaky_user',
                'password': 'StrongPassword123',
                'role': 'officer',
                'department': 'Roads',
            },
            format='json',
        )
        self.assertEqual(inject_res.status_code, status.HTTP_201_CREATED)
        sneaky = User.objects.get(username='sneaky_user')
        self.assertEqual(sneaky.role, User.Role.RESIDENT)
        self.assertIsNone(sneaky.department)

    def test_login_logout_blacklists_refresh_token_and_profile_fields(self):
        User.objects.create_user(
            username='Vikram',
            email='vikram@example.com',
            password='StrongPassword123',
            role=User.Role.OFFICER,
            department='Public Works',
        )

        login_res = self.client.post(
            self.login_url,
            {'username': 'vikram', 'password': 'StrongPassword123'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        access = login_res.data['access']
        refresh = login_res.data['refresh']

        # Profile endpoint exposes user_type, department, and is_officer
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        prof_res = self.client.get('/api/users/profile/')
        self.assertEqual(prof_res.status_code, status.HTTP_200_OK)
        self.assertEqual(prof_res.data['user_type'], 'officer')
        self.assertTrue(prof_res.data['is_officer'])
        self.assertEqual(prof_res.data['department'], 'Public Works')

        # Logout blacklists refresh token so old refresh token stops working
        logout_res = self.client.post(
            self.logout_url,
            {'refresh': refresh},
            format='json',
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        retry_refresh = self.client.post(
            self.refresh_url,
            {'refresh': refresh},
            format='json',
        )
        self.assertEqual(retry_refresh.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_invalid_credentials_uses_detail_key(self):
        User.objects.create_user(
            username='alice',
            email='alice@example.com',
            password='StrongPassword123',
        )

        bad_login = self.client.post(
            self.login_url,
            {'username': 'alice', 'password': 'WrongPassword'},
            format='json',
        )
        self.assertEqual(bad_login.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('detail', bad_login.data)

    def test_cors_header_allows_frontend_origins(self):
        for origin in ('http://localhost:5173', 'http://localhost:3000'):
            response = self.client.get(
                reverse('issue-list-create'),
                HTTP_ORIGIN=origin,
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(
                response.headers.get('Access-Control-Allow-Origin'),
                origin,
            )

    def test_ensure_superuser_is_idempotent_with_env_vars(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('DJANGO_SUPERUSER_USERNAME', None)
            os.environ.pop('DJANGO_SUPERUSER_PASSWORD', None)
            call_command('ensure_superuser')
            self.assertFalse(User.objects.filter(is_superuser=True).exists())

        with patch.dict(
            os.environ,
            {
                'DJANGO_SUPERUSER_USERNAME': 'site_owner',
                'DJANGO_SUPERUSER_EMAIL': 'owner@civictrack.local',
                'DJANGO_SUPERUSER_PASSWORD': 'OwnerStrongPass123!',
            },
            clear=False,
        ):
            call_command('ensure_superuser')
            owner = User.objects.get(username='site_owner')
            self.assertTrue(owner.is_superuser)
            self.assertTrue(owner.is_staff)
            self.assertTrue(owner.check_password('OwnerStrongPass123!'))

            # Re-running with updated password stays idempotent
            os.environ['DJANGO_SUPERUSER_PASSWORD'] = 'NewOwnerPass456!'
            call_command('ensure_superuser')
            owner.refresh_from_db()
            self.assertTrue(owner.check_password('NewOwnerPass456!'))
