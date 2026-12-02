describe("login integration test", () =>{
  const Uname = "testUsername"
  const email = "testEmail"
  const password = "testPassword"

  cy.task("CreateTestAccount", {email:email, username:Uname, password:password}).then((result) => { expect(result).to.equal(true) })

  it("login test", () => {
    cy.intercept('POST', '/api/login').as("loginRequest");
    cy.visit("/login");

    cy.get('[data-cy="identifier"]').type(Uname);
    cy.get('[data-cy="password"]').type(password);
    cy.get('[data-cy="login"]').click();

    cy.wait("@loginRequest").then((response) => {
      expect(response.status).to.equal(200)
    })
    
  })

  cy.task("DeleteTestAccount", {email:email}).then((result) => { expect(result).to.equal(true) })
})
