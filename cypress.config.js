import { defineConfig } from "cypress";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import { loadEnvFile } from "node:process";

export default defineConfig({
  // ============================================================
  // E2E TESTING CONFIGURATION
  // ============================================================
  e2e: {
    setupNodeEvents(on, config) {
      // Establish a database connection when required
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

      // Database tasks for signup integration testing
      on("task", {
        // Verify that the account was stored correctly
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

        // Delete the account created by the integration test
        async deleteTestAccount({ email, username }) {
          // Prevent accidental deletion of non-test accounts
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
          } finally {
            await db.end();
          }
        },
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
      });

      return config;
    },
    

    // Base URL for E2E tests
    baseUrl: "http://localhost:3080",

    // Support file for E2E tests
    supportFile: "cypress/support/e2e.js",
  },

  // ============================================================
  // COMPONENT TESTING CONFIGURATION
  // ============================================================
  component: {
    devServer: {
      framework: "react",
      bundler: "vite",

      // Configure Vite inline
      viteConfig: {
        plugins: [react(), svgr(), tailwindcss()],
        resolve: {
          alias: {
            "@": path.resolve(process.cwd(), "src"),
          },
        },
      },
    },

    // Support file for component tests
    supportFile: "cypress/support/component.js",

    // Spec pattern for component tests
    specPattern: "cypress/component/**/*.cy.{js,jsx,ts,tsx}",

    setupNodeEvents(on, config) {
      // Component test setup can be added here if needed
    },
  },
});
