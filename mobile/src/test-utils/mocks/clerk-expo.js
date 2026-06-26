const React = require('react');
let signInVerificationMode = null;
let organizationDomains = [];
let mockUserPasswordEnabled = true;
let mockUpdatePasswordCalls = [];

function buildDomainResource(domain, rerender) {
  return {
    id: domain.id,
    name: domain.name,
    organizationId: 'co_000001',
    enrollmentMode: domain.enrollmentMode,
    verification: domain.verification,
    createdAt: new Date(),
    updatedAt: new Date(),
    affiliationEmailAddress: domain.affiliationEmailAddress ?? null,
    totalPendingInvitations: domain.totalPendingInvitations ?? 0,
    totalPendingSuggestions: domain.totalPendingSuggestions ?? 0,
    prepareAffiliationVerification: async ({ affiliationEmailAddress }) => {
      domain.affiliationEmailAddress = affiliationEmailAddress;
      domain.verification = { status: 'unverified' };
      rerender();
      return buildDomainResource(domain, rerender);
    },
    attemptAffiliationVerification: async ({ code }) => {
      if (code !== '123456') {
        throw new Error('Verification code is invalid.');
      }
      domain.verification = { status: 'verified' };
      rerender();
      return buildDomainResource(domain, rerender);
    },
    delete: async () => {
      organizationDomains = organizationDomains.filter(
        (candidate) => candidate.id !== domain.id,
      );
      rerender();
    },
    updateEnrollmentMode: async ({ enrollmentMode }) => {
      domain.enrollmentMode = enrollmentMode;
      rerender();
      return buildDomainResource(domain, rerender);
    },
  };
}

function buildClerkError(message) {
  return Object.assign(new Error(message), {
    errors: [{ longMessage: message }],
  });
}

function buildCompleteSession() {
  return {
    status: 'complete',
    createdSessionId: 'sess_test',
  };
}

function buildUserResource() {
  return {
    id: 'user_000001',
    passwordEnabled: mockUserPasswordEnabled,
    updatePassword: async (params) => {
      mockUpdatePasswordCalls.push(params);
      if (mockUserPasswordEnabled && !params.currentPassword) {
        throw buildClerkError('Current password is required.');
      }
      if (params.currentPassword === 'wrong-current') {
        throw buildClerkError('Current password is incorrect.');
      }
      if (!params.newPassword || params.newPassword.length < 8) {
        throw buildClerkError('Password must be at least 8 characters.');
      }
      mockUserPasswordEnabled = true;
      return buildUserResource();
    },
  };
}

