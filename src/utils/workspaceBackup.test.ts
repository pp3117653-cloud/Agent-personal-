import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkspaceBackup, parseWorkspaceBackupJson } from './workspaceBackup';

test('workspaceBackup', async (t) => {
  await t.test('builds a secret-free v1 backup and strips rendered image blobs', () => {
    const backup = buildWorkspaceBackup({
      tasks: [
        {
          id: 't1',
          title: 'Test Task',
          category: 'Design',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
          status: 'completed',
          messages: [],
          artifacts: [
            {
              id: 'a1',
              type: 'document',
              title: 'Note',
              filename: 'note.md',
              content: 'hello',
              meta: {},
              createdAt: '2026-01-01T00:00:00Z',
              taskId: 't1',
              taskTitle: 'Test Task',
              renderedImageUrl: 'data:image/png;base64,huge',
            },
          ],
        },
      ],
      memoryNotes: [],
      reminders: [],
      customScultaModels: [
        { id: 'm1', name: 'Bracket', code: 'box(10,10,5)', scene: false, savedAt: '2026-01-01' },
      ],
      browserBookmarks: [
        { id: 'b1', title: 'HN', url: 'https://news.ycombinator.com', savedAt: '2026-01-01' },
      ],
    });

    assert.equal(backup.schema, 'atelier-agent-backup');
    assert.equal(backup.version, 1);
    assert.equal(backup.tasks[0].artifacts[0].renderedImageUrl, undefined);
    const parsed = parseWorkspaceBackupJson(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.payload.tasks.length, 1);
      assert.equal(parsed.payload.customScultaModels?.length, 1);
      assert.equal(parsed.payload.browserBookmarks?.length, 1);
    }
  });

  await t.test('rejects invalid JSON and unsupported backup schemas', () => {
    assert.equal(parseWorkspaceBackupJson('{bad').ok, false);
    assert.equal(parseWorkspaceBackupJson(JSON.stringify({ schema: 'other', version: 1 })).ok, false);
    assert.equal(parseWorkspaceBackupJson('').ok, false);
  });
});
