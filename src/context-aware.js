const REQUIRES_ELEMENT = ['type', 'clear'];

export const ChainContext = {
  componentCommands: new Map(),

  createContextAwareOverride(commandName) {
    return function contextAwareWrapper(...args) {
      const currentCommand = cy.state('current');
      const withinSubject = cy.state('withinSubject');

      let originalFn;
      let subject;

      if (typeof args[0] === 'function') {
        originalFn = args[0];
        subject = args[1];
        args = args.slice(2);
      } else {
        subject = args[0];
        args = args.slice(1);
      }

      // Get root command early to check if we're in a context-aware command chain
      const rootCommand = ChainContext.rootCommand(currentCommand);

      if (!subject) {
        if (withinSubject) {
          // Default within behavior
          subject = cy.root();
        }
      }

      // hack for .type and .clear since type doesnt expect a chainer but an element instead
      // use command.type(from Command class) to determine if we should return an element or a subject
      if (subject && !REQUIRES_ELEMENT.includes(commandName)) {
        subject = Cypress.isCy(subject) ? subject : cy.wrap(subject);
      }

      const contextImpl = ChainContext.getCommandImplementation(
        commandName,
        rootCommand,
      );

      if (contextImpl) {
        if (originalFn) {
          return contextImpl.call(this, originalFn, subject, ...args);
        } else {
          return contextImpl.call(this, subject, ...args);
        }
      }

      if (!originalFn) {
        ChainContext.validateCommand(commandName, currentCommand);
      }

      return originalFn.call(this, subject, ...args);
    };
  },

  parentCommands(child) {
    const componentNames = Array.from(this.componentCommands.keys());

    let isRootCommand = false;
    const previousCommands = [];

    let current = child;
    while (!isRootCommand && current) {
      const cmdName = current.attributes.name;
      previousCommands.push(cmdName);

      isRootCommand = componentNames.includes(cmdName);
      current = current.attributes.prev;
    }

    return previousCommands;
  },

  preceedsCommand(prevCmdName) {
    const command = cy.state('current');
    const parents = this.parentCommands(command);
    return parents.includes(prevCmdName);
  },

  register(name, overwrites, options = {}) {
    this.componentCommands.set(name, overwrites);

    Object.keys(overwrites).forEach((commandName) => {
      if (Cypress.cy[commandName]) {
        Cypress.Commands.overwrite(
          commandName,
          this.createContextAwareOverride(commandName),
        );
      } else {
        Cypress.Commands.add(
          commandName,
          options,
          this.createContextAwareOverride(commandName),
        );
      }
    });
  },

  rootCommand(child) {
    const componentNames = Array.from(this.componentCommands.keys());

    let current = child;
    while (current) {
      const cmdName = current.attributes.name;
      if (componentNames.includes(cmdName)) {
        return cmdName;
      }

      current = current.attributes.prev;
    }

    return null;
  },

  availableRootCommands(rootCommand) {
    const componentCommands = this.componentCommands.get(rootCommand);
    if (componentCommands) {
      return Object.keys(componentCommands);
    }
    return [];
  },

  validateCommand(commandName, currentCommand) {
    const root = this.rootCommand(currentCommand);
    const children = this.availableRootCommands(root);

    if (children.includes(commandName)) {
      return true;
    }

    throw new Error(
      `Command '${commandName}' is not available in current root command: ${root}. ` +
        `Available commands in context: [${children.join(', ')}].`,
    );
  },

  getCommandImplementation(name, rootCommand) {
    const componentCommands = this.componentCommands.get(rootCommand);

    if (componentCommands && componentCommands[name]) {
      return componentCommands[name];
    }

    return null;
  },
};