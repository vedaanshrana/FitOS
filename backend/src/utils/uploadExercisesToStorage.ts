import fs from 'node:fs/promises';
import path from 'node:path';
import { getSupabaseAdmin, GYM_MEDIA_BUCKET } from '../services/supabase.service';

const DATASET_ROOT = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'exercises',
  'exercises-dataset',
);

async function uploadDirectory(
  localDir: string,
  storagePrefix: string,
  contentType: string,
): Promise<number> {
  const supabase = getSupabaseAdmin();
  const entries = await fs.readdir(localDir, { withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => e.name);

  let uploaded = 0;
  const CONCURRENCY = 8;

  for (let i = 0; i < files.length; i += CONCURRENCY) {
    const chunk = files.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (filename) => {
        const fileBuffer = await fs.readFile(path.join(localDir, filename));
        const objectPath = `${storagePrefix}/${filename}`;
        const { error } = await supabase.storage
          .from(GYM_MEDIA_BUCKET)
          .upload(objectPath, fileBuffer, {
            contentType,
            upsert: true,
            cacheControl: '2592000',
          });
        if (error) {
          throw new Error(`Failed uploading ${objectPath}: ${error.message}`);
        }
        uploaded += 1;
      }),
    );
    if (uploaded % 160 === 0 || uploaded === files.length) {
      console.log(`[Storage] ${storagePrefix}: ${uploaded}/${files.length}`);
    }
  }

  return uploaded;
}

async function main(): Promise<void> {
  const imagesDir = path.join(DATASET_ROOT, 'images');
  const videosDir = path.join(DATASET_ROOT, 'videos');

  console.log(`[Storage] Uploading shared exercise media into bucket "${GYM_MEDIA_BUCKET}"...`);
  const imgCount = await uploadDirectory(imagesDir, 'exercises/images', 'image/jpeg');
  const gifCount = await uploadDirectory(videosDir, 'exercises/videos', 'image/gif');

  console.log(`[Storage] Completed: ${imgCount} JPGs and ${gifCount} GIFs uploaded to ${GYM_MEDIA_BUCKET}/exercises.`);
}

main().catch((err: unknown) => {
  console.error('[Storage] Upload failed:', err);
  process.exitCode = 1;
});
