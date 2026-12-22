# MultiPane — Browser Extension

This folder contains the extension source. The browser-loadable build output is in the repository-root `dist/` folder.

Click the MultiPane toolbar icon, then use **⚙ Config** to choose 2-5 website URLs. Empty slots are ignored. Type once in the shared white input bar and press Enter to submit to every visible panel.

Run tests from the repository root with `node tests/config.test.js && node tests/manifest.test.js && node tests/content.test.js && node tests/splitscreen.test.js`.
