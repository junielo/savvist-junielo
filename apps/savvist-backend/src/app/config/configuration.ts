export default () => ({
  ...process.env,
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  port: parseInt(process.env['API_PORT'] ?? process.env['PORT'] ?? '3000', 10),
  mongodb: {
    uri: process.env['MONGODB_URI'] as string,
  },
  AGENT_MODEL: process.env['AGENT_MODEL'] ?? process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite',
  PRODUCT_SEARCH_MODEL: process.env['PRODUCT_SEARCH_MODEL'] ?? process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite',
  GEMINI_MODEL: process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite',
  JEV_MODEL: process.env['JEV_MODEL'] ?? 'jev-latest',
});
