/**
 * ============================================================
 *  Saint Margaret’s Bay Area Gallery Backend Server
 *  ------------------------------------------------------------
 *  Description:
 *  This Express.js server provides backend functionality for the
 *  Saint Margaret’s Bay Area Gallery web application. It handles
 *  image uploads, OTP-based email verification, contact form
 *  confirmation emails, and serves verified images for display.
 *
 *  Key Features:
 *   - Secure image uploads with file type and size validation
 *   - Temporary unapproved image storage before admin verification
 *   - OTP (One-Time Password) email verification using Nodemailer
 *   - Inquiry confirmation email system
 *   - Basic in-memory rate limiting per IP address
 *   - Static file serving for approved images and frontend build
 *
 *  Tech Stack:
 *   - Node.js + Express.js
 *   - Nodemailer (email service)
 *   - Multer (file uploads)
 *   - CORS & Body-Parser middleware
 *
 *  Directory Structure:
 *   - /gallery/approved     → Verified images (served via /api/gallery/approved endpoint)
 *   - /gallery/unapproved   → Pending images awaiting verification
 *   - /dist                 → Frontend build output served by Express
 *
 *  Environment Notes:
 *   - Replace hardcoded credentials with environment variables
 *     in production (e.g., Gmail auth password).
 *   - OTPs are stored in-memory and cleared upon verification.
 *     Use a database or cache (e.g., Redis) for production-grade apps.
 *
 *  Authors:
 *   @author Mohammad Zaid Khan
 *   @author Samson Mate (A00476626)
 *   @author Lee Jonah
 *
 *  Last Updated: Dec 2026
 * ============================================================
 */

const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const nodemailer = require("nodemailer");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { randomUUID } = require("node:crypto");

const app = express();
const PORT = 5555;

//Mysql info
const DBHOST = process.env.DB_HOST;
const DBNAME = process.env.DB_NAME;
const DBPASSWORD = process.env.DB_PASSWORD;
const DBUSERNAME = process.env.DB_USER;

const mysql = require("mysql2/promise");
const bcrypt = require("bcrypt");

const db = mysql.createPool({
  host: DBHOST,
  database: DBNAME,
  user: DBUSERNAME,
  password: DBPASSWORD,
  port: Number(process.env.DB_PORT || 3306),
});

async function testDatabaseConnection() {
  try {
    const [rows] = await db.query("SHOW TABLES");
    console.log("Database connection successful!");
    console.log(rows);
  } catch (error) {
    console.error("Database connection failed:", error.message);
  }
}

testDatabaseConnection();

// JWT signing secret (configured in .env)
const jwtSecret = process.env.JWT_SECRET;

app.use(bodyParser.json());
app.use(cors());

// ==== Authentication and authorization middleware ====
async function requireAuth(req, res, next) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get("Authorization") || "");
  if (!match) {
    return res.status(401).json({ error: "Authentication required." });
  }

  if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32) {
    console.error("JWT_SECRET is missing or too short.");
    return res.status(500).json({ error: "Authentication unavailable." });
  }

  let payload;
  try {
    const { jwtVerify } = await import("jose");
    ({ payload } = await jwtVerify(
      match[1],
      new TextEncoder().encode(jwtSecret),
      {
        algorithms: ["HS256"],
        requiredClaims: ["exp", "UID"],
      },
    ));
    if (!Number.isSafeInteger(payload.UID) || payload.UID <= 0) {
      return res.status(401).json({ error: "Invalid session." });
    }
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired session." });
  }

  try {
    const [rows] = await db.execute(
      "SELECT Uid, Uname, AccountState FROM Users WHERE Uid = ?",
      [payload.UID],
    );
    if (
      rows.length !== 1 ||
      !["user", "admin"].includes(rows[0].AccountState)
    ) {
      return res.status(401).json({ error: "Account unavailable." });
    }
    req.user = {
      UID: rows[0].Uid,
      username: rows[0].Uname,
      userType: rows[0].AccountState,
    };
  } catch (error) {
    console.error("Authentication database lookup failed:", error.code);
    return res.status(500).json({ error: "Authentication unavailable." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required." });
  }
  if (req.user.userType !== "admin") {
    return res.status(403).json({ error: "Administrator access required." });
  }
  next();
}

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.set("Cache-Control", "no-store").json({ user: req.user });
});

