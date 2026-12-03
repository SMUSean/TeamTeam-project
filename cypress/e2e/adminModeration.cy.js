/**
 * @file adminModeration.cy.js
 * @description Cypress end-to-end tests for the AdminModeration page, focusing on access control and navigation for different user types (unauthenticated, regular users, and administrators).
 * @author Lee Jonah
 */
describe("Administrator Access Control", () => {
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
            createTestToken(userType, expired)
          );
        }
      },
    });
  }

  it("hides the moderation link from unauthenticated users", () => {
    visitAs("/", null);

    cy.contains("nav span", "Image Moderation")
      .should("not.exist");
  });

  it("hides the moderation link from regular users", () => {
    visitAs("/", "user");

    cy.contains("nav span", "Image Moderation")
      .should("not.exist");
  });

  it("displays the moderation link to administrators", () => {
    cy.viewport(1920, 1080);

    visitAs("/", "admin");

    cy.contains("nav span", "Image Moderation")
      .should("be.visible");
  });

  it("allows administrators to navigate to the moderation page", () => {
    cy.viewport(1920, 1080);

    visitAs("/", "admin");

    cy.contains("nav span", "Image Moderation")
      .should("be.visible")
      .click();

    cy.location("pathname")
      .should("eq", "/admin/moderation");

    cy.contains("h1", "Image Moderation")
      .should("be.visible");
  });

  it("redirects unauthenticated users attempting direct access", () => {
    visitAs("/admin/moderation", null);

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation")
      .should("not.exist");
  });

  it("redirects regular users attempting direct access", () => {
    visitAs("/admin/moderation", "user");

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation")
      .should("not.exist");
  });

  it("allows administrators to access the page directly", () => {
    visitAs("/admin/moderation", "admin");

    cy.location("pathname")
      .should("eq", "/admin/moderation");

    cy.contains("h1", "Image Moderation")
      .should("be.visible");

    cy.get('[data-cy="pending-image-card"]')
      .should("have.length", 3);
  });

  it("removes administrator access when authentication is lost", () => {
    visitAs("/admin/moderation", "admin");

    cy.contains("h1", "Image Moderation")
      .should("be.visible");

    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");

      win.dispatchEvent(new win.Event("authChanged"));
    });

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation")
      .should("not.exist");

    cy.contains("nav span", "Image Moderation")
      .should("not.exist");
  });

  it("denies access when an administrator token has expired", () => {
    visitAs("/admin/moderation", "admin", true);

    cy.location("pathname").should("eq", "/");

    cy.contains("h1", "Image Moderation")
      .should("not.exist");

    cy.contains("nav span", "Image Moderation")
      .should("not.exist");
  });
});
