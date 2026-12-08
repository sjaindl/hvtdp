import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '@hvtdp/environment';
import { provideTestDependencies } from '@hvtdp/testing';
import { fixtureSnapshot } from './testing/snapshot.fixture';
import { POLL_INTERVAL_MS, TournamentLiveService } from './tournament-live.service';

const LIVE_URL = `${environment.cmsUrl}/api/tournaments/hallenturnier-2027/live`;

/** Stand-in for the browser's EventSource that the tests drive by hand. */
class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];

  readyState = FakeEventSource.CONNECTING;
  closed = false;
  private listeners = new Map<string, ((event: MessageEvent) => void)[]>();

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  emit(type: string, data?: unknown) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(
        new MessageEvent(type, { data: data === undefined ? undefined : JSON.stringify(data) })
      );
    }
  }

  close() {
    this.closed = true;
    this.readyState = FakeEventSource.CLOSED;
  }
}

describe('TournamentLiveService', () => {
  let service: TournamentLiveService;
  let http: HttpTestingController;
  const original = globalThis.EventSource;

  beforeEach(() => {
    FakeEventSource.instances = [];
    globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;
    TestBed.configureTestingModule({ providers: provideTestDependencies() });
    service = TestBed.inject(TournamentLiveService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    service.close();
    vi.useRealTimers();
    globalThis.EventSource = original;
    http.verify();
  });

  /** Opens the tournament and answers the first load. */
  async function open(snapshot = fixtureSnapshot()) {
    service.open('hallenturnier-2027');
    expect(service.state()).toBe('loading');
    http.expectOne(LIVE_URL).flush(snapshot);
    await vi.waitFor(() => expect(service.state()).toBe('ready'));
  }

  it('loads the snapshot and then listens to the stream', async () => {
    await open();
    expect(service.view()?.tournament.name).toBe('Hallenturnier 2027');
    expect(FakeEventSource.instances.map((source) => source.url)).toEqual([
      `${environment.cmsUrl}/api/tournaments/hallenturnier-2027/stream`,
    ]);
    expect(service.connection()).toBe('push');
  });

  it('loads again when the stream announces a new version', async () => {
    await open();
    const source = FakeEventSource.instances[0];

    source.emit('update', { version: 3 });
    http.expectNone(LIVE_URL);

    source.emit('update', { version: 4 });
    const updated = fixtureSnapshot();
    updated.version = 4;
    updated.matches[1].homeScore = 2;
    http.expectOne(LIVE_URL).flush(updated);
    await vi.waitFor(() => expect(service.snapshot()?.version).toBe(4));
    expect(service.snapshot()?.matches[1].homeScore).toBe(2);
  });

  it('polls while the stream is broken and stops once it is back', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await open();
    const source = FakeEventSource.instances[0];

    source.emit('error');
    expect(service.connection()).toBe('polling');
    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectOne(LIVE_URL).flush(fixtureSnapshot());

    source.emit('open');
    expect(service.connection()).toBe('push');
    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectNone(LIVE_URL);
  });

  it('polls after a failed first load and connects once the server answers', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    service.open('hallenturnier-2027');
    http.expectOne(LIVE_URL).flush('down', { status: 503, statusText: 'Unavailable' });
    await vi.waitFor(() => expect(service.state()).toBe('error'));
    expect(service.connection()).toBe('polling');

    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectOne(LIVE_URL).flush(fixtureSnapshot());
    await vi.waitFor(() => expect(service.state()).toBe('ready'));
    expect(FakeEventSource.instances).toHaveLength(1);
    FakeEventSource.instances[0].emit('open');
    expect(service.connection()).toBe('push');
  });

  it('opens a new stream once the old one gave up', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await open();
    const source = FakeEventSource.instances[0];
    source.readyState = FakeEventSource.CLOSED;
    source.emit('error');
    expect(service.connection()).toBe('polling');

    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectOne(LIVE_URL).flush(fixtureSnapshot());
    await vi.waitFor(() => expect(FakeEventSource.instances).toHaveLength(2));
    FakeEventSource.instances[1].emit('open');
    expect(service.connection()).toBe('push');
    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectNone(LIVE_URL);
  });

  it('resolves a load requested during a running one only after a fresh load', async () => {
    await open();
    void service.load();
    const running = http.expectOne(LIVE_URL);
    let done = false;
    void service.load().then(() => (done = true));
    running.flush(fixtureSnapshot());
    const fresh = await vi.waitFor(() => http.expectOne(LIVE_URL));
    expect(done).toBe(false);
    fresh.flush(fixtureSnapshot());
    await vi.waitFor(() => expect(done).toBe(true));
  });

  it('loads no second time when the running load already brings the announced version', async () => {
    await open();
    const source = FakeEventSource.instances[0];
    void service.load();
    source.emit('update', { version: 4 });
    const updated = fixtureSnapshot();
    updated.version = 4;
    http.expectOne(LIVE_URL).flush(updated);
    await vi.waitFor(() => expect(service.snapshot()?.version).toBe(4));
    await Promise.resolve();
    http.expectNone(LIVE_URL);
  });

  it('keeps the load guard of the next tournament when the previous one answers late', async () => {
    service.open('alt');
    const late = http.expectOne(`${environment.cmsUrl}/api/tournaments/alt/live`);
    service.open('hallenturnier-2027');
    const current = http.expectOne(LIVE_URL);
    late.flush(fixtureSnapshot());
    await Promise.resolve();
    void service.load();
    http.expectNone(LIVE_URL);
    current.flush(fixtureSnapshot());
    await vi.waitFor(() => expect(service.state()).toBe('ready'));
    // The load requested meanwhile follows once the running one is done.
    await vi.waitFor(() => http.expectOne(LIVE_URL).flush(fixtureSnapshot()));
  });

  it('keeps the last data when a refresh fails', async () => {
    await open();
    FakeEventSource.instances[0].emit('update', { version: 9 });
    http.expectOne(LIVE_URL).flush('down', { status: 502, statusText: 'Bad Gateway' });
    await vi.waitFor(() => expect(service.state()).toBe('ready'));
    expect(service.snapshot()?.version).toBe(3);
  });

  it('reports an unknown tournament', async () => {
    service.open('hallenturnier-2027');
    http
      .expectOne(LIVE_URL)
      .flush(
        { error: { message: 'Turnier nicht gefunden.' } },
        { status: 404, statusText: 'Not Found' }
      );
    await vi.waitFor(() => expect(service.state()).toBe('not-found'));
    expect(FakeEventSource.instances).toEqual([]);
  });

  it('opens no stream for a finished tournament and closes it on leaving', async () => {
    await open(fixtureSnapshot({ status: 'finished' }));
    expect(FakeEventSource.instances).toEqual([]);
    expect(service.connection()).toBe('off');

    service.close();
    expect(service.snapshot()).toBeNull();
    expect(service.state()).toBe('idle');
  });

  it('closes the stream of the previous tournament when another one opens', async () => {
    await open();
    service.open('kleinfeldturnier');
    expect(FakeEventSource.instances[0].closed).toBe(true);
    http
      .expectOne(`${environment.cmsUrl}/api/tournaments/kleinfeldturnier/live`)
      .flush(fixtureSnapshot());
    await vi.waitFor(() => expect(FakeEventSource.instances.length).toBe(2));
  });
});
