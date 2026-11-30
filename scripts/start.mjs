// Preserve the existing standalone defaults; Docker supplies HOST=0.0.0.0.
process.env.HOST ||= '127.0.0.1'
process.env.PORT ||= '5366'
await import('../.output/server/index.mjs')
