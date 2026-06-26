import {
  buildProjectShareURL,
  createHttpKompleteFlowApiClient,
} from '@/api/client';

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: MockWebSocket[] = [];

  readonly url: string;
  readyState = MockWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  close = jest.fn(() => {
    if (this.readyState === MockWebSocket.CLOSED) {
      return;
    }
    this.readyState = MockWebSocket.CLOSING;
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  });

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  emitOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  emitMessage(data: string) {
    this.onmessage?.({ data });
  }

  emitError() {
    this.onerror?.();
  }

  emitClose() {
    if (this.readyState === MockWebSocket.CLOSED) {
      return;
    }
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }

  static reset() {
    MockWebSocket.instances = [];
  }
}

describe('createHttpKompleteFlowApiClient', () => {
  const originalFetch = global.fetch;
  const originalWebSocket = global.WebSocket;

  afterEach(() => {
    global.fetch = originalFetch;
    global.WebSocket = originalWebSocket;
    MockWebSocket.reset();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('bootstraps the session with one request', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          user: {
            id: 'usr_123',
            username: 'owner',
            email: 'owner@example.com',
          },
          companies: [
            {
              company: {
                id: 'org_123',
                name: 'Owner Co',
                slug: 'owner-co',
              },
              role: 'admin',
            },
          ],
          active_company_id: 'org_123',
          active_company_overview: {
            projects: [
              {
                id: 'prj_123',
                company_id: 'org_123',
                name: 'Launch',
                key_prefix: 'LCH',
                description: '',
              },
            ],
            reports: [
              {
                project_id: 'prj_123',
                project_name: 'Launch',
                item_count: 2,
                completion_pct: 50,
                overdue_count: 0,
                stage_counts: [],
              },
            ],
          },
          notification_preferences: {
            user_id: 'usr_123',
            email_enabled: true,
            invite_emails: true,
            assignment_emails: true,
            comment_emails: true,
            attachment_emails: true,
            project_digest_emails: false,
            updated_at: '2026-04-24T00:00:00.000Z',
          },
        }),
    });
    global.fetch = fetchMock as typeof fetch;
    const client = createHttpKompleteFlowApiClient({
      apiBaseUrl: 'http://example.test',
    });

    const bootstrap = await client.bootstrapSession('acc_test');

    expect(fetchMock).toHaveBeenCalledWith(
      'http://example.test/auth/bootstrap',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer acc_test',
        }),
      }),
    );
    expect(bootstrap.active_company_overview?.projects).toHaveLength(1);
    expect(bootstrap.notification_preferences.user_id).toBe('usr_123');
  });

  it('creates items without seeding the title into the description', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        JSON.stringify({
          id: 'itm_123',
          project_id: 'prj_123',
          key: 'MH-1',
          title: 'Fix a bug',
          description_json: '{"type":"doc","content":[]}',
          description_text: '',
          stage_id: 'stg_backlog',
          priority: 'medium',
          labels: [],
          blocked: false,
          blocked_reason: '',
          progress: 0,
        }),
    });
    global.fetch = fetchMock as typeof fetch;

    const client = createHttpKompleteFlowApiClient({ apiBaseUrl: 'http://example.test' });

    await client.createItem('acc_test', 'prj_123', 'Fix a bug');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(init.body as string)).toEqual({
      title: 'Fix a bug',
      priority: 'medium',
      labels: [],
    });
  });

  it('deletes items with the authenticated work item endpoint', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => '',
    });
    global.fetch = fetchMock as typeof fetch;

    const client = createHttpKompleteFlowApiClient({ apiBaseUrl: 'http://example.test' });

    await client.deleteItem('acc_test', 'prj_123', 'itm_123');

    expect(fetchMock).toHaveBeenCalledWith(
      'http://example.test/projects/prj_123/items/itm_123',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({
          Authorization: 'Bearer acc_test',
        }),
      }),
    );
  });

  it('uses the explicit share host for project share URLs', () => {
    expect(buildProjectShareURL('tok_project', 'http://192.168.20.9:3000')).toBe(
      'http://192.168.20.9:3000/shares/project/tok_project',
    );
  });

  it('reconnects project subscriptions after an unexpected close', async () => {
    jest.useFakeTimers();
    global.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    const listener = jest.fn();
    const client = createHttpKompleteFlowApiClient({
      apiBaseUrl: 'http://example.test',
      wsBaseUrl: 'ws://example.test',
    });

    const unsubscribe = client.subscribeProject(
      'prj_123',
      async () => 'acc_test',
      listener,
    );

    await Promise.resolve();
    expect(MockWebSocket.instances).toHaveLength(1);
    const firstSocket = MockWebSocket.instances[0]!;
    firstSocket.emitOpen();
    firstSocket.emitClose();

    jest.advanceTimersByTime(499);
    expect(MockWebSocket.instances).toHaveLength(1);

    jest.advanceTimersByTime(1);
    await Promise.resolve();
    expect(MockWebSocket.instances).toHaveLength(2);
    const secondSocket = MockWebSocket.instances[1]!;
    secondSocket.emitOpen();
    secondSocket.emitMessage(
      JSON.stringify({
        type: 'item.updated',
        project_id: 'prj_123',
        payload: { id: 'itm_123' },
      }),
    );

    expect(listener).toHaveBeenCalledWith({
      type: 'item.updated',
      project_id: 'prj_123',
      payload: { id: 'itm_123' },
    });

    unsubscribe();
    secondSocket.emitClose();
    jest.runOnlyPendingTimers();
    expect(MockWebSocket.instances).toHaveLength(2);
  });

  it('reconnects project subscriptions after a socket error', async () => {
    jest.useFakeTimers();
    global.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    const client = createHttpKompleteFlowApiClient({
      apiBaseUrl: 'http://example.test',
      wsBaseUrl: 'ws://example.test',
    });

    client.subscribeProject('prj_123', async () => 'acc_test', jest.fn());

    await Promise.resolve();
    expect(MockWebSocket.instances).toHaveLength(1);
    const firstSocket = MockWebSocket.instances[0]!;
    firstSocket.emitOpen();
    firstSocket.emitError();

    expect(firstSocket.close).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(500);
    await Promise.resolve();
    expect(MockWebSocket.instances).toHaveLength(2);
  });

  it('refreshes the auth token before reconnecting project subscriptions', async () => {
    jest.useFakeTimers();
    global.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    const getAccessToken = jest
      .fn<Promise<string | null>, []>()
      .mockResolvedValueOnce('acc_initial')
      .mockResolvedValueOnce('acc_refreshed');
    const client = createHttpKompleteFlowApiClient({
      apiBaseUrl: 'http://example.test',
      wsBaseUrl: 'ws://example.test',
    });

    client.subscribeProject('prj_123', getAccessToken, jest.fn());

    await Promise.resolve();
    expect(MockWebSocket.instances).toHaveLength(1);
    expect(MockWebSocket.instances[0]?.url).toContain('access_token=acc_initial');

    const firstSocket = MockWebSocket.instances[0]!;
    firstSocket.emitOpen();
    firstSocket.emitClose();

    jest.advanceTimersByTime(500);
    await Promise.resolve();

    expect(MockWebSocket.instances).toHaveLength(2);
    expect(MockWebSocket.instances[1]?.url).toContain('access_token=acc_refreshed');
    expect(getAccessToken).toHaveBeenCalledTimes(2);
  });
});
