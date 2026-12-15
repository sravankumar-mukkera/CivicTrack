import base64
from io import BytesIO
import json
import logging
from pathlib import Path
import re
import urllib.error
import urllib.request

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from PIL import Image, ImageOps, ImageStat, UnidentifiedImageError

logger = logging.getLogger(__name__)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MIN_IMAGE_DIMENSION = 200
MAX_STORED_DIMENSION = 960
ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG', 'WEBP'}

UNRELATED_FILENAME_TOKENS = {
    'selfie',
    'portrait',
    'avatar',
    'meme',
    'wallpaper',
    'resume',
    'cv',
    'invoice',
    'receipt',
    'aadhaar',
    'passport',
    'pan',
    'salary',
    'ticket',
}

CATEGORY_KEYWORDS = {
    'Roads': {
        'pothole',
        'road',
        'asphalt',
        'street',
        'speed',
        'breaker',
        'bump',
        'manhole',
        'curb',
        'pavement',
        'crater',
        'traffic',
        'highway',
        'junction',
        'lane',
    },
    'Sanitation': {
        'garbage',
        'trash',
        'bin',
        'waste',
        'dumpster',
        'litter',
        'rubbish',
        'sweeping',
        'compost',
        'clean',
        'container',
    },
    'Street Lighting': {
        'light',
        'lamp',
        'led',
        'pole',
        'wiring',
        'wire',
        'bulb',
        'crossing',
        'dark',
        'night',
        'electric',
        'streetlight',
    },
    'Drainage': {
        'drain',
        'stormwater',
        'waterlogging',
        'flood',
        'sewage',
        'gutter',
        'culvert',
        'sewer',
        'clog',
        'manhole',
        'slab',
    },
    'Water Supply': {
        'water',
        'pipe',
        'leak',
        'tap',
        'tank',
        'valve',
        'borewell',
        'hydrant',
        'supply',
    },
}

_url_validator = URLValidator(schemes=('http', 'https'))


def _tokenize(text):
    return set(re.findall(r'[a-z0-9]+', (text or '').lower()))


def validate_filename_relevance(filename, title='', category=''):
    """Reject explicitly non-issue or cross-category filenames while allowing camera names."""
    stem = Path(filename or '').stem
    if not stem:
        return

    file_tokens = _tokenize(stem)
    if not file_tokens:
        return

    unrelated = file_tokens & UNRELATED_FILENAME_TOKENS
    if unrelated:
        word = sorted(unrelated)[0]
        raise ValueError(
            f'File "{filename}" does not look like a civic issue photo ("{word}"). '
            'Please upload a real photo matching the reported issue.'
        )

    title_tokens = {tok for tok in _tokenize(title) if len(tok) >= 4}
    selected_keywords = CATEGORY_KEYWORDS.get(category, set())
    if file_tokens & (selected_keywords | title_tokens):
        return

    conflicting_categories = [
        cat_name
        for cat_name, keywords in CATEGORY_KEYWORDS.items()
        if cat_name != category and (file_tokens & keywords)
    ]
    if conflicting_categories:
        raise ValueError(
            f'Photo filename "{filename}" appears unrelated to {category} '
            f'(matches {conflicting_categories[0]}). Please upload a photo matching your title and issue.'
        )


def _parse_gemini_json(text):
    cleaned = (text or '').strip()
    if cleaned.startswith('```'):
        cleaned = re.sub(r'^```(?:json)?\s*|\s*```$', '', cleaned, flags=re.IGNORECASE | re.DOTALL).strip()
    return json.loads(cleaned)


