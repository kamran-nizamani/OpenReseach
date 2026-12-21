import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4273/OpenReseach/";
export default defineConfig({
	testDir: "tests",
	testMatch: "**/*.spec.js",
	use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
	webServer: {
		command: "npm run preview -- --host 127.0.0.1 --port 4273 --strictPort",
		url: baseURL,
	},
});
