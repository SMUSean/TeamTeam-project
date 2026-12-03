/**
 * @file auth.js
 * @description Utility functions for user authentication, including login, logout, and session management.
 * @author Lee Jonah
 */

import { decodeJwt } from "jose";

export function getCurrentUser() {
  const token = sessionStorage.getItem("token");

  if (!token) {
    return null;
  }

  try {
    const payload = decodeJwt(token);

    // Treat expired or invalid sessions as logged out
    if (
      typeof payload.exp !== "number" ||
      payload.exp <= Date.now() / 1000
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function isAdmin() {
  return getCurrentUser()?.userType === "admin";
}