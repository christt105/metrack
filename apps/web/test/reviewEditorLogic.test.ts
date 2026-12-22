import { describe, expect, it } from 'vitest';
import { insertAtCaret } from '../src/logic/review/insertAtCaret';
import { imageFiles } from '../src/logic/review/imageFiles';
import { ReviewDrafts } from '../src/logic/review/ReviewDrafts';
import {
  replaceUploadMarker,
  stripUploadMarkers,
  uploadMarker,
  uploadMarkerIds,
} from '../src/logic/review/uploadMarker';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

describe('insertAtCaret', () => {
  it('puts each block in its own paragraph at the caret', () => {
    const result = insertAtCaret('Before after', 6, 6, ['A', 'B']);
    expect(result.text).toBe('Before\n\nA\n\nB\n\nafter');
    expect(result.text.slice(0, result.caret)).toBe('Before\n\nA\n\nB');
  });

  it('replaces the selection and adds no blank lines at the edges of the text', () => {
    expect(insertAtCaret('drop me', 0, 7, ['A']).text).toBe('A');
    expect(insertAtCaret('', 0, 0, ['A']).text).toBe('A');
    expect(insertAtCaret('Line\n', 5, 5, ['A']).text).toBe('Line\n\nA');
    expect(insertAtCaret('Line\n\nNext', 6, 6, ['A']).text).toBe('Line\n\nA\n\nNext');
  });

  it('clamps a caret outside the text', () => {
    expect(insertAtCaret('Text', 99, 120, ['A']).text).toBe('Text\n\nA');
  });
});

describe('upload markers', () => {
  it('finds, replaces and strips markers whatever their label says', () => {
    const text = `Intro\n\n${uploadMarker('a1', 'Uploading...')}\n\n${uploadMarker('b2', 'Failed')}\n\nEnd`;
    expect(uploadMarkerIds(text)).toEqual(['a1', 'b2']);
    const replaced = replaceUploadMarker(text, 'b2', '![](/api/images/x)');
    expect(replaced).toContain('![](/api/images/x)');
    expect(replaced).toContain('(upload:a1)');
    expect(replaceUploadMarker(text, 'zz', 'nothing')).toBe(text);
    expect(stripUploadMarkers(text)).toBe('Intro\n\nEnd');
  });

  it('keeps a label from closing the marker early', () => {
    expect(uploadMarker('c3', 'a ] b')).toBe('![a  b](upload:c3)');
  });
});

describe('imageFiles', () => {
  it('keeps only images', () => {
    const png = new File(['x'], 'a.png', { type: 'image/png' });
    const text = new File(['x'], 'a.txt', { type: 'text/plain' });
    expect(imageFiles([png, text])).toEqual([png]);
    expect(imageFiles(null)).toEqual([]);
  });
});

describe('ReviewDrafts', () => {
  it('keeps a draft without upload markers until it is cleared', () => {
    const drafts = new ReviewDrafts(memoryStorage(), () => new Date('2026-12-01T10:00:00Z'));
    drafts.write('k', `Long text\n\n${uploadMarker('a1', 'Uploading...')}`);
    expect(drafts.read('k')).toEqual({
      text: 'Long text\n\n',
      savedAt: '2026-12-01T10:00:00.000Z',
    });
    drafts.clear('k');
    expect(drafts.read('k')).toBeNull();
  });

  it('ignores broken entries and a storage that fails', () => {
    const storage = memoryStorage();
    storage.setItem('k', '{not json');
    expect(new ReviewDrafts(storage).read('k')).toBeNull();
    storage.setItem('k', JSON.stringify({ text: 3 }));
    expect(new ReviewDrafts(storage).read('k')).toBeNull();
    const failing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const drafts = new ReviewDrafts(failing);
    expect(() => drafts.write('k', 'x')).not.toThrow();
    expect(drafts.read('k')).toBeNull();
    expect(() => drafts.clear('k')).not.toThrow();
    expect(new ReviewDrafts(null).read('k')).toBeNull();
  });
});
