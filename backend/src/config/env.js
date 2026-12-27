import dotenv from "dotenv";

// load .env file
dotenv.config();

// helper to throw error if a required variable is missing
function requireEnv(key, defaultValue) {
    const value = process.env[key] || defaultValue;
    if (value === undefined) {
        throw new Error(`Missing required environment variable: ${ key }`);
    }
    return value;
}

// export config object
// Enforces some default value exists for every env variable,
// if not requireEnv() throws an error

export const config = {
    port: requireEnv("PORT", "5000"),
    databaseUrl: requireEnv("DATABASE_URL"),
    directUrl: requireEnv("DIRECT_URL"),
    jwtSecret: requireEnv("JWT_SECRET"),
    jwtRefreshSecret: requireEnv("JWT_REFRESH_SECRET"),
    cloudinary: {
        cloudName: requireEnv("CLOUDINARY_CLOUD_NAME"),
        apiKey: requireEnv("CLOUDINARY_API_KEY"),
        apiSecret: requireEnv("CLOUDINARY_API_SECRET"),
    },
    nodeEnv: requireEnv("NODE_ENV", "development"),
    apiUrl: requireEnv("API_URL", "http://localhost:5000/api/health"),
    // Absolute web-app base used for links in emails (notification action URLs)
    frontendUrl: requireEnv("FRONTEND_URL", "https://app.schoolchakra.com"),
    vapid: {
        publicKey: requireEnv("VAPID_PUBLIC_KEY"),
        privateKey: requireEnv("VAPID_PRIVATE_KEY"),
        subject: requireEnv("VAPID_SUBJECT", "mailto:info@contact.kumarprakhar.online"),
    },
    errorReportingWebhookUrl: requireEnv("ERROR_REPORTING_WEBHOOK_URL", ""),
    errorReportingWebhookSecret: requireEnv("ERROR_REPORTING_WEBHOOK_SECRET", ""),
    appVersion: requireEnv("APP_VERSION", "1.0.0"),
    gitCommit: requireEnv("RENDER_GIT_COMMIT", "local-build"),
    databaseSslCa: process.env.DATABASE_SSL_CA || "",
    databaseSslRejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== "false",

    // Resend (Email Provider) — optional, only required when email channel is enabled
    resend: {
        apiKey: process.env.RESEND_API_KEY || "",
        fromAddress: process.env.RESEND_FROM_ADDRESS || "notifications@schoolchakra.com",
        fromName: process.env.RESEND_FROM_NAME || "SchoolChakra",
        replyTo: process.env.RESEND_REPLY_TO || "",
        webhookSecret: process.env.RESEND_WEBHOOK_SECRET || "",
    },

    // Inngest (Durable Workflow Orchestration) — optional, only required when Inngest is enabled
    inngest: {
        eventKey: process.env.INNGEST_EVENT_KEY || "",
        signingKey: process.env.INNGEST_SIGNING_KEY || "",
    },
};
