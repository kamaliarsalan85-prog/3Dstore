import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreRestTestUrl,
  classifyFirestoreRestStatus,
  isPermissionDeniedError,
  isValidFirebaseConfig,
} from './firebaseConnection';

test('isValidFirebaseConfig rejects placeholder and incomplete configs', () => {
  assert.equal(isValidFirebaseConfig(null), false);
  assert.equal(isValidFirebaseConfig({ projectId: 'remixed-project-id', firestoreDatabaseId: 'db', apiKey: 'k' }), false);
  assert.equal(isValidFirebaseConfig({ projectId: 'p', firestoreDatabaseId: '', apiKey: 'k' }), false);
  assert.equal(isValidFirebaseConfig({ projectId: 'p', firestoreDatabaseId: 'db', apiKey: 'k' }), true);
});

test('classifyFirestoreRestStatus distinguishes reachable DB from missing DB and network failures', () => {
  assert.equal(classifyFirestoreRestStatus(200), 'reachable');
  assert.equal(classifyFirestoreRestStatus(403), 'reachable');
  assert.equal(classifyFirestoreRestStatus(404), 'not_found');
  assert.equal(classifyFirestoreRestStatus(503), 'unreachable');
});

test('buildFirestoreRestTestUrl formats project, database, and key correctly', () => {
  const url = buildFirestoreRestTestUrl({
    projectId: 'gen-lang-client-123',
    firestoreDatabaseId: 'ai-studio-abc',
    apiKey: 'AIzaTest',
  });
  assert.equal(
    url,
    'https://firestore.googleapis.com/v1/projects/gen-lang-client-123/databases/ai-studio-abc/documents/test/connection?key=AIzaTest',
  );
});

test('isPermissionDeniedError detects Firestore permission errors', () => {
  assert.equal(isPermissionDeniedError(new Error('Missing or insufficient permissions.')), true);
  assert.equal(isPermissionDeniedError(new Error('FirebaseError: [code=permission-denied]')), true);
  assert.equal(isPermissionDeniedError(new Error('Failed to get document because the client is offline.')), false);
});
