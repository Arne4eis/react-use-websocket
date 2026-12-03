import {
  DEFAULT_CONNECT_TIMEOUT_MS,
  ReadyState,
  WebSocketClosingCode,
  isEventSourceSupported,
} from "./constants";
import { WebSocketLike } from "./types";

// React Native has no Event and CloseEvent constructors.
const createErrorEvent = (): Event =>
  typeof Event === "function"
    ? new Event("error")
    : ({ type: "error" } as Event);

const createCloseEvent = (reason: string): CloseEvent => {
  const init = {
    code: WebSocketClosingCode.CLOSE_ABNORMAL_CLOSURE,
    reason,
    wasClean: false,
  };

  return typeof CloseEvent === "function"
    ? new CloseEvent("close", init)
    : ({ type: "close", ...init } as CloseEvent);
};

/**
 * Gives up on a socket that is still connecting after `timeout` ms.
 *
 * A handshake nobody answers reports neither an error nor a close, so without
 * a limit the socket stays in CONNECTING and no reconnect is ever scheduled.
 *
 * The socket is detached before it is closed, and its handlers are called
 * here, the way a failed connection calls them: an error, then a close with
 * 1006. Waiting for the browser to report them would mean relying on the very
 * socket that is stuck, and a late close could be taken for the close of the
 * connection that has replaced it.
 *
 * Returns a function that cancels the timeout. `onTimeout` is called before
 * the handlers.
 */
export const startConnectTimeout = (
  webSocketInstance: WebSocketLike,
  timeout: number = DEFAULT_CONNECT_TIMEOUT_MS,
  onTimeout?: () => void
): (() => void) => {
  // An EventSource reconnects on its own.
  if (isEventSourceSupported && webSocketInstance instanceof EventSource) {
    return () => {};
  }
  if (!(timeout > 0) || timeout === Infinity) return () => {};

  const socket = webSocketInstance as WebSocket;

  const timer = setTimeout(() => {
    if (socket.readyState !== ReadyState.CONNECTING) return;

    const { onerror, onclose } = socket;

    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    socket.close();

    onTimeout?.();
    onerror?.call(socket, createErrorEvent());
    onclose?.call(
      socket,
      createCloseEvent(`Connection timed out after ${timeout}ms`)
    );
  }, timeout);

  return () => clearTimeout(timer);
};
