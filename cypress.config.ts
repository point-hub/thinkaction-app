import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { defineConfig } from 'cypress';
import createBundler from '@bahmutov/cypress-esbuild-preprocessor';
import { addCucumberPreprocessorPlugin } from '@badeball/cypress-cucumber-preprocessor';
import { createEsbuildPlugin } from '@badeball/cypress-cucumber-preprocessor/esbuild';

const require = createRequire(import.meta.url);
const { beforeRunHook, afterRunHook } = require('cypress-mochawesome-reporter/lib');

const REPORT_DIR = 'reports/html';
const VIDEOS_DIR = 'cypress/videos';

function normalizeVideoContextPaths(reportDir: string, videosDir: string) {
  const reportVideosDir = path.join(reportDir, 'videos');
  fs.mkdirSync(reportVideosDir, { recursive: true });

  const copyMp4s = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        copyMp4s(fullPath);
      } else if (entry.name.endsWith('.mp4')) {
        fs.copyFileSync(fullPath, path.join(reportVideosDir, entry.name));
      }
    }
  };
  copyMp4s(videosDir);

  const jsonsDir = path.join(reportDir, '.jsons');
  if (!fs.existsSync(jsonsDir)) return;

  for (const file of fs.readdirSync(jsonsDir).filter(f => f.endsWith('.json'))) {
    const jsonPath = path.join(jsonsDir, file);
    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

    for (const result of data.results ?? []) {
      const specName = path.basename(result.file ?? '');
      const videoRelPath = `videos/${specName}.mp4`;
      const targetVideo = path.join(reportVideosDir, `${specName}.mp4`);
      if (!specName || !fs.existsSync(targetVideo)) continue;

      const patchTests = (suite: { tests?: Array<{ context?: string }>; suites?: unknown[] }) => {
        for (const test of suite.tests ?? []) {
          const parsed = test.context ? JSON.parse(test.context) : [];
          const items = Array.isArray(parsed) ? parsed : [parsed];
          const filtered = items.filter((item: { title?: string }) => {
            if (!item?.title) return true;
            if (item.title === 'Spec Video' || item.title === 'Spec video recording') return false;
            if (item.title.startsWith('cypress-mochawesome-reporter-videos-')) return false;
            return true;
          });
          filtered.push({ title: 'Spec Video', value: videoRelPath });
          test.context = JSON.stringify(filtered);
        }
        for (const child of (suite.suites ?? []) as Array<{ tests?: Array<{ context?: string }>; suites?: unknown[] }>) {
          patchTests(child);
        }
      };
      patchTests(result);
    }

    fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2));
  }
}

export default defineConfig({
  viewportWidth: 1280,
  viewportHeight: 720,
  video: true,
  videosFolder: VIDEOS_DIR,
  videoCompression: 32,
  screenshotsFolder: 'cypress/screenshots',
  expose: {
    API_BASE: process.env.API_BASE || 'http://127.0.0.1:4174/v1',
  },
  reporter: 'cypress-mochawesome-reporter',
  reporterOptions: {
    reportDir: REPORT_DIR,
    reportPageTitle: 'Cypress Test Report',
    embeddedScreenshots: true,
    inlineAssets: true,
  },
  e2e: {
    baseUrl: process.env.CYPRESS_BASE_URL || 'http://127.0.0.1:4173',
    specPattern: 'cypress/e2e/**/*.feature',
    supportFile: 'cypress/support/e2e.ts',
    defaultCommandTimeout: 15000,
    pageLoadTimeout: 30000,
    async setupNodeEvents(on, config) {
      await addCucumberPreprocessorPlugin(on, config);
      on(
        'file:preprocessor',
        createBundler({
          plugins: [createEsbuildPlugin(config)],
        }),
      );

      on('before:run', async (details) => {
        await beforeRunHook(details);
      });

      on('after:run', async () => {
        normalizeVideoContextPaths(REPORT_DIR, VIDEOS_DIR);
        await afterRunHook();
      });

      return config;
    },
  },
});
