export interface FirebaseConfigCheckInput {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

export type RestProbeOutcome = 'reachable' | 'not_found' | 'unreachable';

export function isValidFirebaseConfig(config: FirebaseConfigCheckInput | null | undefined): boolean {
  if (!config) return false;
  return Boolean(
    config.projectId &&
      config.projectId !== 'remixed-project-id' &&
      config.firestoreDatabaseId &&
      config.apiKey,
  );
}

export function buildFirestoreRestTestUrl(config: Required<FirebaseConfigCheckInput>): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/test/connection?key=${encodeURIComponent(config.apiKey)}`;
}

export function classifyFirestoreRestStatus(status: number): RestProbeOutcome {
  if (status === 404) return 'not_found';
  if (status === 200 || status === 401 || status === 403) return 'reachable';
  return 'unreachable';
}

export function isPermissionDeniedError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return msg.includes('missing or insufficient permissions') || msg.includes('permission-denied');
}
