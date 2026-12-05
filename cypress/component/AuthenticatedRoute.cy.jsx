/**
 * ============================================================
 * AuthenticatedRoute Component Tests
 * ------------------------------------------------------------
 * Tests protected route access, authentication redirects,
 * invalid sessions, logout and automatic session expiration.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

import React from "react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AuthenticatedRoute from "../../src/Components/AuthenticatedRoute";
import "../../src/index.css";

describe("AuthenticatedRoute Component", () => {
  // ============================================================
  // SETUP
  // ============================================================

  beforeEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });
  });

  afterEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });
  });

  // ============================================================
  // HELPERS
  // ============================================================

  // Generate a simulated JWT for frontend authentication tests.
  function createToken(userType, expirationSeconds = 3600) {
    const now = Math.floor(Date.now() / 1000);

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    const header = encode({
      alg: "HS256",
      typ: "JWT",
    });

    const payload = encode({
      UID: 1,
      username: "ComponentTestUser",
      userType,
      iat: now,
      exp: now + expirationSeconds,
    });

    return `${header}.${payload}.test-signature`;
  }

  // Store a simulated authentication token.
  function authenticate(userType, expirationSeconds = 3600) {
    cy.window().then((win) => {
      const token = createToken(userType, expirationSeconds);

      win.sessionStorage.setItem("token", token);
    });
  }

  // Mount the protected route with a simulated login page.
  function mountProtectedRoute() {
    cy.mount(
      <MemoryRouter initialEntries={["/my-submissions"]}>
        <Routes>
          <Route
            path="/my-submissions"
            element={
              <AuthenticatedRoute>
                <div data-cy="protected-content">
                  Protected submission history
                </div>
              </AuthenticatedRoute>
            }
          />

          <Route
            path="/login"
            element={<div data-cy="login-page">Login Page</div>}
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  function verifyAccessGranted() {
    cy.get('[data-cy="protected-content"]').should("be.visible");

    cy.get('[data-cy="login-page"]').should("not.exist");
  }

  function verifyAccessDenied() {
    cy.get('[data-cy="login-page"]').should("be.visible");

    cy.get('[data-cy="protected-content"]').should("not.exist");
  }

  // ============================================================
  // ROUTE ACCESS
  // ============================================================

  // Test 1: Unauthenticated access.
  it("redirects unauthenticated visitors to the login page", () => {
    mountProtectedRoute();

    verifyAccessDenied();
  });

  // Test 2: Authenticated regular user.
  it("allows authenticated regular users to access protected content", () => {
    authenticate("user");

    mountProtectedRoute();

    verifyAccessGranted();
  });

  // Test 3: Authenticated administrator.
  it("allows authenticated administrators to access protected content", () => {
    authenticate("admin");

    mountProtectedRoute();

    verifyAccessGranted();
  });

  // ============================================================
  // INVALID AND EXPIRED SESSIONS
  // ============================================================

  // Test 4: Malformed authentication token.
  it("redirects visitors with malformed authentication tokens", () => {
    cy.window().then((win) => {
      win.sessionStorage.setItem("token", "invalid-authentication-token");
    });

    mountProtectedRoute();

    verifyAccessDenied();
  });

  // Test 5: Previously expired authentication token.
  it("redirects visitors with expired authentication tokens", () => {
    authenticate("user", -3600);

    mountProtectedRoute();

    verifyAccessDenied();
  });

  // ============================================================
  // AUTHENTICATION STATE CHANGES
  // ============================================================

  // Test 6: Logout while viewing protected content.
  it("redirects users who log out while viewing protected content", () => {
    authenticate("user");

    mountProtectedRoute();

    verifyAccessGranted();

    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");

      win.dispatchEvent(new win.Event("authChanged"));
    });

    verifyAccessDenied();
  });

  // Test 7: Automatic session expiration.
  it("redirects users when their session expires while viewing protected content", () => {
    const now = Date.now();

    cy.clock(now, ["Date", "setTimeout", "clearTimeout"]);

    cy.window().then((win) => {
      const header = btoa(
        JSON.stringify({
          alg: "HS256",
          typ: "JWT",
        }),
      ).replace(/=+$/, "");

      const payload = btoa(
        JSON.stringify({
          UID: 1,
          username: "ComponentTestUser",
          userType: "user",
          iat: Math.floor(now / 1000),
          exp: Math.floor(now / 1000) + 10,
        }),
      )
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      win.sessionStorage.setItem(
        "token",
        `${header}.${payload}.test-signature`,
      );
    });

    mountProtectedRoute();

    verifyAccessGranted();

    // The session should remain valid before expiration.
    cy.tick(5000);

    verifyAccessGranted();

    // Advance beyond the token's expiration timestamp.
    cy.tick(6000);

    verifyAccessDenied();
  });
});
