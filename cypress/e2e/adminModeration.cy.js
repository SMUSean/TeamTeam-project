/**
 * @file adminModeration.cy.js
 * @description Cypress end-to-end tests for administrator access
 * control, navigation, authentication, and image moderation.
 * @author Lee Jonah
 */

describe("Administrator Access Control", () => {
  const pendingImages = [
    {
      id: 1,
      filename: "fern.png",
      username: "WoodlandUser",
      uploadDate: "2026-12-01T12:00:00",
      imageUrl: "/api/admin/images/1/preview",
    },
    {
      id: 2,
      filename: "heron.jpg",
      username: "NatureLover",
      uploadDate: "2026-12-02T12:00:00",
      imageUrl: "/api/admin/images/2/preview",
    },
    {
      id: 3,
      filename: "lake.jpg",
      username: "ForestWalker",
      uploadDate: "2026-12-03T12:00:00",
      imageUrl: "/api/admin/images/3/preview",
    },
  ];

  let images;

  beforeEach(() => {
    images = pendingImages.map((image) => ({ ...image }));

    // Simulate retrieval of pending images.
    cy.intercept("GET", "/api/admin/images/pending", (req) => {
      req.reply({
        statusCode: 200,
        body: {
          images,
          unavailableCount: 0,
        },
      });
    }).as("getPendingImages");

    // Simulate image preview responses.
    cy.intercept("GET", /\/api\/admin\/images\/\d+\/preview$/, {
      statusCode: 200,
      headers: {
        "content-type": "image/png",
      },
      fixture: "moderation-preview.png,null",
    }).as("getImagePreview");

    // Simulate successful image approval.
    cy.intercept("POST", /\/api\/admin\/images\/\d+\/approve$/, (req) => {
      const id = Number(req.url.split("/").at(-2));

      images = images.filter((image) => image.id !== id);

      req.reply({
        statusCode: 200,
        body: {
          message: "Image approved successfully.",
        },
      });
    }).as("approveImage");

    // Simulate successful image rejection.
    cy.intercept("POST", /\/api\/admin\/images\/\d+\/reject$/, (req) => {
      const id = Number(req.url.split("/").at(-2));

      images = images.filter((image) => image.id !== id);

      req.reply({
        statusCode: 200,
        body: {
          message: "Image rejected successfully.",
        },
      });
    }).as("rejectImage");
  });

  function createTestToken(userType, expired = false) {
    const now = Math.floor(Date.now() / 1000);

    const header = {
      alg: "HS256",
      typ: "JWT",
    };

    const payload = {
      userType,
      username: "CypressTestUser",
      UID: 99999,
      iat: now - 7200,
      exp: expired ? now - 3600 : now + 3600,
    };

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    return `${encode(header)}.${encode(payload)}.testsignature`;
  }

  function visitAs(path, userType, expired = false) {
    cy.visit(path, {
      onBeforeLoad(win) {
        win.sessionStorage.clear();

        if (userType) {
          win.sessionStorage.setItem(
            "token",
            createTestToken(userType, expired),
          );
        }
      },
    });
  }

  // Test 1: Unauthenticated navigation.
  it("hides the moderation link from unauthenticated users", () => {
    visitAs("/", null);

    cy.get('[data-cy="signed-in-user"]').should("not.exist");

    cy.get('[data-cy="image-moderation-link"]').should("not.exist");
  });

  // Test 2: Regular user navigation.
  it("hides the moderation link from regular users", () => {
    visitAs("/", "user");

    cy.get('[data-cy="signed-in-user"]').should("be.visible").click();

    cy.get('[data-cy="account-dropdown"]').should("be.visible");

    cy.get('[data-cy="image-moderation-link"]').should("not.exist");
  });

  // Test 3: Administrator navigation.
  it("displays the moderation link to administrators", () => {
    cy.viewport(1920, 1080);

    visitAs("/", "admin");

    cy.get('[data-cy="signed-in-user"]').should("be.visible").click();

    cy.get('[data-cy="account-dropdown"]').should("be.visible");

    cy.get('[data-cy="image-moderation-link"]').should("be.visible");
  });

  // Test 4: Navigation to the moderation page.
  it("allows administrators to navigate to the moderation page", () => {
    cy.viewport(1920, 1080);

    visitAs("/", "admin");

    cy.get('[data-cy="signed-in-user"]').should("be.visible").click();

    cy.get('[data-cy="image-moderation-link"]').should("be.visible").click();

    cy.location("pathname").should("eq", "/admin/moderation");

    cy.contains("h1", "Image Moderation").should("be.visible");

    cy.wait("@getPendingImages");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);
  });

  // Test 5: Unauthenticated direct access.
  it("redirects unauthenticated users attempting direct access", () => {
    visitAs("/admin/moderation", null);

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation").should("not.exist");

    cy.get("@getPendingImages.all").should("have.length", 0);
  });

  // Test 6: Regular user direct access.
  it("redirects regular users attempting direct access", () => {
    visitAs("/admin/moderation", "user");

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation").should("not.exist");

    cy.get("@getPendingImages.all").should("have.length", 0);
  });

  // Test 7: Administrator direct access.
  it("allows administrators to access the page directly", () => {
    visitAs("/admin/moderation", "admin");

    cy.location("pathname").should("eq", "/admin/moderation");

    cy.contains("h1", "Image Moderation").should("be.visible");

    cy.wait("@getPendingImages");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);
  });

  // Test 8: Loss of authentication.
  it("removes administrator access when authentication is lost", () => {
    visitAs("/admin/moderation", "admin");

    cy.contains("h1", "Image Moderation").should("be.visible");

    cy.wait("@getPendingImages");

    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");

      win.dispatchEvent(new win.Event("authChanged"));
    });

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation").should("not.exist");

    cy.get('[data-cy="signed-in-user"]').should("not.exist");

    cy.get('[data-cy="image-moderation-link"]').should("not.exist");
  });

  // Test 9: Expired authentication.
  it("denies access when an administrator token has expired", () => {
    visitAs("/admin/moderation", "admin", true);

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation").should("not.exist");

    cy.get('[data-cy="signed-in-user"]').should("not.exist");

    cy.get('[data-cy="image-moderation-link"]').should("not.exist");

    cy.get("@getPendingImages.all").should("have.length", 0);
  });

  // Test 10: Signed-in administrator username.
  it("displays the signed-in administrator username", () => {
    cy.viewport(1920, 1080);

    visitAs("/admin/moderation", "admin");

    cy.get('[data-cy="signed-in-user"]')
      .should("be.visible")
      .and("contain.text", "CypressTestUser");
  });

  // Test 11: Authentication headers.
  it("includes the administrator token in moderation requests", () => {
    visitAs("/admin/moderation", "admin");

    cy.window().then((win) => {
      const token = win.sessionStorage.getItem("token");

      expect(token).to.be.a("string").and.not.be.empty;

      cy.wait("@getPendingImages")
        .its("request.headers.authorization")
        .should("eq", `Bearer ${token}`);

      cy.wait("@getImagePreview")
        .its("request.headers.authorization")
        .should("eq", `Bearer ${token}`);
    });
  });

  // Test 12: Approval workflow.
  it("allows an administrator to approve a pending image", () => {
    visitAs("/admin/moderation", "admin");

    cy.wait("@getPendingImages");

    cy.get('[data-cy="pending-image-card"]')
      .should("have.length", 3)
      .first()
      .within(() => {
        cy.get('[data-cy="approve-image"]').click();
      });

    cy.wait("@approveImage").then((interception) => {
      expect(interception.request.url).to.include(
        "/api/admin/images/1/approve",
      );

      expect(interception.response.statusCode).to.equal(200);

      expect(interception.request.headers.authorization).to.match(/^Bearer .+/);
    });

    cy.get('[data-cy="pending-image-card"]').should("have.length", 2);

    cy.contains("h2", "Pending Images (2)").should("be.visible");

    cy.get('[role="status"]')
      .filter(":visible")
      .should("contain.text", "Image approved successfully.");
  });

  // Test 13: Rejection workflow.
  it("allows an administrator to reject a pending image", () => {
    visitAs("/admin/moderation", "admin");

    cy.wait("@getPendingImages");

    cy.get('[data-cy="pending-image-card"]')
      .should("have.length", 3)
      .first()
      .within(() => {
        cy.get('[data-cy="reject-image"]').click();
      });

    cy.get('[role="dialog"]').should("be.visible");

    cy.get('[data-cy="confirm-rejection"]').click();

    cy.wait("@rejectImage").then((interception) => {
      expect(interception.request.url).to.include("/api/admin/images/1/reject");

      expect(interception.response.statusCode).to.equal(200);

      expect(interception.request.headers.authorization).to.match(/^Bearer .+/);
    });

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 2);

    cy.contains("h2", "Pending Images (2)").should("be.visible");

    cy.get('[role="status"]')
      .filter(":visible")
      .should("contain.text", "Image rejected successfully.");
  });
});
