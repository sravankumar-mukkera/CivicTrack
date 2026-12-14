import secrets
from django.conf import settings
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import User


class UserSerializer(serializers.ModelSerializer):
    user_type = serializers.CharField(source='role', read_only=True)
    is_officer = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'role',
            'user_type',
            'is_officer',
            'country',
            'state',
            'city',
            'ward',
            'department',
        ]


class RegisterSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    first_name = serializers.CharField(required=False, allow_blank=True, default='')
    last_name = serializers.CharField(required=False, allow_blank=True, default='')
    country = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')
    state = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')
    city = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')
    ward = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')
    department = serializers.CharField(required=False, allow_blank=True, allow_null=True, default='')
    register_as_officer = serializers.BooleanField(required=False, default=False, write_only=True)
    officer_code = serializers.CharField(required=False, allow_blank=True, default='', write_only=True)
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'password',
            'first_name',
            'last_name',
            'country',
            'state',
            'city',
            'ward',
            'department',
            'register_as_officer',
            'officer_code',
        ]

    def validate_email(self, value):
        normalized = (value or '').strip().lower()
        if normalized and User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError(
                'An account with this email already exists.'
            )
        return normalized

    def validate(self, attrs):
        wants_officer = bool(attrs.get('register_as_officer')) or bool(
            (attrs.get('officer_code') or '').strip()
        )
        if wants_officer:
            expected_code = (getattr(settings, 'OFFICER_INVITE_CODE', '') or '').strip()
            provided_code = (attrs.get('officer_code') or '').strip()

            if not expected_code:
                raise serializers.ValidationError({
                    'officer_code': 'Officer registration is not enabled on this server yet.'
                })

            if not provided_code or not secrets.compare_digest(provided_code, expected_code):
                raise serializers.ValidationError({
                    'officer_code': 'Invalid officer secret code.'
                })

            if not (attrs.get('department') or '').strip():
                raise serializers.ValidationError({
                    'department': 'Department is required for officer accounts.'
                })

        return attrs

    def create(self, validated_data):
        register_as_officer = bool(validated_data.pop('register_as_officer', False))
        officer_code = (validated_data.pop('officer_code', '') or '').strip()
        is_officer = register_as_officer or bool(officer_code)

        country = (validated_data.pop('country', '') or '').strip() or None
        state = (validated_data.pop('state', '') or '').strip() or None
        city = (validated_data.pop('city', '') or '').strip() or None
        ward = (validated_data.pop('ward', '') or '').strip() or None
        department = (validated_data.pop('department', '') or '').strip() or None

        user = User.objects.create_user(
            **validated_data,
            role=User.Role.OFFICER if is_officer else User.Role.RESIDENT,
            country=country,
            state=state,
            city=city,
            ward=ward,
            department=department if is_officer else None,
        )
        return user


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def to_internal_value(self, data):
        mutable = data.copy() if hasattr(data, 'copy') else dict(data)
        if not mutable.get('username') and mutable.get('email'):
            mutable['username'] = mutable['email']
        return super().to_internal_value(mutable)

    def validate(self, attrs):
        identifier = attrs.get(self.username_field, '').strip()
        if identifier and not User.objects.filter(username=identifier).exists():
            matched_user = (
                User.objects.filter(username__iexact=identifier).first()
                or User.objects.filter(email__iexact=identifier).first()
            )
            if matched_user:
                attrs[self.username_field] = matched_user.username

        data = super().validate(attrs)
        data['user'] = UserSerializer(self.user).data
        return data
