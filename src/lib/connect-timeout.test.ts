import { act, renderHook } from '@testing-library/react';
import { ReadyState } from './constants';
import { Options } from './types';
import { useWebSocket } from './use-websocket';

const URL = 'ws://localhost:1234';
const NativeWebSocket = window.WebSocket;

/** A socket that opens and closes only when the test says so. */
class SilentWebSocket {
  static instances: SilentWebSocket[] = [];

  readyState: number = ReadyState.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  close = jest.fn(() => {
    this.readyState = ReadyState.CLOSING;
  });

  constructor(public url: string) {
    SilentWebSocket.instances.push(this);
  }

  open() {
    this.readyState = ReadyState.OPEN;
    this.onopen?.(new Event('open'));
  }

  reportClose() {
    this.readyState = ReadyState.CLOSED;
    this.onclose?.(new CloseEvent('close', { code: 1006 }));
  }
}

const sockets = SilentWebSocket.instances;

const advance = (ms: number) => act(async () => {
  await jest.advanceTimersByTimeAsync(ms);
});

const reconnecting: Options = {
  shouldReconnect: () => true,
  retryOnError: true,
  reconnectAttempts: Infinity,
  reconnectInterval: attempt => 1000 * 2 ** attempt,
};

beforeEach(() => {
  jest.useFakeTimers();
  sockets.length = 0;
  window.WebSocket = SilentWebSocket as unknown as typeof WebSocket;
});

afterEach(() => {
  jest.useRealTimers();
  window.WebSocket = NativeWebSocket;
});

test('a socket that does not open in 3 seconds is closed and reported as failed', async () => {
  const onError = jest.fn();
  const onClose = jest.fn();
  const { result } = renderHook(() => useWebSocket(URL, { onError, onClose }));

  await advance(2999);
  expect(result.current.readyState).toBe(ReadyState.CONNECTING);
  expect(sockets[0].close).not.toHaveBeenCalled();

  await advance(1);
  expect(result.current.readyState).toBe(ReadyState.CLOSED);
  expect(sockets[0].close).toHaveBeenCalledTimes(1);
  expect(onError).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onClose.mock.calls[0][0]).toMatchObject({ code: 1006, wasClean: false });

  // Nobody asked for a reconnect.
  await advance(60000);
  expect(sockets).toHaveLength(1);
});

test.each([false, true])('timed out sockets are replaced with growing pauses (share: %s)', async share => {
  renderHook(() => useWebSocket(URL, { ...reconnecting, share }));
  await advance(0);

  let created = 1;
  for (const pause of [1000, 2000, 4000]) {
    expect(sockets).toHaveLength(created);
    await advance(3000 + pause - 1);
    expect(sockets).toHaveLength(created);
    await advance(1);
    created++;
  }

  expect(sockets).toHaveLength(4);
});

test('every attempt after a timeout asks for a new url', async () => {
  let ticket = 0;
  const getUrl = jest.fn(async () => `${URL}?ticket=${++ticket}`);
  const { result } = renderHook(() => useWebSocket(getUrl, reconnecting));

  await advance(4000);
  expect(sockets.map(socket => socket.url)).toEqual([`${URL}?ticket=1`, `${URL}?ticket=2`]);

  act(() => sockets[1].open());
  expect(result.current.readyState).toBe(ReadyState.OPEN);
});

test.each([false, true])('a late close of a timed out socket does not touch the next one (share: %s)', async share => {
  const onClose = jest.fn();
  const { result } = renderHook(() => useWebSocket(URL, { ...reconnecting, onClose, share }));

  await advance(4000);
  act(() => sockets[1].open());
  act(() => sockets[0].reportClose());
  await advance(60000);

  expect(result.current.readyState).toBe(ReadyState.OPEN);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(sockets).toHaveLength(2);
});

test('an opened socket is left alone', async () => {
  const { result } = renderHook(() => useWebSocket(URL, reconnecting));

  await advance(2999);
  act(() => sockets[0].open());
  await advance(60000);

  expect(result.current.readyState).toBe(ReadyState.OPEN);
  expect(sockets[0].close).not.toHaveBeenCalled();
});

test('unmounting cancels the timeout and the reconnect after it', async () => {
  const onClose = jest.fn();
  const beforeTimeout = renderHook(() => useWebSocket(URL, { ...reconnecting, onClose }));
  await advance(1000);
  beforeTimeout.unmount();
  await advance(60000);
  expect(onClose).not.toHaveBeenCalled();
  expect(sockets).toHaveLength(1);

  const afterTimeout = renderHook(() => useWebSocket(URL, reconnecting));
  await advance(3500);
  afterTimeout.unmount();
  await advance(60000);
  expect(sockets).toHaveLength(2);
});

test('Options#connectTimeout changes the limit, and 0 turns it off', async () => {
  const custom = renderHook(() => useWebSocket(URL, { connectTimeout: 500 }));
  const disabled = renderHook(() => useWebSocket(URL, { connectTimeout: 0 }));

  await advance(500);
  expect(custom.result.current.readyState).toBe(ReadyState.CLOSED);

  await advance(600000);
  expect(disabled.result.current.readyState).toBe(ReadyState.CONNECTING);
});
