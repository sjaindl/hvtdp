import { isAdminHost, isAdminOnlyHost, publicUrl } from './admin-host';

describe('admin host', () => {
  it('runs the admin on spielplan-admin and locally', () => {
    expect(isAdminHost('spielplan-admin.hvtdpstainz.at')).toBe(true);
    expect(isAdminHost('localhost')).toBe(true);
    expect(isAdminHost('spielplan.hvtdpstainz.at')).toBe(false);
    expect(isAdminOnlyHost('localhost')).toBe(false);
  });

  it('links to the public site from the admin host', () => {
    const admin = {
      protocol: 'https:',
      host: 'spielplan-admin.hvtdpstainz.at',
      hostname: 'spielplan-admin.hvtdpstainz.at',
    };
    expect(publicUrl(admin, '/hallenturnier-2027/auslosung')).toBe(
      'https://spielplan.hvtdpstainz.at/#/hallenturnier-2027/auslosung'
    );
    const local = { protocol: 'http:', host: 'localhost:4201', hostname: 'localhost' };
    expect(publicUrl(local, '/')).toBe('http://localhost:4201/#/');
  });
});