// Temporary endpoint for testing administrator authorization.
app.get("/api/admin/check", requireAuth, requireAdmin, (req, res) => {
  res
    .set("Cache-Control", "no-store")
    .json({ message: "Administrator access granted." });
});

// ==== Paths ====
const approvedPath = path.join(__dirname, "gallery", "approved");
const unapprovedPath = path.join(__dirname, "gallery", "unapproved");

fs.mkdirSync(approvedPath, { recursive: true });
fs.mkdirSync(unapprovedPath, { recursive: true });

// ==== Multer Storage ====
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, unapprovedPath),
  filename: (req, file, cb) =>
    cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});

// Allow only common image mime types/extensions
const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024, files: 100, parts: 100 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const isImageMime = file.mimetype.startsWith("image/");
    if (!isImageMime || !allowedExtensions.has(ext)) {
      return cb(
        new Error("Only image files are allowed (.jpg, .jpeg, .png, .webp)"),
      );
    }
    cb(null, true);
  },
});

// Simple in-memory rate limit per IP: max 20 uploads per 10 minutes
const uploadAttemptsByIp = new Map();
function checkRateLimit(req, res) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxAttempts = 20;
  const ip = req.ip || req.connection?.remoteAddress || "unknown";
  const attempts = uploadAttemptsByIp.get(ip) || [];
  const recent = attempts.filter((t) => now - t < windowMs);
  if (recent.length >= maxAttempts) {
    res
      .status(429)
      .json({ error: "Too many uploads. Please try again later." });
    return false;
  }
  recent.push(now);
  uploadAttemptsByIp.set(ip, recent);
  return true;
}

// ==== In-memory store for OTPs ====
let otpStore = {};

// ==== Email Configuration ====
const transporter = nodemailer.createTransport({
  service: "Gmail",
  auth: {
    user: "saintmargaretsbayarea@gmail.com",
    pass: process.env.GMAIL_APP_PASSWORD,
  },
});

// ==== OTP Generation ====
const generateOtp = () =>
  Math.floor(100000 + Math.random() * 900000).toString();

/**
 * ==== API ROUTES ====
 */
// ==== Account Registration ====
app.post("/api/auth/signup", async (req, res) => {
  const { firstName, lastName, email, username, password } = req.body || {};

  // Validate required fields
  const fields = [firstName, lastName, email, username, password];

  if (fields.some((field) => typeof field !== "string" || !field.trim())) {
    return res.status(400).json({
      error: "All fields are required.",
    });
  }

  // Validate field lengths
  if (
    firstName.length > 20 ||
    lastName.length > 20 ||
    email.length > 50 ||
    username.length > 50
  ) {
    return res.status(400).json({
      error: "One or more fields exceed the maximum allowed length.",
    });
  }

  // Validate email format
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      error: "Invalid email address.",
    });
  }

  // Validate password complexity
  if (
    password.length < 8 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9\s]/.test(password)
  ) {
    return res.status(400).json({
      error: "Password does not meet the security requirements.",
    });
  }

  // Prevent bcrypt password truncation
  if (Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({
      error: "Password is too long.",
    });
  }

  try {
    // Hash the password before storing it
    const hashedPassword = await bcrypt.hash(password, 12);

    // Insert the new user into the database
    await db.execute(
      `INSERT INTO Users
      (Fname, Lname, Email, Uname, AccountState, Password)
      VALUES (?, ?, ?, ?, ?, ?)`,
      [
        firstName.trim(),
        lastName.trim(),
        email.trim(),
        username.trim(),
        "user",
        hashedPassword,
      ],
    );

    return res.status(201).json({
      message: "Account created successfully.",
    });
  } catch (error) {
    // Handle duplicate usernames or email addresses
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        error: "Username or email address is already in use.",
      });
    }

    console.error("Account registration failed:", error.code);

    return res.status(500).json({
      error: "Account registration failed. Please try again.",
    });
  }
});

// ==== Send OTP ====
app.post("/send-otp", (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "Email is required" });

  const otp = generateOtp();
  otpStore[email] = otp;

  const mailOptions = {
    from: "saintmargaretsbayarea@gmail.com",
    to: email,
    subject: "Your OTP for Verification",
    text: `Your OTP is ${otp}. It will expire in 10 minutes.`,
  };

  transporter.sendMail(mailOptions, (err) => {
    if (err) {
      console.error("Failed to send OTP email:", err);
      return res
        .status(500)
        .json({ error: "Failed to send OTP. Please try again." });
    }
    console.log("OTP sent to:", email);
    res.status(200).json({ message: "OTP sent successfully" });
  });
});

