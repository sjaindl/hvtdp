import { addressRefusal } from './import-service';

describe('addressRefusal', () => {
  it('allows https, and plain http only to this machine', () => {
    for (const url of [
      'https://parser.example/invoice-parser',
      'http://localhost:8000',
      'http://127.0.0.1:9',
      'http://[::1]:8000',
    ]) {
      expect(addressRefusal(url)).toBeNull();
    }
    for (const url of ['http://parser.example', 'http://192.168.1.5:8000', 'ftp://localhost']) {
      expect(addressRefusal(url)).toMatch(/https:\/\/ beginnen/);
    }
    expect(addressRefusal('kein link')).toBe('Die Adresse ist ungültig.');
  });
});
