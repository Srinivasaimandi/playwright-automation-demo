/** Shared, typed user values used by UI and API tests. */
export type NewUserData = Readonly<{
  name: string;
  email: string;
  username: string;
  password: string;
}>;

/** Optional profile fields the users API accepts on create and update, in the API's values. */
export type UserProfileData = Readonly<{
  role?: string | null;
  country?: string | null;
  status?: string;
  skills?: readonly string[];
  dateOfBirth?: string | null;
  experience?: number;
  bio?: string;
  /** An image as a data URL. */
  avatar?: string | null;
}>;

/** A create-user payload: the required account fields plus any profile fields. */
export type NewUserWithProfile = NewUserData & UserProfileData;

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
  /** Name of the seeded protected user. */
  protectedUserName: 'Srinivasa Rao Imandi',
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
  protectedUserName: string;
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

/**
 * The sample users a new workspace starts with, as the users screen lists them (the admin account,
 * ID 0, is never listed).
 */
export const sampleUsers = {
  /** Names in the default (ID) order. */
  namesInDefaultOrder: [
    'John Doe',
    'Jane Smith',
    'Srinivasa Rao Imandi',
    'Emmie Friesen',
    'Clare Destiny',
    'Stevie Lloyd',
    'Vladimir Rossie',
    'Elsie Walker',
  ],
  /** Every listed user except the protected one, who has no working checkbox. */
  selectableNames: [
    'John Doe',
    'Jane Smith',
    'Emmie Friesen',
    'Clare Destiny',
    'Stevie Lloyd',
    'Vladimir Rossie',
    'Elsie Walker',
  ],
  john: { id: 1, name: 'John Doe', username: 'johndoe' },
  jane: { id: 2, name: 'Jane Smith' },
  emmie: { id: 4, name: 'Emmie Friesen' },
  clare: { name: 'Clare Destiny' },
  stevie: { id: 6, name: 'Stevie Lloyd' },
  vladimir: { id: 7, name: 'Vladimir Rossie' },
  /** Users with the QA engineer role, in default order. */
  qaEngineerNames: ['Jane Smith', 'Srinivasa Rao Imandi', 'Elsie Walker'],
  /** Users with the developer role, in default order. */
  developerNames: ['John Doe', 'Vladimir Rossie'],
  /** Page 2 of the list sorted by experience, most first, five rows per page. */
  experienceDescendingPage2: ['Emmie Friesen', 'Elsie Walker', 'Stevie Lloyd'],
  /** The listed users plus the admin account, which the API (and its export) includes. */
  apiUserCount: 9,
} as const;

/** Message the API returns when a viewer tries to change anything. */
export const readOnlyMessage = 'Viewers can only read. Ask an admin to make this change.';
