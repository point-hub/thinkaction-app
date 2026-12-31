declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Cypress {
    interface Chainable {
      login(username: string, password?: string): Chainable<void>;
      logout(): Chainable<void>;
      resetMockApi(): Chainable<void>;
    }
  }
}

const API_BASE = Cypress.expose('API_BASE') || 'http://127.0.0.1:4174/v1';

Cypress.Commands.add('resetMockApi', () => {
  cy.request({
    method: 'POST',
    url: `${API_BASE}/__reset`,
    failOnStatusCode: false,
  });
});

Cypress.Commands.add('logout', () => {
  cy.clearCookies();
  cy.clearLocalStorage();
});

Cypress.Commands.add('login', (username: string, password = 'password123') => {
  cy.request({
    method: 'POST',
    url: `${API_BASE}/auth/signin`,
    body: { username, password },
    failOnStatusCode: true,
  });
});

export {};
