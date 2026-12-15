import base64
from io import BytesIO
from pathlib import Path
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import URLValidator
from PIL import Image, ImageOps, ImageStat, UnidentifiedImageError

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
