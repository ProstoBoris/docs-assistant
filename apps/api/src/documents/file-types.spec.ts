import { detectContentType } from './file-types.js';

describe('detectContentType', () => {
  const pdf = Buffer.from('%PDF-1.7\n...');
  const text = Buffer.from('Some notes');

  it('accepts supported extensions in any letter case', () => {
    expect(detectContentType('report.PDF', pdf)).toBe('application/pdf');
    expect(detectContentType('notes.txt', text)).toBe('text/plain');
    expect(detectContentType('README.md', text)).toBe('text/markdown');
  });

  it('rejects unsupported extensions', () => {
    expect(detectContentType('setup.exe', text)).toBeNull();
    expect(detectContentType('no-extension', text)).toBeNull();
  });

  it('rejects a file that is called .pdf but is not a PDF', () => {
    expect(detectContentType('fake.pdf', text)).toBeNull();
  });
});
