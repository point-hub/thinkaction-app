import { When, Then } from '@badeball/cypress-cucumber-preprocessor';

Then('The system displays the Feed page without the field for writing comments.', () => {
  cy.get('[data-cy="comment-input"]').should('not.exist');
  cy.get('textarea[placeholder="Add a comment..."]').should('not.exist');
});

When('The user views the progress update posted by @Tigermom on the Home page.', () => {
  cy.get('[data-cy="story-thumbnail-item"]')
    .contains('tigermom')
    .closest('[data-cy="story-thumbnail-item"]')
    .click();
  cy.get('[data-cy="story-comment-btn"]').should('be.visible');
});

When('The user clicks the comment button at the bottom corner of the progress update.', () => {
  cy.get('[data-cy="story-comment-btn"]').click();
  cy.url().should('include', 'open_comments=1');
  cy.url().should('include', 'progress_id=');
  cy.get('[data-cy="comment-progress-draft-embed"]').should('be.visible');
});

When('The user enters {string} in the comment field.', (text: string) => {
  cy.get('[data-cy="comments-modal"] [data-cy="comment-input"]').clear().type(text);
});

Then('The system publishes the comment and displays the associated progress update on the comment list page.', () => {
  cy.get('@lastPostedComment').then((body: unknown) => {
    const payload = body as { comment?: string; progress_id?: string };
    expect(payload.comment).to.eq('keep it up');
    expect(payload.progress_id).to.be.a('string').and.have.length.greaterThan(0);
  });

  cy.get('[data-cy="comments-modal"]').within(() => {
    cy.get('[data-cy="comment-item"]')
      .contains('keep it up')
      .closest('[data-cy="comment-item"]')
      .within(() => {
        cy.get('[data-cy="comment-progress-embed"]').should('be.visible');
      });
  });
});
