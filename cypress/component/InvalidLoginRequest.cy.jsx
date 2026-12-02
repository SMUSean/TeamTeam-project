import React from "react";
import { MemoryRouter } from "react-router-dom";
import Login from "../../src/pages/Login";

describe("Login error responses", () => {
  beforeEach(() => {
    cy.mount(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    cy.get('[data-cy="identifier"]').type("user@example.com");
    cy.get('[data-cy="password"]').type("incorrect-password");
  });

  it("shows the error message returned by the server", () => {
    cy.intercept("POST", "/api/login", {
      statusCode: 401,
      body: { error: "Invalid credentials." }
    }).as("loginRequest");

    cy.get('[data-cy="login"]').click();

    cy.wait("@loginRequest");
    cy.get('[role="status"]')
      .should("have.text", "Invalid credentials.")
      .and("have.class", "text-red-600");
  });

  it("shows a fallback message when the server omits its error", () => {
    cy.intercept("POST", "/api/login", {
      statusCode: 500,
      body: {}
    }).as("loginRequest");

    cy.get('[data-cy="login"]').click();

    cy.wait("@loginRequest");
    cy.get('[role="status"]')
      .should("have.text", "Login failed.")
      .and("have.class", "text-red-600");
  });

  it("shows an error when a successful response has no authentication token", () => {
    cy.intercept("POST", "/api/login", {
      statusCode: 200,
      body: { message: "Login successful." }
    }).as("loginRequest");

    cy.get('[data-cy="login"]').click();

    cy.wait("@loginRequest");
    cy.get('[role="status"]')
      .should("have.text", "No authentication token received.")
      .and("have.class", "text-red-600");
  });
});
