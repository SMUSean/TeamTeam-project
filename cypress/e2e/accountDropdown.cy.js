/**
 * ============================================================
 * Account Dropdown E2E Tests
 * ------------------------------------------------------------
 * Tests account navigation, dropdown interactions, role-based
 * options, responsive behaviour and logout functionality.
 *
 * Authentication is simulated to avoid modifying the database.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("Account Dropdown", () => {
  const accountButton = '[data-cy="signed-in-user"]';
  const accountDropdown = '[data-cy="account-dropdown"]';
  const submissionsLink = '[data-cy="my-submissions-link"]';
  const moderationLink = '[data-cy="image-moderation-link"]';
  const logoutButton = '[data-cy="account-logout"]';

  const loginLink = 'a[aria-label="Log in"]';
  const signupLink = 'a[aria-label="Sign up"]';

  // ============================================================
  // SETUP
  // ============================================================

  beforeEach(() => {
    cy.viewport(1920, 1080);

    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 200,
      body: {
        images: [],
      },
    }).as("getApprovedImages");
  });

  // ============================================================
  // HELPERS
  // ============================================================

  function createTestToken(userType) {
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
      exp: now + 3600,
    };

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    return `${encode(header)}.${encode(payload)}.testsignature`;
  }

  function visitAs(userType = null) {
    cy.visit("/", {
      onBeforeLoad(win) {
        win.sessionStorage.clear();

        if (userType) {
          win.sessionStorage.setItem("token", createTestToken(userType));
        }
      },
    });
  }

  function openDropdown() {
    cy.get(accountButton).should("be.visible").click();

    verifyDropdownOpen();
  }

  function verifyDropdownOpen() {
    cy.get(accountDropdown).should("be.visible");

    cy.get(accountButton).should("have.attr", "aria-expanded", "true");
  }

  function verifyDropdownClosed() {
    cy.get(accountDropdown).should("not.exist");

    cy.get(accountButton).should("have.attr", "aria-expanded", "false");
  }

  // ============================================================
  // AUTHENTICATION STATE
  // ============================================================

  // Test 1: Unauthenticated navigation controls.
  it("displays login and signup controls to unauthenticated visitors", () => {
    visitAs();

    cy.get(loginLink).should("be.visible");

    cy.get(signupLink).should("be.visible");

    cy.get(accountButton).should("not.exist");

    cy.get(accountDropdown).should("not.exist");

    cy.get(submissionsLink).should("not.exist");

    cy.get(moderationLink).should("not.exist");

    cy.get(logoutButton).should("not.exist");
  });

  // Test 2: Authenticated navigation controls.
  it("displays the authenticated username with the dropdown initially closed", () => {
    visitAs("user");

    cy.get(accountButton)
      .should("be.visible")
      .and("contain.text", "CypressTestUser")
      .and("have.attr", "aria-label", "Account options");

    verifyDropdownClosed();

    cy.get(loginLink).should("not.exist");

    cy.get(signupLink).should("not.exist");
  });

  // ============================================================
  // DROPDOWN INTERACTIONS
  // ============================================================

  // Test 3: Toggle the dropdown.
  it("opens and closes the account dropdown when clicked", () => {
    visitAs("user");

    verifyDropdownClosed();

    openDropdown();

    cy.get(accountDropdown).should("contain.text", "CypressTestUser");

    cy.get(accountButton).click();

    verifyDropdownClosed();

    // Verify that the dropdown can be reopened.
    openDropdown();
  });

  // Test 4: Outside click dismissal.
  it("closes the account dropdown when clicking outside it", () => {
    visitAs("user");

    openDropdown();

    cy.get('[data-testid="darkmode-toggle"]').should("be.visible").click();

    verifyDropdownClosed();
  });

  // Test 5: Escape key dismissal.
  it("closes the account dropdown when Escape is pressed", () => {
    visitAs("user");

    openDropdown();

    cy.get("body").type("{esc}");

    verifyDropdownClosed();

    // Authentication should remain unchanged.
    cy.get(accountButton)
      .should("be.visible")
      .and("contain.text", "CypressTestUser");
  });

  // ============================================================
  // ROLE-BASED ACCOUNT OPTIONS
  // ============================================================

  // Test 6: Regular user account options.
  it("displays personal submissions and logout options to regular users", () => {
    visitAs("user");

    openDropdown();

    cy.get(accountDropdown).within(() => {
      cy.get(submissionsLink)
        .should("be.visible")
        .and("have.text", "My Submissions")
        .and("have.attr", "href", "/my-submissions");

      cy.get(logoutButton).should("be.visible").and("contain.text", "Log out");

      cy.get(moderationLink).should("not.exist");
    });
  });

  // Test 7: Administrator account options.
  it("displays personal submissions, moderation and logout options to administrators", () => {
    visitAs("admin");

    openDropdown();

    cy.get(accountDropdown).within(() => {
      cy.get(submissionsLink)
        .should("be.visible")
        .and("have.attr", "href", "/my-submissions");

      cy.get(moderationLink)
        .should("be.visible")
        .and("have.text", "Image Moderation")
        .and("have.attr", "href", "/admin/moderation");

      cy.get(logoutButton).should("be.visible");
    });
  });

  // ============================================================
  // RESPONSIVE BEHAVIOUR
  // ============================================================

  // Test 8: Mobile account dropdown.
  it("allows users to access account options on mobile devices", () => {
    cy.viewport(375, 667);

    visitAs("user");

    cy.get(accountButton).should("be.visible");

    openDropdown();

    cy.get(submissionsLink).should("be.visible");

    cy.get(logoutButton).should("be.visible");

    cy.get(moderationLink).should("not.exist");

    // Verify that the dropdown fits within the mobile viewport.
    cy.get(accountDropdown).should(($dropdown) => {
      const bounds = $dropdown[0].getBoundingClientRect();

      expect(bounds.left).to.be.at.least(0);
      expect(bounds.right).to.be.at.most(375);
    });

    cy.get(accountButton).click();

    verifyDropdownClosed();
  });

  // ============================================================
  // LOGOUT
  // ============================================================

  // Test 9: Logout from a public page.
  it("removes authentication and restores public navigation controls after logout", () => {
    visitAs("user");

    openDropdown();

    cy.get(logoutButton).should("be.visible").click();

    cy.window().should((win) => {
      expect(win.sessionStorage.getItem("token")).to.equal(null);
    });

    cy.get(accountButton).should("not.exist");

    cy.get(accountDropdown).should("not.exist");

    cy.get(submissionsLink).should("not.exist");

    cy.get(moderationLink).should("not.exist");

    cy.get(logoutButton).should("not.exist");

    cy.get(loginLink).should("be.visible");

    cy.get(signupLink).should("be.visible");

    // Logging out from a public page should not redirect.
    cy.location("pathname").should("eq", "/");
  });
});
