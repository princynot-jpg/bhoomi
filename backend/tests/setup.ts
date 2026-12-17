import { randomBytes } from "node:crypto";

process.env.NODE_ENV ??= "test";
process.env.PORT ??= "5000";
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/nlams-test";
process.env.JWT_ACCESS_SECRET ??= "a".repeat(64);
process.env.JWT_REFRESH_SECRET ??= "b".repeat(64);
process.env.JWT_ACCESS_EXPIRES_IN ??= "15m";
process.env.JWT_REFRESH_EXPIRES_IN ??= "7d";
process.env.CLIENT_URL ??= "http://localhost:3000";
process.env.CORS_ORIGINS ??= "http://localhost:3000";
process.env.BCRYPT_ROUNDS ??= "12";
process.env.MFA_ENCRYPTION_KEY ??= randomBytes(32).toString("hex");
