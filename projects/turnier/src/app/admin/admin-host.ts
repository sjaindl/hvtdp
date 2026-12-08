import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

const ADMIN_PREFIX = 'spielplan-admin.';
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** The admin runs on spielplan-admin.hvtdpstainz.at; locally both parts run on the same host. */
export const isAdminHost = (hostname: string) =>
  hostname.startsWith(ADMIN_PREFIX) || LOCAL_HOSTS.includes(hostname);

/** Only the admin host: spielplan-admin.… (and not localhost, where `/` stays the public start page). */
export const isAdminOnlyHost = (hostname: string) => hostname.startsWith(ADMIN_PREFIX);

/**
 * Link to a page of the public site: on the admin host it points to spielplan.… (same app, other host), locally
 * it stays on the same host. `path` is the route without the hash, e.g. "/hallenturnier-2027/tabelle".
 */
export function publicUrl(
  location: Pick<Location, 'protocol' | 'host' | 'hostname'>,
  path: string
) {
  const host = isAdminOnlyHost(location.hostname)
    ? location.host.replace(ADMIN_PREFIX, 'spielplan.')
    : location.host;
  return `${location.protocol}//${host}/#${path}`;
}

/** The admin routes exist only on the admin host; elsewhere `/admin` leads to the start page. */
export const adminHostMatch: CanMatchFn = () =>
  isAdminHost(inject(DOCUMENT).location.hostname) || inject(Router).createUrlTree(['/']);