module.exports = {
  __getUpdatePasswordCalls: () => mockUpdatePasswordCalls,
  __resetMockUser: () => {
    mockUserPasswordEnabled = true;
    mockUpdatePasswordCalls = [];
  },
  __setMockUserPasswordEnabled: (enabled) => {
    mockUserPasswordEnabled = enabled;
  },
  ClerkProvider: ({ children }) => React.createElement(React.Fragment, null, children),
  isClerkAPIResponseError: (error) =>
    Boolean(error && typeof error === 'object' && Array.isArray(error.errors)),
  useAuth: () => ({
    getToken: async () => 'acc_test',
    isLoaded: true,
    isSignedIn: true,
    orgId: 'co_000001',
    signOut: async () => undefined,
  }),
  useClerk: () => ({
    loaded: true,
    signOut: async () => undefined,
    setActive: async () => undefined,
  }),
  useUser: () => ({
    isLoaded: true,
    isSignedIn: true,
    user: buildUserResource(),
  }),
  useOrganization: () => {
    const [, forceRender] = React.useState(0);
    const rerender = () => forceRender((value) => value + 1);

    return {
      isLoaded: true,
      membership: null,
      organization: {
        id: 'co_000001',
        name: 'Acme',
        createDomain: async (domainName) => {
          const nextDomain = {
            id: `dom_${organizationDomains.length + 1}`,
            name: domainName,
            enrollmentMode: 'manual_invitation',
            verification: { status: 'unverified' },
            affiliationEmailAddress: null,
            totalPendingInvitations: 0,
            totalPendingSuggestions: 0,
          };
          organizationDomains = [...organizationDomains, nextDomain];
          rerender();
          return buildDomainResource(nextDomain, rerender);
        },
      },
      domains: {
        data: organizationDomains.map((domain) =>
          buildDomainResource(domain, rerender),
        ),
        count: organizationDomains.length,
        error: null,
        isLoading: false,
        isFetching: false,
        isError: false,
        page: 1,
        pageCount: 1,
        fetchPage: () => undefined,
        fetchPrevious: () => undefined,
        fetchNext: () => undefined,
        hasNextPage: false,
        hasPreviousPage: false,
        revalidate: async () => {
          rerender();
        },
        setData: () => undefined,
      },
      membershipRequests: null,
      memberships: null,
      invitations: null,
    };
  },
  useSignIn: () => ({
    isLoaded: true,
    signIn: {
      create: async ({ identifier, password, strategy }) => {
        if (strategy === 'email_code') {
          if (!identifier) {
            throw new Error('Email or username is required.');
          }
          signInVerificationMode = 'email_code';
          return {
            status: 'needs_first_factor',
            createdSessionId: null,
            supportedIdentifiers: ['email_address', 'username'],
            supportedFirstFactors: [
              {
                strategy: 'email_code',
                emailAddressId: 'email_123',
                safeIdentifier: identifier.includes('@')
                  ? identifier
                  : `${identifier}@example.com`,
              },
            ],
            supportedSecondFactors: null,
          };
        }
        if (!identifier || !password) {
          throw new Error('Email or username and password are required.');
        }
        if (identifier === 'shibang') {
          signInVerificationMode = null;
          return {
            status: 'needs_identifier',
            createdSessionId: null,
            supportedIdentifiers: ['email_address'],
            supportedFirstFactors: null,
            supportedSecondFactors: null,
          };
        }
        if (password === 'passwordfactor') {
          signInVerificationMode = 'password_first_factor';
          return {
            status: 'needs_first_factor',
            createdSessionId: null,
            supportedIdentifiers: ['email_address', 'username'],
            supportedFirstFactors: [
              {
                strategy: 'password',
              },
            ],
            supportedSecondFactors: null,
          };
        }
        if (password === 'oauthgoogle') {
          signInVerificationMode = null;
          return {
            status: 'needs_first_factor',
            createdSessionId: null,
            supportedIdentifiers: ['email_address'],
            supportedFirstFactors: [
              {
                strategy: 'oauth_google',
              },
            ],
            supportedSecondFactors: null,
          };
        }
        if (password === 'emailcodewithgoogle') {
          signInVerificationMode = 'email_code';
          return {
            status: 'needs_first_factor',
            createdSessionId: null,
            supportedIdentifiers: ['email_address'],
            supportedFirstFactors: [
              {
                strategy: 'email_code',
                emailAddressId: 'email_123',
                safeIdentifier: identifier,
              },
              {
                strategy: 'oauth_google',
              },
            ],
            supportedSecondFactors: null,
          };
        }
        if (password === 'needscode') {
          signInVerificationMode = 'email_code';
          return {
            status: 'needs_second_factor',
            createdSessionId: null,
            supportedIdentifiers: ['email_address', 'username'],
            supportedFirstFactors: null,
            supportedSecondFactors: [
              {
                strategy: 'email_code',
                emailAddressId: 'email_123',
                safeIdentifier: identifier,
              },
            ],
          };
        }
        if (password === 'clienttrust') {
          signInVerificationMode = 'client_trust_email_code';
          return {
            status: 'needs_client_trust',
            createdSessionId: null,
            supportedIdentifiers: ['email_address', 'username'],
            supportedFirstFactors: null,
            supportedSecondFactors: [
              {
                strategy: 'email_code',
                emailAddressId: 'email_123',
                safeIdentifier: identifier,
              },
            ],
          };
        }
        if (password === 'emaillink') {
          signInVerificationMode = null;
          return {
            status: 'needs_second_factor',
            createdSessionId: null,
            supportedIdentifiers: ['email_address', 'username'],
            supportedFirstFactors: null,
            supportedSecondFactors: [
              {
                strategy: 'email_link',
                emailAddressId: 'email_123',
                safeIdentifier: identifier,
              },
            ],
          };
        }
        if (password === 'wrongpass') {
          throw buildClerkError('Password is incorrect. Try again, or use another method.');
        }
        return buildCompleteSession();
      },
      prepareSecondFactor: async ({ strategy }) => {
        if (strategy !== 'email_code' || !signInVerificationMode) {
          throw new Error('Verification is not available.');
        }
        return {
          status:
            signInVerificationMode === 'client_trust_email_code'
              ? 'needs_client_trust'
              : 'needs_second_factor',
          createdSessionId: null,
          supportedFirstFactors: null,
          supportedSecondFactors: [
            {
              strategy: 'email_code',
              emailAddressId: 'email_123',
              safeIdentifier: 'mfa@example.com',
            },
          ],
        };
      },
      attemptSecondFactor: async ({ strategy, code }) => {
        if (strategy !== 'email_code' || !signInVerificationMode) {
          throw new Error('Verification is not available.');
        }
        if (code !== '123456') {
          throw new Error('Verification code is invalid.');
        }
        signInVerificationMode = null;
        return buildCompleteSession();
      },
      attemptFirstFactor: async ({ strategy, code, password }) => {
        if (strategy === 'password') {
          if (signInVerificationMode !== 'password_first_factor' || password !== 'passwordfactor') {
            throw new Error('Password is incorrect. Try again, or use another method.');
          }
          signInVerificationMode = null;
          return buildCompleteSession();
        }
        if (strategy !== 'email_code' || code !== '123456') {
          throw new Error('Verification code is invalid.');
        }
        return buildCompleteSession();
      },
      prepareFirstFactor: async ({ strategy }) => {
        if (strategy !== 'email_code') {
          throw new Error('Verification is not available.');
        }
        return {
          status: 'needs_first_factor',
          createdSessionId: null,
          supportedFirstFactors: [
            {
              strategy: 'email_code',
              emailAddressId: 'email_123',
              safeIdentifier: 'mfa@example.com',
            },
          ],
          supportedSecondFactors: null,
        };
      },
    },
    setActive: async () => undefined,
  }),
  useSSO: () => ({
    startSSOFlow: async ({ strategy }) => {
      if (strategy !== 'oauth_google') {
        throw new Error('Unsupported SSO strategy.');
      }
      return {
        createdSessionId: 'sess_google',
        authSessionResult: { type: 'success', url: 'kompleteflow://oauth-native-callback' },
        setActive: async () => undefined,
        signIn: null,
        signUp: null,
      };
    },
  }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: {
      create: async ({ username, emailAddress, password }) => {
        if (!username || !emailAddress || !password) {
          throw new Error('Username, email, and password are required.');
        }
        if (username === 'taken') {
          throw buildClerkError('This username is already taken. Please try another one.');
        }
        return buildCompleteSession();
      },
      prepareEmailAddressVerification: async () => undefined,
      attemptEmailAddressVerification: async ({ code }) => {
        if (!code) {
          throw new Error('Verification code is required.');
        }
        return buildCompleteSession();
      },
    },
    setActive: async () => undefined,
  }),
};
