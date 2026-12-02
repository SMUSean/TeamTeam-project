/**
 * @file signup.validation.cy.js
 * @description This file contains Cypress validation tests for the Signup page.
 * @author Lee Jonah
 */

describe("Signup Validation Tests", () => {

  let testUser;
  let secondUser;

  function generateUser() {
    // Generate a unique username and email for each test 
    const uniqueId =
      Date.now() + "_" + Math.random().toString(36).slice(2, 8);

    const username = `CypressIT_${uniqueId}`;

    return {
      firstName: "Cypress",
      lastName: "Test",
      username: username,
      email: `${username}@example.com`,
      password: "Woodland123!",
    };
  }

  function registerUser(user) {
    cy.visit("/signup");

    cy.contains("button", "Create Account")
      .closest("form")
      .within(() => {
        cy.get('[id="firstName"]').type(user.firstName);
        cy.get('[id="lastName"]').type(user.lastName);
        cy.get('[id="email"]').type(user.email);
        cy.get('[id="username"]').type(user.username);
        cy.get('[id="password"]').type(user.password);
        cy.get('[id="confirmPassword"]').type(user.password);

        cy.get('button[type="submit"]').click();
      });
  }

  beforeEach(() => {
    testUser = generateUser();
    secondUser = generateUser();

    cy.intercept("POST", "/api/auth/signup").as("signupRequest");
  });

  afterEach(() => {
    // Delete the original test account
    cy.task("deleteTestAccount", {
      email: testUser.email,
      username: testUser.username,
    });

    // Delete any accounts created if duplicate prevention fails
    cy.task("deleteTestAccount", {
      email: secondUser.email,
      username: testUser.username,
    });

    cy.task("deleteTestAccount", {
      email: testUser.email,
      username: secondUser.username,
    });
  });

  // ID 4: Prevention of duplicate accounts

  it("ID 4 - prevents registration with an existing username", () => {
    // Create the original account
    registerUser(testUser);

    cy.wait("@signupRequest")
      .its("response.statusCode")
      .should("eq", 201);

    // Attempt registration using the same username
    // but a different email address
    const duplicateUser = {
      ...secondUser,
      username: testUser.username,
    };

    registerUser(duplicateUser);

    // Verify that registration was rejected
    cy.wait("@signupRequest")
      .its("response.statusCode")
      .should("eq", 409);

    cy.get('[role="status"]:visible').should(
      "contain.text",
      "Username or email address is already in use."
    );

    // Verify that the duplicate account was not stored
    cy.task("verifyTestAccount", duplicateUser)
      .should("eq", null);
  });

  it("ID 4 - prevents registration with an existing email", () => {
    // Create the original account
    registerUser(testUser);

    cy.wait("@signupRequest")
      .its("response.statusCode")
      .should("eq", 201);

    // Attempt registration using the same email
    // but a different username
    const duplicateUser = {
      ...secondUser,
      email: testUser.email,
    };

    registerUser(duplicateUser);

    // Verify that registration was rejected
    cy.wait("@signupRequest")
      .its("response.statusCode")
      .should("eq", 409);

    cy.get('[role="status"]:visible').should(
      "contain.text",
      "Username or email address is already in use."
    );

    // Verify that the duplicate account was not stored
    cy.task("verifyTestAccount", duplicateUser)
      .should("eq", null);
  });

  // ID 5: Successful creation of a new account

  it("ID 5 - successfully creates a new account", () => {
    registerUser(testUser);

    // Verify successful registration
    cy.wait("@signupRequest")
      .its("response.statusCode")
      .should("eq", 201);

    cy.get('[role="status"]:visible').should(
      "contain.text",
      "Account created successfully."
    );

    // Verify that the account exists in the database
    cy.task("verifyTestAccount", testUser).then((user) => {
      expect(user).to.not.equal(null);
      expect(user.firstName).to.equal(testUser.firstName);
      expect(user.lastName).to.equal(testUser.lastName);
      expect(user.email).to.equal(testUser.email);
      expect(user.username).to.equal(testUser.username);
    });
  });
});
