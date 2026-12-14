import os
from datetime import timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone
from issues.models import Issue, IssueUpdate, Upvote

User = get_user_model()

ISSUE_IMAGE_BASE_URL = os.environ.get(
    'ISSUE_IMAGE_BASE_URL',
    'https://civic-track-alpha.vercel.app/images/issues',
).rstrip('/')

TITLE_KEYWORD_IMAGE_MAP = [
    ('pothole', 'pothole.jpg'),
    ('cracked asphalt', 'cracked-asphalt.jpg'),
    ('speed breaker', 'speed-breaker.jpg'),
    ('manhole cover', 'sunken-manhole.jpg'),
    ('garbage bin', 'overflowing-bin.jpg'),
    ('waste pile', 'waste-pile.jpg'),
    ('street sweeping', 'street-litter.jpg'),
    ('waste container', 'damaged-container.jpg'),
    ('street light pole', 'dead-streetlight.jpg'),
    ('flickering led', 'flickering-lamp.jpg'),
    ('pedestrian crossing', 'dark-crossing.jpg'),
    ('lamp wiring', 'lamp-wiring.jpg'),
    ('stormwater drain', 'clogged-drain.jpg'),
    ('waterlogging', 'waterlogging.jpg'),
    ('drain slab', 'broken-drain-slab.jpg'),
    ('sewage overflow', 'sewage-overflow.jpg'),
]

CATEGORY_DEFAULT_IMAGE_MAP = {
    Issue.Category.ROADS: 'pothole.jpg',
    Issue.Category.SANITATION: 'overflowing-bin.jpg',
    Issue.Category.STREET_LIGHTING: 'dead-streetlight.jpg',
    Issue.Category.DRAINAGE: 'clogged-drain.jpg',
}


def get_image_url_for_issue(title, category):
    lowered = (title or '').lower()
    for keyword, filename in TITLE_KEYWORD_IMAGE_MAP:
        if keyword in lowered:
            return f'{ISSUE_IMAGE_BASE_URL}/{filename}'
    fallback = CATEGORY_DEFAULT_IMAGE_MAP.get(category, 'pothole.jpg')
    return f'{ISSUE_IMAGE_BASE_URL}/{fallback}'

WARDS = [
    'Begumpet',
    'Gachibowli',
    'Kondapur',
    'Kukatpally',
    'Madhapur',
    'Miyapur',
]

CATEGORY_TARGETS = [
    (Issue.Category.ROADS, 15),
    (Issue.Category.SANITATION, 14),
    (Issue.Category.STREET_LIGHTING, 13),
    (Issue.Category.DRAINAGE, 12),
    (Issue.Category.WATER_SUPPLY, 0),
]

FLAGGED_INDICES = {6, 21, 27, 35, 47, 53}

TEMPLATES = {
    Issue.Category.ROADS: [
        'Deep pothole near {ward} bus stop',
        'Cracked asphalt stretch at {ward} junction',
        'Uneven speed breaker on {ward} main road',
        'Sunken manhole cover in {ward} lane',
    ],
    Issue.Category.SANITATION: [
        'Overflowing garbage bin near {ward} market',
        'Uncollected waste pile at {ward} corner',
        'Blocked street sweeping zone in {ward}',
        'Damaged community waste container in {ward}',
    ],
    Issue.Category.STREET_LIGHTING: [
        'Dead street light pole on {ward} avenue',
        'Flickering LED lamp near {ward} park',
        'Dark pedestrian crossing in {ward}',
        'Damaged street lamp wiring at {ward} circle',
    ],
    Issue.Category.DRAINAGE: [
        'Clogged stormwater drain in {ward}',
        'Waterlogging near {ward} metro underpass',
        'Broken roadside drain slab at {ward}',
        'Sewage overflow near {ward} apartment gate',
    ],
}

STATUS_ROTATION = [
    Issue.Status.REPORTED,
    Issue.Status.REPORTED,
    Issue.Status.VERIFIED,
    Issue.Status.IN_PROGRESS,
    Issue.Status.RESOLVED,
    Issue.Status.REJECTED,
]


