import { defineConfig } from "cypress";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import { loadEnvFile } from "node:process";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import fs from "node:fs/promises";

export default defineConfig({
  // ============================================================
  // E2E TESTING CONFIGURATION
  // ============================================================
  e2e: {
    setupNodeEvents(on, config) {
      // Track temporary image integration test accounts.
      const imageTestAccounts = new Map();
      const legacyImageTestFiles = new Set();

      // Establish a database connection when required.
      async function connectToDatabase() {
        loadEnvFile(path.resolve(process.cwd(), ".env"));

        return mysql.createConnection({
          host: process.env.DB_HOST,
          port: Number(process.env.DB_PORT || 3306),
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
        });
      }

      // Database tasks for integration testing.
      on("task", {
        // ======================================================
        // SIGNUP INTEGRATION TASKS
        // ======================================================

        async verifyTestAccount({ email, username, password }) {
          const db = await connectToDatabase();

          try {
            const [rows] = await db.execute(
              "SELECT * FROM Users WHERE Email = ? AND Uname = ?",
              [email, username],
            );

            if (rows.length !== 1) {
              return null;
            }

            const user = rows[0];

            return {
              firstName: user.Fname,
              lastName: user.Lname,
              email: user.Email,
              username: user.Uname,
              accountState: user.AccountState,
              passwordHashed: user.Password !== password,
              passwordMatches: await bcrypt.compare(password, user.Password),
            };
          } finally {
            await db.end();
          }
        },

        async deleteTestAccount({ email, username }) {
          const testUsernamePattern = /^CypressIT_\d+_[a-z0-9]{1,6}$/;

          const testEmailPattern = /^CypressIT_\d+_[a-z0-9]{1,6}@example\.com$/;

          if (
            !testUsernamePattern.test(username) ||
            !testEmailPattern.test(email)
          ) {
            throw new Error("Refusing to delete a non-test account.");
          }

          const db = await connectToDatabase();

          try {
            const [result] = await db.execute(
              "DELETE FROM Users WHERE Email = ? AND Uname = ?",
              [email, username],
            );

            return result.affectedRows;
          } finally {
            await db.end();
          }
        },

        // ======================================================
        // LOGIN INTEGRATION TASKS
        // ======================================================
        
        // Create a test account for login test
        async CreateTestAccount({ email, username, password }) {
          const db = await connectToDatabase();

          try {
            let [result] = await db.execute(
              "SELECT * FROM Users WHERE Email = ? OR Uname = ?",
              [email, username],
            );

            if (result.length !== 0) {
              return "Account with that information already exists";
            }

            let hashedPassword = await bcrypt.hash(password, 12)

            let [result2] = await db.execute(
              "INSERT INTO Users (Fname, Lname, Email, Uname, AccountState, Password) VALUES (test, test, ?, ?, user, ?)",
              [email, username, hashedPassword]
            );

            if(result2.length=1){
              return true;
            }
            else{
              return false;
            }
        async DeleteLoginTestAccount( email ) {
          const db = await connectToDatabase();

          try {
            let [result] = await db.execute(
              "SELECT * FROM Users WHERE Email = ?",
              [email],
            );

            if (result.length !== 1) {
              return "No account to delete";
            }

            let [result2] = await db.execute(
              "DELETE FROM Users WHERE Email = ?",
              [email]
            );

            if(result2.length=1){
              return true;
            }
            else{
              return false;
            }
          } finally {
            await db.end();
          }
        }
        
        // ======================================================
        // IMAGE INTEGRATION TASKS
        // ======================================================

        async createImageTestAccount({ userType }) {
          if (!["user", "admin"].includes(userType)) {
            throw new Error("Invalid test account role.");
          }

          const suffix = randomUUID().replace(/-/g, "").slice(0, 12);

          const username = `CypressImageIT_${suffix}`;
          const email = `${username}@example.com`;
          const password = `Test!Aa1${randomUUID()}`;

          const passwordHash = await bcrypt.hash(password, 12);

          const db = await connectToDatabase();

          try {
            const [result] = await db.execute(
              `INSERT INTO Users
                (Fname, Lname, Email, Uname, AccountState, Password)
               VALUES (?, ?, ?, ?, ?, ?)`,
              ["Cypress", "ImageTest", email, username, userType, passwordHash],
            );

            const account = {
              uid: result.insertId,
              username,
              email,
              password,
              userType,
            };

            imageTestAccounts.set(account.uid, account);

            return account;
          } finally {
            await db.end();
          }
        },

        async deleteImageTestAccount({ uid }) {
          const account = imageTestAccounts.get(uid);

          if (!account) {
            throw new Error(
              "Refusing to delete an account not created by this test run.",
            );
          }

          const db = await connectToDatabase();

          try {
            // Do not delete accounts that still own image records.
            const [images] = await db.execute(
              "SELECT COUNT(*) AS imageCount FROM Images WHERE Uid = ?",
              [uid],
            );

            if (Number(images[0].imageCount) !== 0) {
              throw new Error(
                "Cannot delete test account while image records remain.",
              );
            }

            const [result] = await db.execute(
              `DELETE FROM Users
               WHERE Uid = ? AND Uname = ? AND Email = ?`,
              [account.uid, account.username, account.email],
            );

            if (result.affectedRows === 1) {
              imageTestAccounts.delete(uid);
            }

            return result.affectedRows;
          } finally {
            await db.end();
          }
        },

        async createExpiredImageTestToken({ uid }) {
          const account = imageTestAccounts.get(uid);

          if (!account) {
            throw new Error("Cannot create a token for an untracked account.");
          }

          loadEnvFile(path.resolve(process.cwd(), ".env"));

          const secret = process.env.JWT_SECRET;

          if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
            throw new Error("JWT_SECRET is missing or too short.");
          }

          const now = Math.floor(Date.now() / 1000);

          return new SignJWT({
            UID: account.uid,
            username: account.username,
            userType: account.userType,
          })
            .setProtectedHeader({ alg: "HS256" })
            .setIssuedAt(now - 7200)
            .setExpirationTime(now - 3600)
            .sign(new TextEncoder().encode(secret));
        },

        async getImageTestRecords({ uid }) {
          if (!imageTestAccounts.has(uid)) {
            throw new Error("Account is not tracked by this test run.");
          }

          const db = await connectToDatabase();

          try {
            const [rows] = await db.execute(
              `SELECT Iid AS id,
              Uid AS uid,
              Status AS status,
              Filename AS filename
       FROM Images
       WHERE Uid = ?
       ORDER BY Iid`,
              [uid],
            );

            return rows;
          } finally {
            await db.end();
          }
        },

        async getImageTestFileState({ uid, filename }) {
          if (!imageTestAccounts.has(uid)) {
            throw new Error("Account is not tracked by this test run.");
          }

          const filenamePattern =
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png$/i;

          if (!filenamePattern.test(filename)) {
            throw new Error("Unexpected test image filename.");
          }

          const db = await connectToDatabase();

          try {
            const [rows] = await db.execute(
              "SELECT Iid FROM Images WHERE Uid = ? AND Filename = ?",
              [uid, filename],
            );

            if (rows.length !== 1) {
              throw new Error("Image ownership could not be verified.");
            }

            async function fileExists(directory) {
              try {
                const stats = await fs.lstat(
                  path.resolve(process.cwd(), "gallery", directory, filename),
                );

                return stats.isFile();
              } catch (error) {
                if (error.code === "ENOENT") {
                  return false;
                }

                throw error;
              }
            }

            return {
              approved: await fileExists("approved"),
              unapproved: await fileExists("unapproved"),
            };
          } finally {
            await db.end();
          }
        },

        async cleanupImageTestRecords({ uid }) {
          if (!imageTestAccounts.has(uid)) {
            throw new Error("Refusing to clean up an untracked account.");
          }

          const filenamePattern =
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png$/i;

          const db = await connectToDatabase();

          try {
            const [rows] = await db.execute(
              "SELECT Iid, Filename FROM Images WHERE Uid = ?",
              [uid],
            );

            // Validate every filename before deleting anything.
            for (const row of rows) {
              if (!filenamePattern.test(row.Filename || "")) {
                throw new Error("Unexpected filename. Cleanup stopped.");
              }
            }

            let deletedCount = 0;

            for (const row of rows) {
              for (const directory of ["approved", "unapproved"]) {
                const filePath = path.resolve(
                  process.cwd(),
                  "gallery",
                  directory,
                  row.Filename,
                );

                try {
                  await fs.unlink(filePath);
                } catch (error) {
                  if (error.code !== "ENOENT") {
                    throw error;
                  }
                }
              }

              const [result] = await db.execute(
                `DELETE FROM Images
         WHERE Iid = ? AND Uid = ? AND Filename = ?`,
                [row.Iid, uid, row.Filename],
              );

              deletedCount += result.affectedRows;
            }

            return deletedCount;
          } finally {
            await db.end();
          }
        },

        // ======================================================
        // LEGACY IMAGE REMOVAL INTEGRATION TASKS
        // ======================================================

        async createLegacyImageTestFile() {
          const filename = `cypress-legacy-${randomUUID()}.png`;

          const db = await connectToDatabase();

          try {
            const [rows] = await db.execute(
              "SELECT Iid FROM Images WHERE Filename = ?",
              [filename],
            );

            if (rows.length !== 0) {
              throw new Error(
                "Unexpected database record for legacy test image.",
              );
            }

            const fixturePath = path.resolve(
              process.cwd(),
              "cypress",
              "fixtures",
              "moderation-preview.png",
            );

            const destination = path.resolve(
              process.cwd(),
              "gallery",
              "approved",
              filename,
            );

            const contents = await fs.readFile(fixturePath);

            // Exclusive creation prevents overwriting existing files.
            await fs.writeFile(destination, contents, {
              flag: "wx",
            });

            legacyImageTestFiles.add(filename);

            return filename;
          } finally {
            await db.end();
          }
        },

        async getLegacyImageTestState({ filename }) {
          if (!legacyImageTestFiles.has(filename)) {
            throw new Error("Legacy image is not tracked by this test run.");
          }

          const db = await connectToDatabase();

          try {
            const [rows] = await db.execute(
              "SELECT Iid FROM Images WHERE Filename = ?",
              [filename],
            );

            let exists = false;

            try {
              const stats = await fs.lstat(
                path.resolve(process.cwd(), "gallery", "approved", filename),
              );

              exists = stats.isFile();
            } catch (error) {
              if (error.code !== "ENOENT") {
                throw error;
              }
            }

            return {
              exists,
              databaseRecords: rows.length,
            };
          } finally {
            await db.end();
          }
        },

        async cleanupLegacyImageTestFiles() {
          let deletedCount = 0;

          for (const filename of legacyImageTestFiles) {
            const filenamePattern =
              /^cypress-legacy-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.png$/i;

            if (!filenamePattern.test(filename)) {
              throw new Error("Unexpected legacy filename. Cleanup stopped.");
            }

            try {
              await fs.unlink(
                path.resolve(process.cwd(), "gallery", "approved", filename),
              );

              deletedCount++;
            } catch (error) {
              if (error.code !== "ENOENT") {
                throw error;
              }
            }

            legacyImageTestFiles.delete(filename);
          }

          return deletedCount;
        },
      });

      return config;
    },

    baseUrl: "http://localhost:3080",

    supportFile: "cypress/support/e2e.js",
  },

  // ============================================================
  // COMPONENT TESTING CONFIGURATION
  // ============================================================
  component: {
    devServer: {
      framework: "react",
      bundler: "vite",

      viteConfig: {
        plugins: [react(), svgr(), tailwindcss()],
        resolve: {
          alias: {
            "@": path.resolve(process.cwd(), "src"),
          },
        },
      },
    },

    supportFile: "cypress/support/component.js",

    specPattern: "cypress/component/**/*.cy.{js,jsx,ts,tsx}",

    setupNodeEvents(on, config) {
      // Component test setup can be added here if needed.
    },
  },
});