def verify_image_matches_issue_with_gemini(encoded_jpeg_base64, title='', category=''):
    """Use Gemini Vision API when GEMINI_API_KEY is configured to reject unrelated photos."""
    api_key = (getattr(settings, 'GEMINI_API_KEY', '') or '').strip()
    if not api_key:
        return

    model = (getattr(settings, 'GEMINI_VISION_MODEL', '') or 'gemini-2.5-flash').strip()
    strict = bool(getattr(settings, 'GEMINI_VISION_STRICT', False))
    endpoint = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'

    prompt = (
        'You are moderating citizen civic-issue reports for a municipal app called CivicTrack. '
        f'The citizen entered Report Title: "{title or "Civic issue"}" and Category: "{category or "Other"}". '
        'Inspect the attached photo and decide whether it plausibly depicts a real-world civic/municipal '
        'infrastructure, street, utility, sanitation, drainage, lighting, or public-area issue related to '
        'that title and category. '
        'Return matches=false if the photo clearly shows an unrelated subject such as a consumer product '
        '(e.g. AirTag, phone, gadget), selfie/portrait, meme, screenshot, pet/animal only, indoor room, '
        'document, blank image, or a completely different category (for example trash bins for a pothole report). '
        'Respond ONLY with JSON: {"matches": true or false, "reason": "one short sentence for the user"}.'
    )

    body = json.dumps(
        {
            'contents': [
                {
                    'parts': [
                        {'text': prompt},
                        {
                            'inline_data': {
                                'mime_type': 'image/jpeg',
                                'data': encoded_jpeg_base64,
                            }
                        },
                    ]
                }
            ],
            'generationConfig': {
                'responseMimeType': 'application/json',
                'temperature': 0.1,
            },
        }
    ).encode('utf-8')

    req = urllib.request.Request(
        endpoint,
        data=body,
        method='POST',
        headers={
            'Content-Type': 'application/json',
            'x-goog-api-key': api_key,
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode('utf-8'))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
        logger.warning('Gemini Vision verification skipped due to request error: %s', exc)
        if strict:
            raise ValueError(
                'Could not verify the photo against your report title right now. Please try again.'
            ) from exc
        return

    if payload.get('promptFeedback', {}).get('blockReason'):
        raise ValueError(
            'This photo could not be accepted. Please upload a clear civic issue photo matching your title.'
        )

    candidates = payload.get('candidates') or []
    if not candidates:
        if strict:
            raise ValueError('Photo verification returned no result. Please upload a clearer photo.')
        return

    parts = candidates[0].get('content', {}).get('parts') or []
    raw_text = ''.join(part.get('text', '') for part in parts if isinstance(part, dict))
    if not raw_text:
        return

    try:
        verdict = _parse_gemini_json(raw_text)
    except (ValueError, TypeError):
        logger.warning('Unexpected non-JSON Gemini Vision response: %s', raw_text[:200])
        return

    if verdict.get('matches') is False:
        reason = (verdict.get('reason') or '').strip()
        if reason:
            raise ValueError(
                f'Uploaded photo does not match your report: {reason} '
                'Please upload a real photo of the reported issue.'
            )
        raise ValueError(
            'Uploaded photo does not appear to match the reported title and category. '
            'Please upload a relevant photo.'
        )


def _decode_and_compress_image(raw_bytes, filename='', title='', category=''):
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ValueError('Image file must be 5 MB or smaller.')

    if filename:
        validate_filename_relevance(filename, title=title, category=category)

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(BytesIO(raw_bytes)) as img:
            if img.format not in ALLOWED_IMAGE_FORMATS:
                raise ValueError('Only JPG, PNG, and WebP images are accepted.')

            img = ImageOps.exif_transpose(img)
            width, height = img.size
            if width < MIN_IMAGE_DIMENSION or height < MIN_IMAGE_DIMENSION:
                raise ValueError(
                    f'Image resolution is too small ({width}x{height}). '
                    f'Please upload a clear photo at least {MIN_IMAGE_DIMENSION}x{MIN_IMAGE_DIMENSION} pixels.'
                )

            gray_stat = ImageStat.Stat(img.convert('L'))
            if gray_stat.stddev[0] < 3.0:
                raise ValueError(
                    'The uploaded image appears blank or solid-colored. Please upload a real photo of the issue.'
                )

            if img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info):
                background = Image.new('RGB', img.size, (255, 255, 255))
                alpha_img = img.convert('RGBA')
                background.paste(alpha_img, mask=alpha_img.split()[3])
                rgb_img = background
            else:
                rgb_img = img.convert('RGB')

            rgb_img.thumbnail((MAX_STORED_DIMENSION, MAX_STORED_DIMENSION), Image.Resampling.LANCZOS)
            out = BytesIO()
            rgb_img.save(out, format='JPEG', quality=82, optimize=True)
            encoded = base64.b64encode(out.getvalue()).decode('ascii')
            verify_image_matches_issue_with_gemini(
                encoded,
                title=title,
                category=category,
            )
            return f'data:image/jpeg;base64,{encoded}'
    except ValueError:
        raise
    except (UnidentifiedImageError, OSError):
        raise ValueError('Uploaded file is not a valid JPG, PNG, or WebP image.')


def validate_and_encode_image_file(uploaded_file, title='', category=''):
    """Validate an uploaded image file and return a compressed JPEG data URL."""
    if uploaded_file is None:
        raise ValueError('Please upload a photo showing the civic issue.')

    if getattr(uploaded_file, 'size', 0) > MAX_IMAGE_BYTES:
        raise ValueError('Image file must be 5 MB or smaller.')

    if hasattr(uploaded_file, 'seek'):
        uploaded_file.seek(0)
    raw_bytes = uploaded_file.read()
    return _decode_and_compress_image(
        raw_bytes,
        filename=getattr(uploaded_file, 'name', ''),
        title=title,
        category=category,
    )


def validate_image_url_or_data_uri(value, title='', category=''):
    """Validate either an http(s) URL or a base64 image data URI."""
    cleaned = (value or '').strip()
    if not cleaned:
        return None

    if cleaned.startswith('data:image/'):
        if ';base64,' not in cleaned:
            raise ValueError('Invalid uploaded image data.')
        header, b64_data = cleaned.split(';base64,', 1)
        mime = header[5:].lower()
        if mime not in ('image/jpeg', 'image/jpg', 'image/png', 'image/webp'):
            raise ValueError('Only JPG, PNG, and WebP images are accepted.')
        try:
            raw_bytes = base64.b64decode(b64_data, validate=True)
        except Exception as exc:
            raise ValueError('Invalid base64 image encoding.') from exc
        return _decode_and_compress_image(raw_bytes, title=title, category=category)

    try:
        _url_validator(cleaned)
    except DjangoValidationError as exc:
        raise ValueError('Enter a valid http(s) image URL.') from exc

    return cleaned
