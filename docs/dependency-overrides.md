# Root `package.json` dependency overrides

Bun reads `overrides` only from the **repository root** `package.json` (not workspace packages). They force a single resolved version for transitive dependencies across the monorepo.

See [Bun overrides](https://bun.com/docs/pm/overrides).

## `react-native-worklets` → `0.13.3`

`react-native-actions-sheet` depends on `react-native-worklets@^0.7.1`, which can pull a Worklets version incompatible with **Reanimated 4** (peer requires a specific `0.x` line). Reanimated enforces this at Android Gradle build time, so the mismatch may not show up in lint or unit tests.

- Introduced in [#93](https://github.com/zendamacf/loyalty-hive/pull/93) (originally pinned `0.11.4`).
- Updated to `0.10.1` in [#105](https://github.com/zendamacf/loyalty-hive/pull/105) to match Expo SDK 57 bundled native modules and Reanimated `4.5.1`.
- Updated to `0.13.0` for Expo SDK 58 and Reanimated `4.7.1`.
- Updated to `0.13.3` with `expo` `58.1.5`. `expo` `58.1.4` is the first version that bundles `0.13.3`, so update both together.
- CI guard: `packages/app/scripts/check-native-deps.ts` (also run via `bun run doctor`).

## `@expo/log-box` → `58.0.16`

**TBC** — added in [#93](https://github.com/zendamacf/loyalty-hive/pull/93) when switching to Bun’s hoisted linker; no separate write-up of the original failure.

## `expo-constants` → `~58.0.13`

Pin one Expo SDK 58 version for `expo-constants` across the tree so transitive packages do not install a different patch (e.g. `expo` vs `expo-linking` / `expo-asset` ranges).

- Introduced at `57.0.18` in [#93](https://github.com/zendamacf/loyalty-hive/pull/93).
- Bumped with each Expo SDK alignment (57 → 58).

## Expo Umami transitive native modules

`@bitte-kaufen/expo-umami` (npm, `^0.4.0`) still declares `@react-native-async-storage/async-storage@^1.23` and `expo-localization@^17` as regular `dependencies`. Without overrides, Bun nests duplicate copies under `node_modules/@bitte-kaufen/expo-umami/node_modules/`, and **expo-doctor** fails its duplicate native-module check.

| Override | App version |
|----------|-------------|
| `@react-native-async-storage/async-storage` | `2.2.0` |
| `expo-localization` | `~58.0.5` |

The `expo-application` and `expo-device` overrides were removed with the 0.4.0 upgrade (its ranges are `*`). Remove the remaining two once expo-umami moves these to peer dependencies or widens the ranges.
