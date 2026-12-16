export default () => ({
  ...process.env,
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  port: parseInt(process.env['PORT'] ?? process.env['API_PORT'] ?? '3000', 10),
  mongodb: {
    uri: process.env['MONGODB_URI'] as string,
  },
  auth: {
    jwtSecret: process.env['JWT_SECRET'] as string,
    jwtExpiresIn: process.env['JWT_EXPIRES_IN'] ?? '7d',
    appUrl: process.env['APP_URL'] ?? 'http://localhost:4200',
    emailVerificationTtlHours: parseInt(process.env['EMAIL_VERIFICATION_TTL_HOURS'] ?? '24', 10),
    passwordResetTtlMinutes: parseInt(process.env['PASSWORD_RESET_TTL_MINUTES'] ?? '60', 10),
  },
  mail: {
    host: process.env['SMTP_HOST'],
    port: process.env['SMTP_PORT'] ? parseInt(process.env['SMTP_PORT'], 10) : 587,
    secure: process.env['SMTP_SECURE'] === 'true',
    user: process.env['SMTP_USER'],
    pass: process.env['SMTP_PASS'],
    from: process.env['SMTP_FROM'] ?? 'Savvist <no-reply@savvist.local>',
  },
  AGENT_MODEL: process.env['AGENT_MODEL'] ?? process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite',
  PRODUCT_SEARCH_MODEL: process.env['PRODUCT_SEARCH_MODEL'] ?? process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite',
  GEMINI_MODEL: process.env['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite',
  JEV_MODEL: process.env['JEV_MODEL'] ?? 'jev-latest',
});