// ==== Verify OTP ====
app.post("/verify-otp", (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp)
    return res.status(400).json({ error: "Email and OTP are required" });

  if (otpStore[email] === otp) {
    delete otpStore[email];
    return res.status(200).json({ message: "OTP verified successfully" });
  }

  res.status(400).json({ error: "Invalid or expired OTP" });
});

// ==== Send Confirmation Email ====
app.post("/send-confirmation", (req, res) => {
  const { email, fullName, inquiryType, message } = req.body;

  if (!email || !fullName || !inquiryType || !message) {
    return res
      .status(400)
      .json({ error: "All fields are required to send confirmation email" });
  }

  const mailOptions = {
    from: "saintmargaretsbayarea@gmail.com",
    to: email,
    subject: "Confirmation of Your Inquiry",
    text:
      `Hello ${fullName},\n\n` +
      `Thank you for reaching out to us with your inquiry. Here are the details:\n\n` +
      `Inquiry Type: ${inquiryType}\nMessage: ${message}\n\n` +
      `We will get back to you as soon as possible.\n\n` +
      `Best regards,\nThe Support Team`,
  };

  transporter.sendMail(mailOptions, (err) => {
    if (err) {
      console.error("Failed to send confirmation email:", err);
      return res
        .status(500)
        .json({ error: "Failed to send confirmation email" });
    }
    console.log("Confirmation email sent to:", email);
    res.status(200).json({ message: "Confirmation email sent successfully" });
  });
});

// ==== Authenticated image uploads ====
async function cleanupUploadedFiles(files) {
  for (const file of files || []) {
    try {
      await fs.promises.unlink(file.path);
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error("Upload cleanup failed:", error.code);
      }
    }
  }
}

async function handleUpload(req, res) {
  const files = req.files || [];
  if (!files.length) {
    return res.status(400).json({ error: "No files uploaded" });
  }
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  if (totalSize > 100 * 1024 * 1024) {
    await cleanupUploadedFiles(files);
    return res.status(400).json({ error: "Total upload exceeds 100MB limit" });
  }

  let connection;
  let committing = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    for (const file of files) {
      await connection.execute(
        "INSERT INTO Images (Uid, Status, Filename) VALUES (?, ?, ?)",
        [req.user.UID, "pending", file.filename],
      );
    }
    committing = true;
    await connection.commit();
  } catch (error) {
    let rolledBack = !connection;
    if (connection) {
      try {
        await connection.rollback();
        rolledBack = true;
      } catch (rollbackError) {
        console.error("Upload rollback failed:", rollbackError.code);
        connection.destroy();
        connection = null;
      }
    }
    // A failed commit may have succeeded remotely; preserve files for reconciliation.
    if (!committing && rolledBack) await cleanupUploadedFiles(files);
    console.error("Image registration failed:", error.code);
    return res
      .status(500)
      .json({ error: "Image submission could not be confirmed." });
  } finally {
    if (connection) connection.release();
  }
  return res.status(200).json({
    message: `Successfully uploaded ${files.length} image(s)! They will be visible for everyone once verified by site administrators.`,
    files: files.map((file) => file.filename),
  });
}

function parseImageUpload(req, res, next) {
  upload.array("images")(req, res, async (error) => {
    if (error) {
      await cleanupUploadedFiles(req.files);
      return res
        .status(400)
        .json({ error: "Invalid image upload or upload limit exceeded." });
    }
    next();
  });
}

// Both routes require authentication before Multer writes files.
app.post(
  ["/api/gallery/uploads", "/upload-image"],
  requireAuth,
  (req, res, next) => {
    if (!checkRateLimit(req, res)) return;
    next();
  },
  parseImageUpload,
  handleUpload,
);

