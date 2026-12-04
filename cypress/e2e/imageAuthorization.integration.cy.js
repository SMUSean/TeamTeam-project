
/**
 * ============================================================
 * Image Authorization Integration Tests
 * ------------------------------------------------------------
 * Tests authentication and authorization enforcement by the
 * actual backend.
 *
 * No API responses are mocked.
 * No database records or image files are created by these tests.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("Image Authorization Integration", () => {
  const protectedEndpoints = [
    {
      method: "GET",
      url: "/api/admin/images/pending",
    },
    {
      method: "GET",
      url: "/api/admin/images/999999999/preview",
    },
    {
      method: "POST",
      url: "/api/admin/images/999999999/approve",
    },
    {
      method: "POST",
      url: "/api/admin/images/999999999/reject",
    },
    {
      method: "POST",
      url: "/api/gallery/uploads",
    },
  ];

  function createFakeToken(expired = false) {
    const now = Math.floor(Date.now() / 1000);

    const header = {
      alg: "HS256",
      typ: "JWT",
    };

    const payload = {
      UID: 999999999,
      username: "FakeAdmin",
      userType: "admin",
      iat: now - 7200,
      exp: expired ? now - 3600 : now + 3600,
    };

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    return `${encode(header)}.${encode(payload)}.fakesignature`;
  }

  // ============================================================
  // MISSING AUTHENTICATION
  // ============================================================

  describe("Missing authentication", () => {
    protectedEndpoints.forEach(({ method, url }) => {
      it(`rejects unauthenticated ${method} ${url}`, () => {
        cy.request({
          method,
          url,
          failOnStatusCode: false,
        }).then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Authentication required.");
        });
      });
    });
  });

  // ============================================================
  // INVALID AUTHENTICATION
  // ============================================================

  describe("Invalid authentication", () => {
    protectedEndpoints.forEach(({ method, url }) => {
      it(`rejects invalid tokens for ${method} ${url}`, () => {
        cy.request({
          method,
          url,
          headers: {
            Authorization: "Bearer invalid-token",
          },
          failOnStatusCode: false,
        }).then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });
      });
    });
  });

  // ============================================================
  // FORGED ADMINISTRATOR TOKENS
  // ============================================================

  describe("Forged administrator tokens", () => {
    protectedEndpoints.forEach(({ method, url }) => {
      it(`rejects forged administrator tokens for ${method} ${url}`, () => {
        cy.request({
          method,
          url,
          headers: {
            Authorization: `Bearer ${createFakeToken()}`,
          },
          failOnStatusCode: false,
        }).then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });
      });
    });
  });

  // ============================================================
  // FORGED EXPIRED TOKENS
  // ============================================================

  describe("Forged expired tokens", () => {
    protectedEndpoints.forEach(({ method, url }) => {
      it(`rejects forged expired tokens for ${method} ${url}`, () => {
        cy.request({
          method,
          url,
          headers: {
            Authorization: `Bearer ${createFakeToken(true)}`,
          },
          failOnStatusCode: false,
        }).then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });
      });
    });
  });

  // ============================================================
  // MALFORMED AUTHORIZATION HEADERS
  // ============================================================

  describe("Malformed authorization headers", () => {
    it("rejects an authorization header without the Bearer scheme", () => {
      cy.request({
        method: "GET",
        url: "/api/admin/images/pending",
        headers: {
          Authorization: "invalid-token",
        },
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Authentication required.");
      });
    });

    it("rejects an empty Bearer token", () => {
      cy.request({
        method: "GET",
        url: "/api/admin/images/pending",
        headers: {
          Authorization: "Bearer",
        },
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Authentication required.");
      });
    });
  });

  // ============================================================
  // LEGACY UPLOAD ENDPOINT
  // ============================================================

  describe("Legacy upload endpoint", () => {
    it("rejects unauthenticated requests to the legacy upload endpoint", () => {
      cy.request({
        method: "POST",
        url: "http://localhost:5555/upload-image",
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Authentication required.");
      });
    });
  });
});
