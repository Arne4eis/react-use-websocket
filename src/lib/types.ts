import { MutableRefObject } from "react";
import { ReadyState, WebSocketClosingCode } from "./constants";

export interface QueryParams {
  [key: string]: string | number;
}

export interface Options {
  fromSocketIO?: boolean;
  queryParams?: QueryParams;
  protocols?: string | string[];
  share?: boolean;
  onOpen?: (event: WebSocketEventMap["open"]) => void;
  onClose?: (event: WebSocketEventMap["close"]) => void;
  onMessage?: (event: WebSocketEventMap["message"]) => void;
  onError?: (event: WebSocketEventMap["error"]) => void;
  onReconnectStop?: (numAttempts: number) => void;
  shouldReconnect?: (event: WebSocketEventMap["close"]) => boolean;
  reconnectInterval?: number | ((lastAttemptNumber: number) => number);
  reconnectAttempts?: number;
  /**
   * How long a socket may stay in CONNECTING, in ms. After that it is closed
   * and handled as a failed connection: `onError`, `onClose` with 1006, and a
   * reconnect if the options ask for one. Defaults to 3000, 0 turns it off.
   * Does not cover the time a url function takes, nor an EventSource.
   */
  connectTimeout?: number;
  filter?: (message: WebSocketEventMap["message"]) => boolean;
  retryOnError?: boolean;
  eventSourceOptions?: EventSourceOnly;
  skipAssert?: boolean;
  heartbeat?: boolean | HeartbeatOptions;
  disableJson?: boolean;
  /**
   * Close code for the connections the hook closes itself: on unmount, when
   * `connect` turns false or the url changes. Defaults to 1000. Codes that
   * browsers do not accept in `close()` (anything but 1000 and 3000-4999)
   * fall back to 1000.
   */
  defaulClosingCode?: WebSocketClosingCode | number;
}

export type EventSourceOnly = Omit<Options, "eventSourceOptions"> &
  EventSourceInit;

export type HeartbeatOptions = {
  message?: "ping" | "pong" | string | (() => string);
  returnMessage?: "ping" | "pong" | string;
  timeout?: number;
  interval?: number;
};

export interface EventSourceEventHandlers {
  [eventName: string]: (message: EventSourceEventMap["message"]) => void;
}

export interface EventSourceOptions extends EventSourceOnly {
  events?: EventSourceEventHandlers;
}

export type ReadyStateState = {
  [url: string]: ReadyState;
};

export type WebSocketMessage =
  | string
  | ArrayBuffer
  | SharedArrayBuffer
  | Blob
  | ArrayBufferView;

export type SendMessage = (message: WebSocketMessage, keep?: boolean) => void;
export type SendJsonMessage = <T = unknown>(
  jsonMessage: T,
  keep?: boolean
) => void;

export type Subscriber<T = WebSocketEventMap["message"]> = {
  setLastMessage: (message: T) => void;
  setReadyState: (readyState: ReadyState) => void;
  optionsRef: MutableRefObject<Options>;
  reconnectCount: MutableRefObject<number>;
  lastMessageTime: MutableRefObject<number>;
  reconnect: MutableRefObject<() => void>;
};

export type WebSocketHook<
  T = unknown,
  P = WebSocketEventMap["message"] | null
> = {
  sendMessage: SendMessage;
  sendJsonMessage: SendJsonMessage;
  lastMessage: P;
  lastJsonMessage: T;
  readyState: ReadyState;
  getWebSocket: () => WebSocketLike | null;
};

export type EventSourceHook = Omit<
  WebSocketHook<EventSourceEventMap["message"]>,
  | "sendMessage"
  | "sendJsonMessage"
  | "lastMessage"
  | "lastJsonMessage"
  | "getWebSocket"
> & {
  lastEvent: EventSourceEventMap["message"] | null;
  getEventSource: () => WebSocketLike | null;
};

export type WebSocketLike = WebSocket | EventSource;
