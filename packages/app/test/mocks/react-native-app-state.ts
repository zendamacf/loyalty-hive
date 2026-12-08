import { mock } from "bun:test";

const appStateHandlers = new Map<string, (state: string) => void>();

export const removeAppStateListenerMock = mock(() => {});

export function clearAppStateMocks(): void {
  appStateHandlers.clear();
  appStateMock.currentState = "active";
  removeAppStateListenerMock.mockClear();
}

export function emitAppStateChange(state: string): void {
  appStateMock.currentState = state;
  const handler = appStateHandlers.get("change");
  handler?.(state);
}

export const appStateMock = {
  currentState: "active",
  addEventListener: (event: string, handler: (state: string) => void) => {
    appStateHandlers.set(event, handler);
    return { remove: removeAppStateListenerMock };
  },
};