class Command(BaseCommand):
    help = 'Seed 54 CivicTrack issues and demo accounts (Ananya, Vikram).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--with-history',
            action='store_true',
            help='Also create timeline updates and upvotes for seeded issues.',
        )
        parser.add_argument(
            '--if-empty',
            action='store_true',
            help='Seed only when the database has no issues and no officers yet.',
        )

    def handle(self, *args, **options):
        with_history = options['with_history']

        ananya = User.objects.filter(username__iexact='Ananya').first()
        created_a = False
        if not ananya:
            ananya, created_a = User.objects.get_or_create(
                username='Ananya',
                defaults={
                    'email': 'ananya@civictrack.local',
                    'first_name': 'Ananya',
                    'last_name': 'Rao',
                    'role': User.Role.RESIDENT,
                    'country': 'India',
                    'state': 'Telangana',
                    'city': 'Hyderabad',
                    'ward': 'Kondapur',
                },
            )
        if not ananya.country:
            ananya.country = 'India'
            ananya.state = 'Telangana'
            ananya.city = 'Hyderabad'
            ananya.ward = ananya.ward or 'Kondapur'
            ananya.save()
        if created_a or not ananya.has_usable_password():
            ananya.set_password('secret123')
            ananya.save()

        vikram = User.objects.filter(username__iexact='Vikram').first()
        created_v = False
        if not vikram:
            vikram, created_v = User.objects.get_or_create(
                username='Vikram',
                defaults={
                    'email': 'vikram@civictrack.local',
                    'first_name': 'Vikram',
                    'last_name': 'Nair',
                    'role': User.Role.OFFICER,
                    'country': 'India',
                    'state': 'Telangana',
                    'city': 'Hyderabad',
                    'department': 'Public Works',
                },
            )
        if not vikram.country:
            vikram.country = 'India'
            vikram.state = 'Telangana'
            vikram.city = 'Hyderabad'
            vikram.save()
        if created_v or not vikram.has_usable_password():
            vikram.set_password('secret123')
            vikram.save()

        if options['if_empty'] and Issue.objects.filter(is_seeded=True).exists():
            legacy_issues = Issue.objects.filter(
                is_seeded=True,
                image_url__contains='picsum.photos',
            )
            updated_images = 0
            for issue in legacy_issues:
                issue.image_url = get_image_url_for_issue(issue.title, issue.category)
                issue.save(update_fields=['image_url'])
                updated_images += 1
            self.stdout.write(
                f'Seeded issues already exist (updated {updated_images} legacy image URLs); skipping --if-empty seed.'
            )
            return

        deleted_count, _ = Issue.objects.filter(is_seeded=True).delete()
        if deleted_count:
            self.stdout.write(f'Cleared {deleted_count} previously seeded records.')

        now = timezone.now()
        global_index = 0
        created_issues = []

        for category, count in CATEGORY_TARGETS:
            title_templates = TEMPLATES.get(category, [])
            for idx in range(count):
                global_index += 1
                ward = WARDS[(global_index - 1) % len(WARDS)]
                # Ensure some titles also mention Kondapur even in other wards
                title_ward = 'Kondapur' if global_index in (1, 16) else ward
                tpl = title_templates[idx % len(title_templates)]
                title = tpl.format(ward=title_ward)

                status_val = STATUS_ROTATION[(global_index - 1) % len(STATUS_ROTATION)]
                if global_index in FLAGGED_INDICES:
                    # Keep flagged issues visible in queue and varied in status
                    status_val = (
                        Issue.Status.REPORTED
                        if global_index % 2 == 0
                        else Issue.Status.VERIFIED
                    )

                priority_val = ['low', 'medium', 'high', 'critical'][
                    (global_index - 1) % 4
                ]
                severity_val = round(1.8 + ((global_index * 7) % 30) / 10.0, 1)
                if global_index == 3:
                    severity_val = 4.6
                distance_val = Decimal(f'{0.45 + ((global_index * 3) % 42) / 10:.2f}')
                days_ago = (global_index - 1) % 7
                reported_time = now - timedelta(days=days_ago, hours=(global_index % 10))
                resolved_time = (
                    reported_time + timedelta(days=2, hours=12)
                    if status_val == Issue.Status.RESOLVED
                    else None
                )

                department_val = (
                    'Public Works'
                    if status_val
                    in (
                        Issue.Status.VERIFIED,
                        Issue.Status.IN_PROGRESS,
                        Issue.Status.RESOLVED,
                    )
                    else None
                )
                assigned_user = vikram if department_val else None

                issue = Issue.objects.create(
                    title=title,
                    description=(
                        f'Resident report in {ward} regarding {category.lower()} '
                        f'(case #{global_index}).'
                    ),
                    category=category,
                    country='India',
                    state='Telangana',
                    city='Hyderabad',
                    ward=ward,
                    location=f'{ward} Main Road',
                    image_url=get_image_url_for_issue(title, category),
                    severity=severity_val,
                    distance_km=distance_val,
                    status=status_val,
                    priority=priority_val,
                    department=department_val,
                    is_sensitive=(global_index in FLAGGED_INDICES),
                    is_seeded=True,
                    created_by=ananya,
                    assigned_to=assigned_user,
                    resolved_at=resolved_time,
                )
                Issue.objects.filter(pk=issue.pk).update(created_at=reported_time)
                issue.refresh_from_db()
                created_issues.append(issue)

                if with_history:
                    IssueUpdate.objects.create(
                        issue=issue,
                        updated_by=ananya,
                        author_name=ananya.username,
                        author_role=ananya.role,
                        message='Issue reported by resident.',
                        old_status=None,
                        new_status=Issue.Status.REPORTED,
                        status_after=Issue.Status.REPORTED,
                    )
                    if status_val in (
                        Issue.Status.VERIFIED,
                        Issue.Status.IN_PROGRESS,
                        Issue.Status.RESOLVED,
                    ):
                        IssueUpdate.objects.create(
                            issue=issue,
                            updated_by=vikram,
                            author_name=vikram.username,
                            author_role=vikram.role,
                            message='Verified and routed to Public Works.',
                            old_status=Issue.Status.REPORTED,
                            new_status=Issue.Status.VERIFIED,
                            status_after=Issue.Status.VERIFIED,
                        )
                    if status_val in (Issue.Status.IN_PROGRESS, Issue.Status.RESOLVED):
                        IssueUpdate.objects.create(
                            issue=issue,
                            updated_by=vikram,
                            author_name=vikram.username,
                            author_role=vikram.role,
                            message='Field team dispatched.',
                            old_status=Issue.Status.VERIFIED,
                            new_status=Issue.Status.IN_PROGRESS,
                            status_after=Issue.Status.IN_PROGRESS,
                        )
                    if status_val == Issue.Status.RESOLVED:
                        IssueUpdate.objects.create(
                            issue=issue,
                            updated_by=vikram,
                            author_name=vikram.username,
                            author_role=vikram.role,
                            message='Repair completed and verified on site.',
                            old_status=Issue.Status.IN_PROGRESS,
                            new_status=Issue.Status.RESOLVED,
                            status_after=Issue.Status.RESOLVED,
                        )
                    if status_val == Issue.Status.REJECTED:
                        IssueUpdate.objects.create(
                            issue=issue,
                            updated_by=vikram,
                            author_name=vikram.username,
                            author_role=vikram.role,
                            message='Duplicate or out-of-jurisdiction report.',
                            old_status=Issue.Status.REPORTED,
                            new_status=Issue.Status.REJECTED,
                            status_after=Issue.Status.REJECTED,
                        )
                    if global_index % 2 == 0:
                        Upvote.objects.get_or_create(issue=issue, user=ananya)
                    if global_index % 3 == 0:
                        Upvote.objects.get_or_create(issue=issue, user=vikram)

        self.stdout.write(
            self.style.SUCCESS(
                f'Successfully seeded {len(created_issues)} issues '
                f'({len(FLAGGED_INDICES)} sensitive) and demo accounts Ananya & Vikram.'
            )
        )
