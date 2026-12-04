
/**
 * ============================================================
 * Image Role-Based Authorization Integration Tests
 * ------------------------------------------------------------
 * Tests real backend role-based access restrictions using
 * temporary database accounts and server-issued JWT tokens.
 *
 * No API responses are mocked.
 * No image files are created or modified.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("Image Role-Based Authorization Integration", () => {
  let regularAccount;
  let adminAccount;

  let regularToken;
  let adminToken;

  const moderationEndpoints = [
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
  ];

  function login(account) {
    return cy.request({
      method: "POST",
      url: "/api/login",
      body: {
        postIdentifier: account.username,
        postPassword: account.password,
      },
      log: false,
    }).then((response) => {
      expect(response.status).to.equal(200);

      expect(response.body.token)
        .to.be.a("string")
        .and.not.be.empty;

      return response.body.token;
    });
  }

  function authenticatedRequest(method, url, token) {
    return cy.request({
      method,
      url,
      headers: {
        Authorization: `Bearer ${token}`,
      },
      failOnStatusCode: false,
      log: false,
    });
  }

  // ============================================================
  // TEST ACCOUNT SETUP
  // ============================================================

  before(() => {
    cy.task(
      "createImageTestAccount",
      { userType: "user" },
      { log: false },
    ).then((account) => {
      regularAccount = account;

      return login(account);
    }).then((token) => {
      regularToken = token;
    });

    cy.task(
      "createImageTestAccount",
      { userType: "admin" },
      { log: false },
    ).then((account) => {
      adminAccount = account;

      return login(account);
    }).then((token) => {
      adminToken = token;
    });
  });

  // ============================================================
  // TEST ACCOUNT CLEANUP
  // ============================================================

  after(() => {
    const accounts = [
      regularAccount,
      adminAccount,
    ].filter(Boolean);

    // Attempt cleanup for both accounts before asserting results.
    const cleanupResults = [];

    accounts.forEach((account) => {
      cy.task("deleteImageTestAccount", {
        uid: account.uid,
      }).then((deletedCount) => {
        cleanupResults.push(deletedCount);
      });
    });

    cy.then(() => {
      cleanupResults.forEach((deletedCount) => {
        expect(deletedCount).to.equal(1);
      });
    });
  });

  // ============================================================
  // AUTHENTICATED USER IDENTIFICATION
  // ============================================================

  it("identifies an authenticated regular user correctly", () => {
    authenticatedRequest(
      "GET",
      "/api/auth/me",
      regularToken,
    ).then((response) => {
      expect(response.status).to.equal(200);

      expect(response.body.user).to.deep.equal({
        UID: regularAccount.uid,
        username: regularAccount.username,
        userType: "user",
      });
    });
  });

  it("identifies an authenticated administrator correctly", () => {
    authenticatedRequest(
      "GET",
      "/api/auth/me",
      adminToken,
    ).then((response) => {
      expect(response.status).to.equal(200);

      expect(response.body.user).to.deep.equal({
        UID: adminAccount.uid,
        username: adminAccount.username,
        userType: "admin",
      });
    });
  });

  // ============================================================
  // REGULAR USER RESTRICTIONS
  // ============================================================

  moderationEndpoints.forEach(({ method, url }) => {
    it(`rejects regular user access to ${method} ${url}`, () => {
      authenticatedRequest(
        method,
        url,
        regularToken,
      ).then((response) => {
        expect(response.status).to.equal(403);

        expect(response.body.error)
          .to.equal("Administrator access required.");
      });
    });
  });

  // ============================================================
  // ADMINISTRATOR ACCESS
  // ============================================================

  it("allows administrators to retrieve pending images", () => {
    authenticatedRequest(
      "GET",
      "/api/admin/images/pending",
      adminToken,
    ).then((response) => {
      expect(response.status).to.equal(200);

      expect(response.body.images)
        .to.be.an("array");

      expect(response.body.unavailableCount)
        .to.be.a("number")
        .and.be.at.least(0);
    });
  });

  // ============================================================
  // CORRECTLY SIGNED EXPIRED TOKENS
  // ============================================================

  describe("Expired authenticated sessions", () => {
    let expiredToken;

    before(() => {
      cy.task(
        "createExpiredImageTestToken",
        { uid: adminAccount.uid },
        { log: false },
      ).then((token) => {
        expiredToken = token;
      });
    });

    moderationEndpoints.forEach(({ method, url }) => {
      it(`rejects expired administrator tokens for ${method} ${url}`, () => {
        authenticatedRequest(
          method,
          url,
          expiredToken,
        ).then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });
      });
    });

    it("rejects expired tokens for image uploads", () => {
      authenticatedRequest(
        "POST",
        "/api/gallery/uploads",
        expiredToken,
      ).then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Invalid or expired session.");
      });
    });

    it("rejects expired tokens for authenticated user identification", () => {
      authenticatedRequest(
        "GET",
        "/api/auth/me",
        expiredToken,
      ).then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Invalid or expired session.");
      });
    });
  });
});
