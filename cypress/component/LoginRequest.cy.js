import React from "react";
import { MemoryRouter } from "react-router-dom";
import Login from "../../src/pages/Login";

describe('LoginRequest', () => {
  it('TestLoginRequest', () => {
    cy.intercept('POST', '/api/login', {
  statusCode: 201,
  body: {
    token: 'test jwt',
  }
}).as("loginRequest");

    cy.mount(
      //renders individual component without the need for a full page load
      <MemoryRouter>
        <Login/>
      </MemoryRouter>,
    );
    cy.get('[data-cy="identifier"]').type('name');
    cy.get('[data-cy="password"]').type('password');

    cy.get('[data-cy="login"]').click();

    cy.wait("@loginRequest");
    cy.window().then((win) => {
            expect(win.sessionStorage.getItem('token')).to.equal("test jwt")
        });

  })
});
