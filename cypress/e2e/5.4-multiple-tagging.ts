import { When, Then } from '@badeball/cypress-cucumber-preprocessor';

const API_BASE = Cypress.expose('API_BASE') || 'http://127.0.0.1:4174/v1';

When('The user opens the comment section of a goal @tigermom', () => {
  cy.visit('/goals/6720b0000000000000000002');
  cy.get('.i-lucide\\:message-circle').first().click();
  cy.get('[data-cy="comments-modal"]').should('be.visible').contains('h2', 'Comments').should('be.visible');
});

When('The user @tigermom receives a comment from @helmi.cest', () => {
  cy.get('[data-cy="comments-modal"]').within(() => {
    cy.get('[data-cy="comment-item"]').contains('helmi.cest').should('be.visible');
  });
});

When('The user writes a reply mentioning @helmi.cest @nrainii @diianok', () => {
  cy.intercept('GET', '**/users*').as('searchUsers');

  cy.get('[data-cy="comments-modal"]').within(() => {
    const pickMention = (query: string, expectedLabel: string) => {
      cy.get('[data-cy="comment-input"]').type(`@${query}`);
      cy.wait('@searchUsers');
      cy.get('[data-cy="mention-suggestions"]').should('be.visible');
      cy.get('[data-cy="mention-suggestion-item"]')
        .contains(`@${expectedLabel}`)
        .click();
    };

    cy.get('[data-cy="comment-input"]').clear().type('Great reply ');
    pickMention('helmi.c', 'helmi.cest');
    pickMention('nrainii', 'nrainii');
    pickMention('diianok', 'diianok');
    cy.get('[data-cy="comment-input"]').type('keep shining!');
  });
});

When('The user clicks the Post button to publish the comment.', () => {
  cy.intercept('POST', '**/comments').as('postComment');
  cy.get('[data-cy="comments-modal"] [data-cy="post-comment-btn"]').click();
  cy.wait('@postComment').then((interception) => {
    expect(interception.response?.statusCode).to.be.oneOf([200, 201]);
    cy.wrap(interception.request.body).as('lastPostedComment');
  });
});

Then('The system successfully publishes the comment, and both mentioned users receive a notification and the link active', () => {
  cy.get('@lastPostedComment').then((body: unknown) => {
    const payload = body as { mentions?: Array<{ label: string; link?: string }> };
    const labels = (payload.mentions ?? []).map(m => m.label);
    expect(labels).to.include('helmi.cest');
    expect(labels).to.include('nrainii');
    expect(labels).to.include('diianok');
  });

  cy.get('[data-cy="comments-modal"]').within(() => {
    cy.get('[data-cy="comment-item"]')
      .contains('keep shining!')
      .closest('[data-cy="comment-item"]')
      .within(() => {
        cy.get('[data-cy="mention-link"]')
          .contains('@helmi.cest')
          .should('have.attr', 'href', '/@helmi.cest');
        cy.get('[data-cy="mention-link"]')
          .contains('@nrainii')
          .should('have.attr', 'href', '/@nrainii');
        cy.get('[data-cy="mention-link"]')
          .contains('@diianok')
          .should('have.attr', 'href', '/@diianok');
      });
  });

  // Verify backend notifications recorded for mentioned users
  cy.request(`${API_BASE}/__debug/notifications`).then((res) => {
    const mentionNotifs = (res.body.data ?? []).filter((n: { type: string }) => n.type === 'mention');
    const recipients = mentionNotifs.map((n: { recipient_username?: string }) => n.recipient_username);
    expect(recipients).to.include('helmi.cest');
    expect(recipients).to.include('diianok');
  });

  // Verify dot-username profile route resolves with HTTP 200 in nuxt preview
  cy.request('/@helmi.cest').its('status').should('eq', 200);
});
