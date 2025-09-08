// Helper function for creating commands with optional subject handling
// This is commonly used in Cypress commands that need to work with or without a subject
export const s =
  (
    func,
    defaultRoot = () => cy.root(), // .root is so that .find works
  ) =>
  (subject, ...args) => {
    const $subject = subject ? cy.wrap(subject) : defaultRoot();
    return func($subject, ...args);
  };