// ==== Administrator image moderation ====
// Only filenames generated by the authenticated upload handler are eligible.
function moderationFilename(name) {
  return (
    typeof name === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i.test(
      name,
    )
  );
}
async function localPendingFile(name) {
  if (!moderationFilename(name)) return false;
  try {
    return (await fs.promises.lstat(path.join(unapprovedPath, name))).isFile();
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
function moderationId(req) {
  return /^\d+$/.test(req.params.id) &&
    Number.isSafeInteger(Number(req.params.id)) &&
    Number(req.params.id) > 0
    ? Number(req.params.id)
    : null;
}
app.get(
  "/api/admin/images/pending",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const [rows] = await db.execute(
        `SELECT i.Iid AS id, i.Filename AS filename, u.Uname AS username, i.UploadDate AS uploadDate
      FROM Images i JOIN Users u ON i.Uid = u.Uid WHERE i.Status = ? ORDER BY i.UploadDate, i.Iid`,
        ["pending"],
      );
      const images = [];
      let unavailableCount = 0;
      for (const row of rows) {
        if (await localPendingFile(row.filename))
          images.push({
            ...row,
            imageUrl: `/api/admin/images/${row.id}/preview`,
          });
        else unavailableCount++;
      }
      res.set("Cache-Control", "no-store").json({ images, unavailableCount });
    } catch (error) {
      console.error("Pending images lookup failed:", error.code);
      res.status(500).json({ error: "Could not retrieve pending images." });
    }
  },
);
app.get(
  "/api/admin/images/:id/preview",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    const id = moderationId(req);
    if (!id) return res.status(400).json({ error: "Invalid image ID." });
    try {
      const [rows] = await db.execute(
        "SELECT Filename FROM Images WHERE Iid = ? AND Status = ?",
        [id, "pending"],
      );
      if (!rows.length || !(await localPendingFile(rows[0].Filename)))
        return res.status(404).json({ error: "Pending image unavailable." });
      res
        .set("Cache-Control", "no-store")
        .set("X-Content-Type-Options", "nosniff");
      res.sendFile(path.join(unapprovedPath, rows[0].Filename), (error) => {
        if (error && !res.headersSent)
          res
            .status(error.status === 404 ? 404 : 500)
            .json({ error: "Image unavailable." });
        else if (error) res.destroy();
      });
    } catch (error) {
      res.status(500).json({ error: "Could not retrieve image." });
    }
  },
);
async function moderateImage(req, res, approve) {
  const id = moderationId(req);
  if (!id) return res.status(400).json({ error: "Invalid image ID." });
  let connection,
    source,
    destination,
    moved = false,
    committing = false,
    committed = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT Filename, Status FROM Images WHERE Iid = ? FOR UPDATE",
      [id],
    );
    if (
      !rows.length ||
      rows[0].Status !== "pending" ||
      !(await localPendingFile(rows[0].Filename))
    ) {
      await connection.rollback();
      return res
        .status(409)
        .json({
          error: "Image is no longer pending or is unavailable on this server.",
        });
    }
    source = path.join(unapprovedPath, rows[0].Filename);
    // Stage rejection privately until the database commit succeeds.
    destination = approve
      ? path.join(approvedPath, rows[0].Filename)
      : path.join(unapprovedPath, `.rejected-${randomUUID()}.tmp`);
    // Exclusive hard link avoids overwriting an existing file.
    await fs.promises.link(source, destination);
    moved = true;
    await connection.execute("UPDATE Images SET Status = ? WHERE Iid = ?", [
      approve ? "approved" : "rejected",
      id,
    ]);
    committing = true;
    await connection.commit();
    committed = true;
    await fs.promises.unlink(source);
    if (!approve) await fs.promises.unlink(destination);
    return res.json({
      message: approve
        ? "Image approved successfully."
        : "Image rejected successfully.",
    });
  } catch (error) {
    let rolledBack = false;
    if (connection && !committed) {
      try {
        await connection.rollback();
        rolledBack = true;
      } catch (rollbackError) {
        connection.destroy();
        connection = null;
      }
    }
    if (moved && !committing && rolledBack) {
      try {
        await fs.promises.unlink(destination);
      } catch (cleanupError) {
        console.error("Moderation cleanup failed:", cleanupError.code);
      }
    }
    console.error("Moderation failed:", id, error.code);
    return res
      .status(500)
      .json({
        error:
          "Moderation could not be fully confirmed. Refresh before retrying.",
      });
  } finally {
    if (connection) connection.release();
  }
}
app.post(
  "/api/admin/images/:id/approve",
  requireAuth,
  requireAdmin,
  (req, res) => moderateImage(req, res, true),
);
app.post(
  "/api/admin/images/:id/reject",
  requireAuth,
  requireAdmin,
  (req, res) => moderateImage(req, res, false),
);

