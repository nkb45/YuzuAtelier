export interface ProjectFileCreationTarget {
  type: 'single-file' | 'multi-file' | 'competitive-programming';
  files: Array<{ name: string }>;
}

export type ValidateNewProjectFileResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

export function validateNewProjectFile(
  project: ProjectFileCreationTarget | null | undefined,
  rawName: string
): ValidateNewProjectFileResult {
  if (!project) {
    return { ok: false, error: 'No active project.' };
  }
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name) {
    return { ok: false, error: 'File name cannot be empty.' };
  }
  if (project.type === 'single-file' && project.files.length >= 1) {
    return { ok: false, error: 'Single-file project allows only 1 file.' };
  }
  if (project.files.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: `File "${name}" already exists.` };
  }
  return { ok: true, name };
}
