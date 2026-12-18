import cron from 'cron';
import http from 'http';
import https from 'https';
import { config } from '../config/env.js';
import prisma from './db.js';

export function pingServer(apiUrl = config.apiUrl) {
    if (!apiUrl) return null;

    let parsedUrl;
    try {
        parsedUrl = new URL(apiUrl);
    } catch (e) {
        console.error('Invalid API URL for pingJob:', e.message);
        return null;
    }

    const client = parsedUrl.protocol === 'http:'
        ? http
        : parsedUrl.protocol === 'https:'
            ? https
            : null;

    if (!client) {
        console.error('Unsupported protocol for pingJob:', parsedUrl.protocol);
        return null;
    }

    const req = client.get(parsedUrl, { timeout: 10000 }, (res) => {
        res.resume();
        if (res.statusCode === 200) console.log("GET request sent successfully");
        else console.log("GET request failed", res.statusCode);
    });
    req.on("timeout", () => req.destroy(new Error("Ping request timed out")));
    req.on("error", (e) => console.error("Error while sending request", e));
    return req;
}

const pingJob = new cron.CronJob("*/14 * * * *", function () {
    pingServer();
});

// Run daily at midnight to auto-save locked attendances older than 48 hours
const attendanceAutoSaveJob = new cron.CronJob("0 0 * * *", async function () {
    try {
        const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
        const result = await prisma.attendance.updateMany({
            where: {
                isLocked: true,
                isSaved: false,
                lockedAt: { lt: fortyEightHoursAgo }
            },
            data: { isSaved: true }
        });
        if (result.count > 0) {
            console.log(`Auto-saved ${result.count} attendance records`);
        }
    } catch (e) {
        console.error("Error in attendanceAutoSaveJob", e);
    }
});

const cronJob = {
    start: () => {
        pingJob.start();
        attendanceAutoSaveJob.start();
    }
};

export default cronJob;