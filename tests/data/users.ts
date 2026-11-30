/** Shared, typed user values used by UI and API tests. */
export type NewUserData = Readonly<{
  name: string;
  email: string;
  username: string;
  password: string;
}>;

/** A generated user payload paired with its server-assigned ID. */
export type ApiTestUser = NewUserData & Readonly<{ id: number }>;

/** A user record as the API returns it, used to build mocked API responses. */
export type MockApiUser = Readonly<{
  id: number;
  name: string;
  email: string;
  username: string;
  role?: string | null;
  country?: string | null;
  status?: string;
  skills?: readonly string[];
  dateOfBirth?: string | null;
  experience?: number;
  bio?: string;
  access?: 'admin' | 'viewer';
}>;

/**
 * Profile values the add/edit-user form requires, as the form shows them: option labels, the
 * country's name, and the date as `YYYY-MM-DD`.
 */
export type UserFormProfile = Readonly<{
  role: string;
  country: string;
  dateOfBirth: string;
  status: string;
  skills: readonly string[];
}>;

/**
 * A complete profile in the API's values, so the edit form opened on a mocked user passes the
 * form's own validation.
 */
const mockProfile = {
  role: 'developer',
  country: 'IN',
  status: 'active',
  skills: ['playwright'],
  dateOfBirth: '1990-01-15',
  experience: 3,
  bio: '',
  access: 'viewer',
} as const;

/** Stable reference data corresponding to the local app's seeded users. */
export const usersTestData = {
  existingUsers: {
    jane: {
      name: 'Jane Smith',
      email: 'janesmith@example.com',
      username: 'janesmith',
    },
  },
  /** Seeded user the API refuses to delete. */
  deleteProtectedUserId: 3,
  searches: {
    /** Lower-case fragment of seeded names (Jane Smith, Srinivasa Rao Imandi) that no other seeded field contains. */
    janeByPartialName: 'an',
    janeByEmailCaseInsensitive: 'JANESMITH@EXAMPLE.COM',
    noResults: 'no-such-user-998',
  },
  /**
   * Users served by mocked API responses. IDs are far above the seeded ones, so a request that
   * escapes its mock hits no real record. ID 0 is the admin account the screen never lists.
   */
  mockUsers: {
    admin: { id: 0, name: 'Admin Account', email: 'admin.account@example.test', username: 'admin' },
    alice: {
      id: 901,
      name: 'Mock Alice',
      email: 'mock.alice@example.test',
      username: 'mockalice',
      ...mockProfile,
    },
    bob: {
      id: 902,
      name: 'Mock Bob',
      email: 'mock.bob@example.test',
      username: 'mockbob',
      ...mockProfile,
    },
  },
  /** Sign-in values no account has, for failed sign-in checks. */
  signIn: {
    unknownUsername: 'no-such-user-998',
    wrongPassword: 'not-the-password-998',
  },
  newUser: {
    name: 'Test User',
    email: 'test.user@example.com',
    username: 'testuser',
    password: 'TestPassword123!',
  },
  /** Profile entered in the add-user form, which requires more than the API does. */
  newUserProfile: {
    role: 'Developer',
    country: 'India',
    dateOfBirth: '1990-01-15',
    status: 'Active',
    skills: ['Playwright'],
  },
} as const satisfies {
  existingUsers: {
    jane: Pick<NewUserData, 'name' | 'email' | 'username'>;
  };
  deleteProtectedUserId: number;
  searches: {
    janeByPartialName: string;
    janeByEmailCaseInsensitive: string;
    noResults: string;
  };
  mockUsers: Record<'admin' | 'alice' | 'bob', MockApiUser>;
  signIn: {
    unknownUsername: string;
    wrongPassword: string;
  };
  newUser: NewUserData;
  newUserProfile: UserFormProfile;
};
