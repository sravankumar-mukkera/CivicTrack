import { useEffect, useRef, useState } from 'react';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MIN_DIMENSION = 200;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const UNRELATED_TOKENS = new Set([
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
]);

const CATEGORY_KEYWORDS = {
  Roads: new Set([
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
  ]),
  Sanitation: new Set([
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
  ]),
  'Street Lighting': new Set([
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
  ]),
  Drainage: new Set([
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
  ]),
  'Water Supply': new Set([
    'water',
    'pipe',
    'leak',
    'tap',
    'tank',
    'valve',
    'borewell',
    'hydrant',
    'supply',
  ]),
};

function tokenize(text) {
  return (text || '').toLowerCase().match(/[a-z0-9]+/g) || [];
}

function validateFilenameForIssue(filename, title, category) {
  const stem = (filename || '').replace(/\.[^.]+$/, '');
  const tokens = tokenize(stem);
  if (tokens.length === 0) return '';

  const badWord = tokens.find((tok) => UNRELATED_TOKENS.has(tok));
  if (badWord) {
    return `File "${filename}" does not look like a civic issue photo ("${badWord}"). Please upload a photo matching your report.`;
  }

  const titleTokens = new Set(tokenize(title).filter((tok) => tok.length >= 4));
  const expectedKeywords = CATEGORY_KEYWORDS[category] || new Set();
  if (tokens.some((tok) => expectedKeywords.has(tok) || titleTokens.has(tok))) {
    return '';
  }

  const conflictingCategory = Object.entries(CATEGORY_KEYWORDS).find(
    ([catName, words]) => catName !== category && tokens.some((tok) => words.has(tok))
  );
  if (conflictingCategory) {
    return `Photo filename "${filename}" appears unrelated to ${category} (matches ${conflictingCategory[0]}). Please upload a matching issue photo.`;
  }

  return '';
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function PhotoUploadField({
  id = 'issue-image-upload',
  label = 'Issue Photo',
  required = false,
  file = null,
  existingUrl = '',
  title = '',
  category = '',
  onChangeFile,
  error = '',
  onError,
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [dimensions, setDimensions] = useState(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const clearSelection = (errorMessage = '') => {
    setPreviewUrl('');
    setDimensions(null);
    onChangeFile(null);
    onError?.(errorMessage);
  };

  const validateAndSelectFile = (selectedFile) => {
    if (!selectedFile) return;

    if (!ALLOWED_MIME_TYPES.has(selectedFile.type)) {
      clearSelection('Only JPG, PNG, and WebP photos are accepted.');
      return;
    }

    if (selectedFile.size > MAX_IMAGE_BYTES) {
      clearSelection('Image file must be 5 MB or smaller.');
      return;
    }

    const filenameError = validateFilenameForIssue(selectedFile.name, title, category);
    if (filenameError) {
      clearSelection(filenameError);
      return;
    }

    const probeUrl = URL.createObjectURL(selectedFile);
    const probeImg = new Image();
    probeImg.onload = () => {
      const width = probeImg.naturalWidth;
      const height = probeImg.naturalHeight;

      if (width < MIN_DIMENSION || height < MIN_DIMENSION) {
        URL.revokeObjectURL(probeUrl);
        clearSelection(
          `Image resolution is too small (${width}x${height}). Please upload a clear photo at least ${MIN_DIMENSION}x${MIN_DIMENSION} pixels.`
        );
        return;
      }

      setPreviewUrl(probeUrl);
      setDimensions({ width, height });
      onError?.('');
      onChangeFile(selectedFile);
    };
    probeImg.onerror = () => {
      URL.revokeObjectURL(probeUrl);
      clearSelection('Selected file is corrupted or not a valid image.');
    };
    probeImg.src = probeUrl;
  };

  const handleInputChange = (event) => {
    const selectedFile = event.target.files?.[0];
    if (selectedFile) {
      validateAndSelectFile(selectedFile);
    }
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragActive(false);
    if (disabled) return;
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      validateAndSelectFile(droppedFile);
    }
  };

  const activePreview = file ? previewUrl || existingUrl : existingUrl;

  return (
    <div className="form-group">
      <label htmlFor={id}>
        {label} {required ? <span className="required-mark">*</span> : null}
      </label>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleInputChange}
        disabled={disabled}
        className="sr-only-input"
      />

      {activePreview ? (
        <div className="photo-upload-preview-card">
          <img
            src={activePreview}
            alt="Uploaded civic issue preview"
            className="photo-upload-preview-img"
          />
          <div className="photo-upload-meta">
            <div className="photo-upload-fileinfo">
              <strong>{file ? file.name : 'Current report photo'}</strong>
              {file && (
                <span>
                  {formatBytes(file.size)}
                  {dimensions ? ` · ${dimensions.width}×${dimensions.height}px` : ''}
                </span>
              )}
            </div>
            <div className="photo-upload-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
              >
                Change Photo
              </button>
              {file && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={disabled}
                  onClick={() => clearSelection('')}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          className={`photo-dropzone ${dragActive ? 'drag-active' : ''} ${
            error ? 'has-error' : ''
          }`}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <span className="photo-dropzone-title">
            Click to upload or capture photo (JPG, PNG, WebP)
          </span>
          <span className="photo-dropzone-hint">
            Required · Photo must show the reported issue (min 200×200px, max 5 MB)
          </span>
        </div>
      )}

      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export default PhotoUploadField;
