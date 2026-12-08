import { afterEach } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

// A real URL, so history.pushState and location work like in the browser.
GlobalRegistrator.register({ url: "http://localhost/admin/" });

// Vite sets this from `base` in vite.config.ts. Bun reads import.meta.env from process.env.
process.env.BASE_URL = "/admin/";

// Imported after the DOM exists: Testing Library reads `document` on load.
const { cleanup } = await import("@testing-library/react");
const { restoreFetch } = await import("./fetch-mock");

afterEach(() => {
  cleanup();
  restoreFetch();
  window.history.replaceState(null, "", "/admin/");
});
