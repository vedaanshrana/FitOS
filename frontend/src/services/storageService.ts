export type GymMediaFolder = 'meals' | 'progress' | 'avatar';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export async function uploadUserGymMedia(params: {
  userId: string;
  folder: GymMediaFolder;
  datePrefix: string;
  file: File;
}): Promise<{ path: string; signedUrl: string | null }> {
  const { file } = params;

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Only JPG, PNG, WebP, or GIF images are supported.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Image must be 10 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  return { path: objectUrl, signedUrl: objectUrl };
}

export async function getSignedGymMediaUrl(
  objectPath: string | null | undefined,
): Promise<string | null> {
  if (!objectPath) return null;
  if (
    objectPath.startsWith('http://') ||
    objectPath.startsWith('https://') ||
    objectPath.startsWith('blob:') ||
    objectPath.startsWith('data:')
  ) {
    return objectPath;
  }
  return null;
}

export async function deleteUserGymMedia(objectPath: string): Promise<void> {
  if (objectPath.startsWith('blob:')) {
    URL.revokeObjectURL(objectPath);
  }
}