// ==== Administrator removal of approved gallery images ====
app.delete(
  "/api/admin/images/approved/:filename",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    const filename = req.params.filename;
    // Accept original gallery names as well as UUID-based upload names.
    // Reject path separators, control characters and Windows special names/streams.
    if (
      typeof filename !== "string" ||
      !filename ||
      filename.startsWith(".") ||
      /[\\/:*?"<>|\x00-\x1f\x7f]/.test(filename) ||
      !allowedExtensions.has(path.extname(filename).toLowerCase())
    ) {
      return res.status(400).json({ error: "Invalid image filename." });
    }

    let connection, source, staged;
    let moved = false,
      committing = false,
      committed = false;
    try {
      connection = await db.getConnection();
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        "SELECT Iid, Filename, Status FROM Images WHERE Filename = ? FOR UPDATE",
        [filename],
      );
      if (
        rows.length &&
        (rows[0].Filename !== filename || rows[0].Status !== "approved")
      ) {
        await connection.rollback();
        return res
          .status(409)
          .json({ error: "Image is no longer approved or is unavailable." });
      }

      // Match an actual directory entry exactly, including case; exclude symlinks.
      const entries = await fs.promises.readdir(approvedPath, {
        withFileTypes: true,
      });
      if (!entries.some((entry) => entry.name === filename && entry.isFile())) {
        await connection.rollback();
        return res.status(404).json({ error: "Approved image unavailable." });
      }
      source = path.join(approvedPath, filename);
      staged = path.join(unapprovedPath, `.removed-${randomUUID()}.tmp`);
      // Move out of public storage before committing the database change.
      await fs.promises.rename(source, staged);
      moved = true;
      if (rows.length) {
        await connection.execute("UPDATE Images SET Status = ? WHERE Iid = ?", [
          "removed",
          rows[0].Iid,
        ]);
      }
      committing = true;
      await connection.commit();
      committed = true;
      await fs.promises.unlink(staged);
      return res.json({ message: "Image removed successfully." });
    } catch (error) {
      let rolledBack = false;
      if (connection && !committed) {
        try {
          await connection.rollback();
          rolledBack = true;
        } catch (rollbackError) {
          connection.destroy();
          connection = null;
        }
      }
      // Restore only after a confirmed rollback before a commit was attempted.
      // An uncertain commit leaves the staged file private for reconciliation.
      if (moved && !committing && rolledBack) {
        try {
          await fs.promises.link(staged, source);
          await fs.promises.unlink(staged);
        } catch (restoreError) {
          console.error(
            "Removal restore failed:",
            filename,
            staged,
            restoreError.code,
          );
        }
      }
      console.error("Image removal failed:", filename, staged, error.code);
      return res
        .status(500)
        .json({
          error:
            "Image removal could not be fully confirmed. Refresh before retrying.",
        });
    } finally {
      if (connection) connection.release();
    }
  },
);

// ==== User image submissions ====

