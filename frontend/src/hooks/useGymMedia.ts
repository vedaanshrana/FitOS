import { useCallback, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  getSignedGymMediaUrl,
  uploadUserGymMedia,
  type GymMediaFolder,
} from '../services/storageService';

export function useGymMedia(folder: GymMediaFolder) {
  const { user } = useAuth();
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadedPath, setUploadedPath] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const uploadFile = useCallback(
    async (file: File, datePrefix: string) => {
      if (!user?.id) {
        setError('Sign in required to upload media.');
        return null;
      }
      setUploading(true);
      setError(null);
      try {
        const result = await uploadUserGymMedia({
          userId: user.id,
          folder,
          datePrefix,
          file,
        });
        setUploadedPath(result.path);
        setPreviewUrl(result.signedUrl);
        return result;
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to upload image';
        setError(msg);
        return null;
      } finally {
        setUploading(false);
      }
    },
    [folder, user?.id],
  );

  const clear = useCallback(() => {
    setUploadedPath(null);
    setPreviewUrl(null);
    setError(null);
  }, []);

  const resolveUrl = useCallback(async (path: string | null | undefined) => {
    return getSignedGymMediaUrl(path);
  }, []);

  return {
    uploading,
    uploadedPath,
    previewUrl,
    error,
    uploadFile,
    clear,
    resolveUrl,
  };
}
