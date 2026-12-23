const DEFAULT_PORT = '3004';
const DECIMAL_RADIX = 10;

/**
 * Maps validated environment variables into a typed NestJS configuration object
 * so downstream modules consume config through ConfigService instead of process.env.
 */
export default () => ({
  port: parseInt(process.env.PORT ?? DEFAULT_PORT, DECIMAL_RADIX),
  databaseUrl: process.env.DATABASE_URL,
  webOrigin: process.env.WEB_ORIGIN,
  authMode: process.env.AUTH_MODE,
  jwtIssuer: process.env.JWT_ISSUER,
  jwtAudience: process.env.JWT_AUDIENCE,
  identityJwksUrl: process.env.IDENTITY_JWKS_URL,
});
