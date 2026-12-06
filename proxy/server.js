"use strict";

const { loadConfig } = require("./src/config");
const { createApp } = require("./src/app");

const config = loadConfig();
const app = createApp(config);

const server = app.listen(config.port, () => {
    console.log(`[DevFetch] v${config.version} listening on port ${config.port}`);

    if (!config.apiKey) {
        console.warn(
            "[DevFetch] DEVFETCH_API_KEY is not set: anyone who finds this " +
            "URL can use your proxy. Set it before deploying."
        );
    }
});

// Let in-flight requests finish when the host restarts or redeploys us.
function shutdown(signal) {
    console.log(`[DevFetch] ${signal} received, shutting down`);

    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
    console.error("[DevFetch] Unhandled rejection:", reason);
});
