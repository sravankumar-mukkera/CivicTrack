import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

User = get_user_model()


class Command(BaseCommand):
    help = 'Idempotently create or update the Django admin superuser from environment variables.'

    def handle(self, *args, **options):
        username = (os.environ.get('DJANGO_SUPERUSER_USERNAME') or '').strip()
        password = os.environ.get('DJANGO_SUPERUSER_PASSWORD') or ''
        email = (os.environ.get('DJANGO_SUPERUSER_EMAIL') or '').strip()

        if not username or not password:
            self.stdout.write(
                'Skipping ensure_superuser (DJANGO_SUPERUSER_USERNAME or DJANGO_SUPERUSER_PASSWORD not set).'
            )
            return

        user = User.objects.filter(username__iexact=username).first()
        if user is None:
            User.objects.create_superuser(
                username=username,
                email=email,
                password=password,
            )
            self.stdout.write(self.style.SUCCESS(f'Created superuser "{username}".'))
            return

        changed_fields = []
        if not user.is_staff:
            user.is_staff = True
            changed_fields.append('is_staff')
        if not user.is_superuser:
            user.is_superuser = True
            changed_fields.append('is_superuser')
        if not user.is_active:
            user.is_active = True
            changed_fields.append('is_active')
        if email and user.email != email:
            user.email = email
            changed_fields.append('email')
        if not user.check_password(password):
            user.set_password(password)
            changed_fields.append('password')

        if changed_fields:
            user.save(update_fields=changed_fields)
            self.stdout.write(self.style.SUCCESS(f'Updated superuser "{user.username}".'))
        else:
            self.stdout.write(f'Superuser "{user.username}" is already up to date.')
