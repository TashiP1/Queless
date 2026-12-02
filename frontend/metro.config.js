const path = require('node:path');
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { getDefaultConfig } = require('expo/metro-config');
const { assets } = require('../shared/catalog.json');

const config = getDefaultConfig(__dirname);
const workspaceRoot = path.resolve(__dirname, '..');
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules'), path.resolve(workspaceRoot, 'node_modules')];

const images = new Map(Object.values(assets).filter(file => file.endsWith('.png')).map(file => [file, path.join(__dirname, file)]));
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const fallback = enhanceMiddleware ? enhanceMiddleware(middleware, server) : middleware;

  // Known project images can be read without waiting for Metro's dependency graph.
  return async (req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.headers.range ||
      !/^\/assets(?:\/|\?|$)/.test(req.url ?? '')) return fallback(req, res, next);

    const url = new URL(req.url, 'http://localhost');
    const requestPath = url.searchParams.get('unstable_path') ?? url.pathname.slice('/assets/'.length);
    const file = images.get(requestPath.split('?')[0].replace(/^\.\//, ''));
    if (!file) return fallback(req, res, next);

    let bytes;
    try {
      bytes = await readFile(file);
    } catch {
      return fallback(req, res, next);
    }
    const etag = `"${createHash('sha256').update(bytes).digest('base64url')}"`;
    for (const header of ['Surrogate-Control', 'Pragma', 'Expires']) res.removeHeader(header);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('ETag', etag);
    res.setHeader('Content-Type', 'image/png');
    const tags = (req.headers['if-none-match'] ?? '').split(',').map(tag => tag.trim().replace(/^W\//, ''));
    if (tags.includes('*') || tags.includes(etag)) {
      res.statusCode = 304;
      return res.end();
    }
    res.setHeader('Content-Length', bytes.length);
    return res.end(req.method === 'HEAD' ? undefined : bytes);
  };
};

module.exports = config;