// Determine whether a submission has an available local image.
async function submissionImagePath(filename, status) {
  if (!moderationFilename(filename)) return null;

  let directory;

  if (status === "pending") {
    directory = unapprovedPath;
  } else if (status === "approved") {
    directory = approvedPath;
  } else {
    return null;
  }

  const filePath = path.join(directory, filename);

  try {
    const stats = await fs.promises.lstat(filePath);
    return stats.isFile() ? filePath : null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// Retrieve submissions belonging to the authenticated user.
app.get("/api/gallery/my-submissions", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT
          Iid AS id,
          Filename AS filename,
          Status AS status,
          UploadDate AS uploadDate
        FROM Images
        WHERE Uid = ?
        ORDER BY UploadDate DESC, Iid DESC`,
      [req.user.UID],
    );

    const submissions = [];

    for (const row of rows) {
      const filePath = await submissionImagePath(row.filename, row.status);

      submissions.push({
        ...row,
        imageUrl: filePath
          ? `/api/gallery/my-submissions/${row.id}/preview`
          : null,
      });
    }

    res.set("Cache-Control", "no-store").json({
      submissions,
    });
  } catch (error) {
    console.error("User submissions lookup failed:", error.code);

    res.status(500).json({
      error: "Could not retrieve your submissions.",
    });
  }
});

// Retrieve an image preview after verifying ownership.
app.get(
  "/api/gallery/my-submissions/:id/preview",
  requireAuth,
  async (req, res) => {
    const id = moderationId(req);

    if (!id) {
      return res.status(400).json({
        error: "Invalid image ID.",
      });
    }

    try {
      const [rows] = await db.execute(
        `SELECT Filename, Status
        FROM Images
        WHERE Iid = ? AND Uid = ?`,
        [id, req.user.UID],
      );

      if (!rows.length) {
        return res.status(404).json({
          error: "Submission unavailable.",
        });
      }

      const filePath = await submissionImagePath(
        rows[0].Filename,
        rows[0].Status,
      );

      if (!filePath) {
        return res.status(404).json({
          error: "Image unavailable.",
        });
      }

      res
        .set("Cache-Control", "no-store")
        .set("X-Content-Type-Options", "nosniff");

      res.sendFile(filePath, (error) => {
        if (error && !res.headersSent) {
          res
            .status(error.status === 404 ? 404 : 500)
            .json({ error: "Image unavailable." });
        } else if (error) {
          res.destroy();
        }
      });
    } catch (error) {
      console.error("Submission preview failed:", error.code);

      res.status(500).json({
        error: "Could not retrieve image.",
      });
    }
  },
);

// Return approved image URLs and public uploader usernames.
app.get("/api/gallery/approved", async (req, res) => {
  try {
    const files = await fs.promises.readdir(approvedPath, {
      withFileTypes: true,
    });
    const [rows] = await db.execute(
      `SELECT i.Filename AS filename, i.Status AS status, u.Uname AS username
       FROM Images i LEFT JOIN Users u ON i.Uid = u.Uid
       WHERE i.Filename IS NOT NULL`,
    );
    const records = new Map(rows.map((row) => [row.filename, row]));
    const images = files
      .filter(
        (file) =>
          file.isFile() &&
          allowedExtensions.has(path.extname(file.name).toLowerCase()),
      )
      .filter(
        (file) =>
          !records.has(file.name) ||
          records.get(file.name).status === "approved",
      )
      .map((file) => ({
        imageUrl: `/api/gallery/approved/${encodeURIComponent(file.name)}`,
        username: records.get(file.name)?.username ?? null,
      }));
    res.set("Cache-Control", "no-store").json({ images });
  } catch (error) {
    console.error("Approved gallery lookup failed:", error.code);
    res.status(500).json({ error: "Could not retrieve verified images." });
  }
});

// ==== Serve verified images as static files through API endpoint ====
app.use("/api/gallery/approved", express.static(approvedPath));
// Return 404 for missing approved images instead of serving the React application.
app.use("/api/gallery/approved", (req, res) => {
  res.status(404).json({ error: "Approved image unavailable." });
});

// ==== Serve Frontend and catch-all for SPA ====
const clientBuildPath = path.join(__dirname, "dist");
app.use(express.static(clientBuildPath));
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(clientBuildPath, "index.html"));
});

// Handles log in requests
app.post("/api/login", async (req, res) => {
  const { postIdentifier, postPassword } = req.body || {};

  if (
    typeof postIdentifier !== "string" ||
    !postIdentifier.trim() ||
    typeof postPassword !== "string" ||
    !postPassword ||
    Buffer.byteLength(postPassword, "utf8") > 72
  ) {
    return res
      .status(400)
      .json({ error: "Valid identifier and password are required." });
  }

  try {
    const [result] = await db.execute(
      "SELECT * FROM Users WHERE Uname = ? OR Email = ?",
      [postIdentifier.trim(), postIdentifier.trim()],
    );

    if (result.length !== 1) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const user = result[0];
    if (await bcrypt.compare(postPassword, user.Password)) {
      const { SignJWT } = await import("jose");
      if (!jwtSecret || Buffer.byteLength(jwtSecret, "utf8") < 32) {
        throw new Error("JWT_SECRET must contain at least 32 bytes.");
      }
      const jwt = await new SignJWT({
        userType: user.AccountState,
        username: user.Uname,
        UID: user.Uid,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(new TextEncoder().encode(jwtSecret));

      return res.status(200).json({ message: "Login successful.", token: jwt });
    } else {
      return res.status(401).json({ error: "Invalid credentials." });
    }
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ error: "An error occurred during login." });
  }
});

// ==== Start Server ====
app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});
