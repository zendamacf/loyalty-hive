import { Hono } from "hono";
import { describeRoute, validator } from "hono-openapi";
import z from "zod";
import { APP_PLATFORM_HEADER } from "../common/client-headers.js";
import {
  appPlatformSchema,
  MINIMUM_APP_VERSIONS,
} from "../common/minimum-app-version.js";
import {
  errorResponse,
  jsonResponse,
  validationErrorResponse,
} from "../common/openapi-responses.js";
import { requireApiKey } from "../middleware/api-key.middleware.js";

const appVersionHeaderSchema = z.object({
  [APP_PLATFORM_HEADER]: appPlatformSchema,
});

const appVersionResponseSchema = z.object({
  platform: appPlatformSchema,
  minimumVersion: z.string(),
});

const app = new Hono().get(
  "/app-version",
  requireApiKey,
  describeRoute({
    description:
      "Minimum supported app version for the requesting mobile platform",
    security: [{ apiKeyAuth: [] }],
    responses: {
      200: jsonResponse("Successful response", appVersionResponseSchema),
      400: validationErrorResponse(),
      401: errorResponse("API key is required"),
      403: errorResponse("Invalid API key"),
    },
  }),
  validator("header", appVersionHeaderSchema),
  (c) => {
    const platform = c.req.valid("header")[APP_PLATFORM_HEADER];

    return c.json({
      platform,
      minimumVersion: MINIMUM_APP_VERSIONS[platform],
    });
  },
);

export default app;
