# File Upload System

Documentation for the upload system in `src/app/core/services/media/upload/`. The design decision lives in `docs/adr/0003-one-mediaupload-no-facade.md`.

---

## Index

1. [Architecture](#architecture)
2. [Data Flow](#data-flow)
3. [Components](#components)
4. [Usage](#usage)
5. [Configuration](#configuration)
6. [API Reference](#api-reference)
7. [Troubleshooting](#troubleshooting)
8. [File Structure](#file-structure)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Consumers                               │
│  PostPublishService │ Edit Profile (Avatar) │ Composer      │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      MediaUpload                            │
│   upload(file, { uploadType, onProgress? }) · remove(id)    │
│   (per-type validation, retry, phases, progress)            │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   UploadApiService                          │
│  (internal HTTP adapter: presign · PUT · confirm · delete)  │
└─────────────────────────────────────────────────────────────┘
```

`MediaUpload` is the **only public surface** for media operations. `UploadApiService` is an internal detail: it is not part of the public barrel and only the module spec knows about it.

There is a single flow: **presigned**. There is no direct upload and no strategy switch (the production config was always `presigned`).

---

## Data Flow

### Presigned upload

```
1. Client → POST /api/v1/media/presigned-url
   └─→ Receives: { id, key, uploadUrl }

2. Client → PUT uploadUrl (directly to S3/GCS)
   └─→ Emits progress 0..100

3. Client → POST /api/v1/media/upload/confirm
   └─→ Receives: { id, key, publicUrl, ... }
```

Any retryable failure (not `401`/`403`, not validation) is retried with exponential backoff up to `retryAttempts`; each attempt restarts the flow from the presign.

### Baking (outside the module)

Image baking is **Post** domain (`BakedImage`): it decides whether to re-encode or upload the original and produces the final `File`. It lives in `PostPublishService`; `MediaUpload` receives an already-encoded `File` and is format-agnostic. The Avatar is not baked.

---

## Components

### 1. MediaUpload

Single entry point. Uploads **one** file or deletes one.

```typescript
export class MediaUpload {
  upload(file: File, options: {
    uploadType: UploadType;
    onProgress?: (percent: number) => void;
  }): Promise<UploadResult>

  remove(fileId: string): Promise<void>
}
```

- **Validation**: applies `limits[uploadType]` (size and MIME) before touching the network. An invalid file rejects with `MediaUploadError` (`file_too_large`, `file_type_not_allowed`, `upload_type_unknown`); it is never silently discarded.
- **Retry**: private, exponential, only for retryable errors.
- **Progress**: 0 at start, 5 after resolving the presign, 5..95 during the PUT, 100 on confirm.
- **Batch orchestration**: does NOT live here. Whoever uploads several files (the Composer) owns the concurrency, the `MediaIds` order, and the per-index fault mapping.

### 2. UploadApiService (internal)

HTTP adapter. Not exported in the public barrel.

```typescript
export class UploadApiService {
  getPresignedUrl(dto: GeneratePresignedUrlDto): Observable<PresignedUrlResponseDto>
  uploadToStorage(url: string, file: File, onProgress?, signal?): Observable<number>
  confirmUpload(dto: ConfirmUploadDto): Observable<MediaFileResponseDto>
  deleteFile(fileId: string): Observable<DeleteMediaResponseDto>
}
```

### 3. Models

```typescript
type UploadType = 'avatar' | 'post_image' | 'post_video' | 'story' | 'generic'

interface UploadResult {
  id: string
  key: string
  publicUrl: string
  mimeType: string
  size: number
  ownerId: string
}

interface MediaUploadOptions {
  uploadType: UploadType
  onProgress?: (percent: number) => void
}

class MediaUploadError extends Error {
  code: string
  retryable: boolean
  statusCode: number
}
```

---

## Usage

### Upload a file

```typescript
import { inject } from '@angular/core';
import { MediaUpload } from '@core/services/media/upload/services/media-upload.service';

export class MyComponent {
  private readonly mediaUpload = inject(MediaUpload);

  async onAvatarPicked(file: File): Promise<void> {
    try {
      const result = await this.mediaUpload.upload(file, { uploadType: 'avatar' });
      console.log('Uploaded:', result.publicUrl);
    } catch (error) {
      // MediaUploadError: code, retryable, statusCode
    }
  }
}
```

### Upload a batch (caller's responsibility)

`PostPublishService` is the reference example: it caps concurrency, maps failures by index so it can resume, and reuses already-confirmed ids.

### Delete a file

```typescript
await this.mediaUpload.remove(fileId);
```

---

## Configuration

### Environment

```typescript
// src/environments/environment.ts
export const environment = {
  apiBaseUrl: 'http://localhost:3000',
  upload: {
    limits: {
      avatar: { maxBytes: 10 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', ...] },
      post_image: { maxBytes: 2 * 1024 * 1024, allowedMimeTypes: ['image/jpeg', ...] },
      post_video: { maxBytes: 10 * 1024 * 1024, allowedMimeTypes: ['video/mp4', 'video/webm'] },
      story: { maxBytes: 10 * 1024 * 1024, allowedMimeTypes: [/* image + video */] },
      generic: { maxBytes: 10 * 1024 * 1024, allowedMimeTypes: [/* image + video */] },
    },
    retryAttempts: 3,
    retryDelay: 1000,
  },
};
```

`post_image` uses 2 MB because that is the baking budget (`POST_IMAGE_MAX_BYTES`), so every Post file reaching the module already complies. `avatar` uses 10 MB because it uploads raw.

---

## API Reference

### MediaUpload

| Method | Description |
|--------|-------------|
| `upload(file, { uploadType, onProgress? })` | Validates, uploads with retry, and returns the confirmed `UploadResult`. |
| `remove(fileId)` | Deletes a MediaFile from storage. |

### UploadApiService (internal)

| Method | Description |
|--------|-------------|
| `getPresignedUrl(dto)` | Requests `{ id, key, uploadUrl }` from the backend. |
| `uploadToStorage(url, file, onProgress?, signal?)` | PUT of the file to storage; emits progress. |
| `confirmUpload(dto)` | Confirms the upload and returns the MediaFile. |
| `deleteFile(fileId)` | Deletes the MediaFile. |

---

## Troubleshooting

### 400 when uploading to Storage

**Cause**: The presigned URL was generated with mismatched headers.

**Check**:
1. `Content-Type` must exactly match the `mimeType` used to generate the URL.
2. The URL must not have expired.
3. Do not send additional unsigned headers.

### CORS error

**Check** that the S3/GCS bucket allows the frontend origin.

### Upload stuck on "Processing"

**Cause**: The backend confirmation failed.

**Check**: that `/api/v1/media/upload/confirm` responds correctly.

### Progress not updating

**Common causes**:
1. Very small file (progress goes 0 to 100 instantly).
2. Non-computable progress events.
3. The server does not support chunked encoding.

---

## File Structure

```
src/app/core/services/media/upload/
├── models/
│   ├── index.ts
│   ├── media-upload.model.ts     ← UploadType, UploadResult, MediaUploadError
│   ├── upload-config.model.ts    ← UploadConfig, UploadLimit
│   └── upload-api.dto.ts
├── services/
│   ├── index.ts                  ← exports MediaUpload only
│   ├── media-upload.service.ts   ← deep module
│   ├── media-upload.service.spec.ts
│   └── upload-api.service.ts     ← internal HTTP adapter
├── upload.token.ts               ← UPLOAD_CONFIG
└── index.ts
```

---

**Last updated**: October 2026
