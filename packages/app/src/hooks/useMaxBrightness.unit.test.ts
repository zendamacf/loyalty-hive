import { beforeEach, describe, expect, it } from "bun:test";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import {
  getBrightnessAsyncMock,
  setBrightnessAsyncMock,
} from "../../test/mocks/expo-brightness";
import {
  clearAppStateMocks,
  emitAppStateChange,
} from "../../test/mocks/react-native-app-state";
import { useMaxBrightness } from "./useMaxBrightness";

describe("[Unit] useMaxBrightness", () => {
  beforeEach(() => {
    clearAppStateMocks();
    getBrightnessAsyncMock.mockImplementation(() => Promise.resolve(0.5));
    setBrightnessAsyncMock.mockClear();
  });

  it("brightens on focus and restores the level on unmount", async () => {
    const { unmount } = await renderHook(() => useMaxBrightness());
    await waitFor(() => expect(setBrightnessAsyncMock).toHaveBeenCalledWith(1));

    await unmount();

    expect(setBrightnessAsyncMock).toHaveBeenLastCalledWith(0.5);
  });

  it("restores the level in the background and brightens again on return", async () => {
    const { unmount } = await renderHook(() => useMaxBrightness());
    await waitFor(() => expect(setBrightnessAsyncMock).toHaveBeenCalledWith(1));

    await act(async () => emitAppStateChange("background"));
    expect(setBrightnessAsyncMock).toHaveBeenLastCalledWith(0.5);

    getBrightnessAsyncMock.mockImplementation(() => Promise.resolve(0.3));
    await act(async () => emitAppStateChange("active"));
    await waitFor(() =>
      expect(setBrightnessAsyncMock).toHaveBeenLastCalledWith(1),
    );

    await act(async () => emitAppStateChange("background"));
    expect(setBrightnessAsyncMock).toHaveBeenLastCalledWith(0.3);
    await unmount();
  });

  it("stays at the earlier level when the app leaves while the level is read", async () => {
    let resolveLevel: (level: number) => void = () => {};
    getBrightnessAsyncMock.mockImplementation(
      () =>
        new Promise<number>((resolve) => {
          resolveLevel = resolve;
        }),
    );
    const { unmount } = await renderHook(() => useMaxBrightness());

    await act(async () => emitAppStateChange("background"));
    await act(async () => resolveLevel(0.5));

    expect(setBrightnessAsyncMock).not.toHaveBeenCalled();
    await unmount();
  });
});
