import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache'

// Serve the pages Next.js pre-renders at build time straight from static assets.
// The docs pages use fumadocs-typescript, which reads source files from disk —
// that only works at build time, since Workers have no file system.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
})
