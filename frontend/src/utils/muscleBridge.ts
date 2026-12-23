import type { ExtendedBodyPart, Slug } from 'react-muscle-highlighter';
import type {
  AnatomyMuscleKey,
  MuscleRecoveryStatus,
  MuscleStatusEntry,
} from '../types/fitness.types';

export const ANATOMY_TO_SLUGS: Record<AnatomyMuscleKey, readonly Slug[]> = {
  chest: ['chest'],
  shoulders: ['deltoids'],
  lats: ['upper-back', 'lower-back'],
  upper_back: ['upper-back'],
  traps: ['trapezius'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearm'],
  abs: ['abs', 'obliques'],
  quads: ['quadriceps', 'adductors'],
  hamstrings: ['hamstring'],
  glutes: ['gluteal'],
  calves: ['calves', 'tibialis'],
  neck: ['neck'],
};

const SLUG_TO_ANATOMY_CANDIDATES: Partial<Record<Slug, readonly AnatomyMuscleKey[]>> = {
  chest: ['chest'],
  deltoids: ['shoulders'],
  'upper-back': ['lats', 'upper_back'],
  'lower-back': ['lats'],
  trapezius: ['traps'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearm: ['forearms'],
  abs: ['abs'],
  obliques: ['abs'],
  quadriceps: ['quads'],
  adductors: ['quads'],
  hamstring: ['hamstrings'],
  gluteal: ['glutes'],
  calves: ['calves'],
  tibialis: ['calves'],
  neck: ['neck'],
};

const STRUCTURAL_SLUGS: readonly Slug[] = [
  'head',
  'hands',
  'feet',
  'knees',
  'ankles',
];

export const HIDDEN_ANATOMY_SLUGS: Slug[] = ['hair'];

const STATUS_PRIORITY: Record<MuscleRecoveryStatus, number> = {
  fatigued: 4,
  recovering: 3,
  next_to_train: 2,
  ready: 1,
};

const STATUS_SVG_FILL: Record<MuscleRecoveryStatus, string> = {
  fatigued: 'var(--danger)',
  recovering: 'var(--warning)',
  next_to_train: 'var(--accent)',
  ready: 'var(--bg-raised)',
};

export function resolveSlugToAnatomy(
  slug: Slug | undefined,
  muscles: readonly MuscleStatusEntry[],
): AnatomyMuscleKey | null {
  if (!slug) return null;
  const candidates = SLUG_TO_ANATOMY_CANDIDATES[slug];
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0] ?? null;

  const byKey = new Map(muscles.map((m) => [m.muscle, m]));
  let best = candidates[0] ?? null;
  let bestPriority = 0;

  for (const candidate of candidates) {
    const entry = byKey.get(candidate);
    const priority = entry ? STATUS_PRIORITY[entry.status] : 0;
    if (priority > bestPriority) {
      bestPriority = priority;
      best = candidate;
    }
  }
  return best;
}

export function buildHighlighterData(
  muscles: readonly MuscleStatusEntry[],
  selectedMuscle: AnatomyMuscleKey | null,
): ExtendedBodyPart[] {
  const bySlug = new Map<
    Slug,
    { status: MuscleRecoveryStatus; isSelected: boolean }
  >();

  for (const entry of muscles) {
    const slugs = ANATOMY_TO_SLUGS[entry.muscle] ?? [];
    const isSelected = selectedMuscle === entry.muscle;
    for (const slug of slugs) {
      const existing = bySlug.get(slug);
      if (
        !existing ||
        STATUS_PRIORITY[entry.status] > STATUS_PRIORITY[existing.status] ||
        isSelected
      ) {
        bySlug.set(slug, {
          status:
            existing &&
            STATUS_PRIORITY[existing.status] > STATUS_PRIORITY[entry.status]
              ? existing.status
              : entry.status,
          isSelected: Boolean(existing?.isSelected || isSelected),
        });
      }
    }
  }

  const parts: ExtendedBodyPart[] = [];

  for (const [slug, info] of bySlug.entries()) {
    parts.push({
      slug,
      styles: {
        fill: STATUS_SVG_FILL[info.status],
        stroke: info.isSelected ? 'var(--text-primary)' : 'var(--bg-surface)',
        strokeWidth: info.isSelected ? 10 : 3.5,
      },
    });
  }

  for (const slug of STRUCTURAL_SLUGS) {
    parts.push({
      slug,
      styles: {
        fill: 'var(--bg-surface)',
        stroke: 'var(--hairline-strong)',
        strokeWidth: 3,
      },
    });
  }

  return parts;
}
