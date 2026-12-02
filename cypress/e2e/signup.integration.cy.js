/**
 * @file signup.integration.cy.js
 * @description This file contains Cypress integration tests for the Signup page.
 * @author Lee Jonah
 */

describe("Signup Integration Test", () => {
  let testUser;
  let accountCreated;

  beforeEach(() => {
    // Create an account for use in the test
    accountCreated = false;

    // Generate a unique username and email for each test run
    const uniqueId = Date.now() + "_" + Math.random().toString(36).slice(2, 8);

    const username = `CypressIT_${uniqueId}`;

    testUser = {
      firstName: "Cypress",
      lastName: "Test",
      username: username,
      email: `${username}@example.com`,
      password: "Woodland123!",
    };
  });

  afterEach(() => {
    // Remove the test account from the database after test
    cy.task("deleteTestAccount", {
      email: testUser.email,
      username: testUser.username,
    }).then((deletedRows) => {
      if (accountCreated) {
        expect(deletedRows).to.equal(1);
      }

      cy.log(`Test accounts deleted: ${deletedRows}`);
    });
  });

  it("registers a new account and stores it correctly in MySQL", () => {
    // Observe the real registration request
    cy.intercept("POST", "/api/auth/signup").as("signupRequest");

    cy.visit("/signup");

    // Locate the signup form 
    cy.contains("button", "Create Account")
      .closest("form")
      .within(() => {
        cy.get('[id="firstName"]').type(testUser.firstName);
        cy.get('[id="lastName"]').type(testUser.lastName);
        cy.get('[id="email"]').type(testUser.email);
        cy.get('[id="username"]').type(testUser.username);
        cy.get('[id="password"]').type(testUser.password);
        cy.get('[id="confirmPassword"]').type(testUser.password);

        cy.get('button[type="submit"]').click();
      });

    // Verify the backend response
    cy.wait("@signupRequest").then(({ response }) => {
      accountCreated = response.statusCode === 201;

      expect(response.statusCode).to.equal(201);
      expect(response.body.message).to.equal("Account created successfully.");
    });

    // Verify the frontend feedback
    cy.get('[role="status"]').should(
      "contain.text",
      "Account created successfully.",
    );

    // Verify the stored database record
    cy.task("verifyTestAccount", {
      email: testUser.email,
      username: testUser.username,
      password: testUser.password,
    }).then((user) => {
      expect(user).to.not.equal(null);

      expect(user.firstName).to.equal(testUser.firstName);
      expect(user.lastName).to.equal(testUser.lastName);
      expect(user.email).to.equal(testUser.email);
      expect(user.username).to.equal(testUser.username);
      expect(user.accountState).to.equal("user");

      // Verify password hashing
      expect(user.passwordHashed).to.equal(true);
      expect(user.passwordMatches).to.equal(true);
    });
  });
});
